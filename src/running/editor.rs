//! Opt-in connection from the web editor. Recursive discovery requires --discover.
//! Review grants access to a single patch, without a workspace.
//! A run gets its own process, origin and secret. The editor never receives
//! the address that can approve the plan, authorize scripts or answer prompts.
use std::env;
use std::fs::{self, OpenOptions};
use std::io::{self, Read, Write};
use std::net::{Ipv4Addr, TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, ExitCode, Stdio};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;

use serde_json::{Value, json};
use sha2::{Digest, Sha256};

use super::server::{Received, is_same, receive};

mod folders;
pub(super) mod local;
use folders::Discovery;

const LIMIT: u64 = 512 * 1024;

fn key() -> Result<String, String> {
    let mut bytes = [0; 32];
    getrandom::fill(&mut bytes).map_err(|e| e.to_string())?;
    Ok(bytes.iter().map(|b| format!("{b:02x}")).collect())
}

pub(super) fn origin() -> Result<String, String> {
    let Ok(site) = env::var("BRAKI_EDITOR_ORIGIN") else { return Ok("https://braki.dev".into()) };
    if site.strip_prefix("http://127.0.0.1:").and_then(|p| p.parse::<u16>().ok()).is_none() {
        return Err("BRAKI_EDITOR_ORIGIN must be http://127.0.0.1:<port>".into());
    }
    Ok(site)
}

struct Workspace {
    folder: PathBuf,
    discovery: Option<Discovery>,
    open: bool,
    child: Option<Child>,
    result: Option<bool>,
}

fn allowed(name: &str) -> bool {
    let Some(stem) = name.strip_suffix(".braki") else { return false };
    let device = stem.split('.').next().unwrap_or("").trim().to_ascii_uppercase();
    !stem.is_empty()
        && !stem.starts_with(['.', '-'])
        && stem.len() <= 180
        && stem.chars().all(|c| c.is_alphanumeric() || "_-. ".contains(c))
        && !matches!(device.as_str(), "CON" | "PRN" | "AUX" | "NUL")
        && !["COM", "LPT"].iter().any(|prefix| {
            device.strip_prefix(prefix).is_some_and(|number| {
                matches!(number, "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "¹" | "²" | "³")
            })
        })
}

fn read(path: &Path) -> Result<Option<String>, String> {
    let meta = match path.symlink_metadata() {
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(None),
        result => result.map_err(|e| e.to_string())?,
    };
    if !meta.is_file() || meta.is_symlink() || meta.len() > LIMIT {
        return Err("choose a regular file up to 512 KiB".into());
    }
    let mut text = String::new();
    fs::File::open(path).and_then(|file| file.take(LIMIT + 1).read_to_string(&mut text)).map_err(|e| e.to_string())?;
    if text.len() > LIMIT as usize {
        return Err("file is too large".into());
    }
    Ok(Some(text))
}

fn version(text: &str) -> String {
    format!("{:x}", Sha256::digest(text.as_bytes()))
}

impl Workspace {
    fn action(&mut self, path: &str, body: &Value) -> Result<Value, String> {
        if let Some(child) = &mut self.child
            && let Some(status) = child.try_wait().map_err(|e| e.to_string())?
        {
            self.result = Some(status.success());
            self.child = None;
        }
        if path == "/files" {
            let mut files = Vec::new();
            let root = &self.folder;
            let discover = self.discovery.is_some();
            let nested = self.discovery.iter().flat_map(|index| index.folders(root));
            for (dir, folder) in std::iter::once(("", root.clone())).chain(nested) {
                let entries = match fs::read_dir(folder) {
                    Ok(entries) => entries,
                    Err(e) if dir.is_empty() => return Err(e.to_string()),
                    Err(_) => continue,
                };
                for item in entries.flatten() {
                    let Ok(base) = item.file_name().into_string() else { continue };
                    if !allowed(&base) {
                        continue;
                    }
                    if let Ok(Some(text)) = read(&item.path()) {
                        let name = if dir.is_empty() { base } else { format!("{dir}/{base}") };
                        let hash = version(&text);
                        let changed = body["known"][&name] != hash;
                        files.push(json!({ "name":name, "version": hash, "source": changed.then_some(text) }));
                    }
                }
            }
            return Ok(json!({
                "folder":self.folder.file_name().unwrap_or_default().to_string_lossy(), "files":files, "discover":discover,
                "saveFolder":self.discovery.as_ref().map(|d| &d.save_folder),
                "limited":self.discovery.as_ref().is_some_and(|d| d.limited),
                "recursive":self.discovery.as_ref().is_some_and(|d| d.recursive),
                "running":self.child.is_some(), "result":self.result,
            }));
        }
        let name = body["name"].as_str().ok_or("missing diagram name")?;
        let (dir, base) = name.rsplit_once('/').map_or((None, name), |(dir, base)| (Some(dir), base));
        if !allowed(base) {
            return Err("invalid diagram name".into());
        }
        let source = body["source"].as_str().filter(|s| s.len() <= LIMIT as usize);
        let folder = match dir {
            None => self.folder.clone(),
            Some(dir) => self.discovery.as_ref().ok_or("only this folder is connected")?.directory(
                &self.folder,
                dir,
                path == "/save" && source.is_some() && body["version"].is_null(),
            )?,
        };
        let file = folder.join(base);
        let previous = read(&file)?;
        if previous.as_deref().map(version).as_deref() != body["version"].as_str() {
            return Err("the file changed on disk".into());
        }
        match path {
            "/save" => {
                let source = source.ok_or("the file must be at most 512 KiB")?;
                let temp = folder.join(format!(".{}.tmp", key()?));
                let mut options = OpenOptions::new();
                options.write(true).create_new(true);
                #[cfg(unix)]
                std::os::unix::fs::OpenOptionsExt::mode(&mut options, 0o600);
                let mut output = options.open(&temp).map_err(|e| e.to_string())?;
                let save = || -> Result<(), String> {
                    output.write_all(source.as_bytes()).and_then(|()| output.sync_all()).map_err(|e| e.to_string())?;
                    drop(output);
                    if read(&file)? != previous {
                        return Err("the file changed on disk".into());
                    }
                    if previous.is_some() {
                        let permissions = fs::metadata(&file).map_err(|e| e.to_string())?.permissions();
                        fs::set_permissions(&temp, permissions).map_err(|e| e.to_string())?;
                        fs::rename(&temp, &file).map_err(|e| e.to_string())
                    } else {
                        // Never replace a newly created file.
                        fs::hard_link(&temp, &file).map_err(|e| e.to_string())
                    }
                };
                let result = save();
                let _ = fs::remove_file(&temp);
                result?;
                Ok(json!({"version": version(source)}))
            }
            "/run" if previous.is_some() => {
                if self.child.is_some() {
                    return Err("a run is still open".into());
                }
                let exe = env::current_exe().map_err(|e| e.to_string())?;
                let mut command = Command::new(exe);
                command.current_dir(&self.folder).arg("run").arg(&file).arg("--from-editor").stdin(Stdio::null());
                if !self.open {
                    command.arg("--no-open");
                }
                let child = command.spawn().map_err(|e| e.to_string())?;
                self.child = Some(child);
                self.result = None;
                Ok(json!({"running": true, "opens": self.open}))
            }
            _ => Err("unknown action or missing file".into()),
        }
    }
}

enum Access {
    Edit { workspace: Mutex<Workspace>, listing: Mutex<()>, discover: Option<bool> },
    Review(String),
    Architecture(Value),
}

impl Access {
    fn action(&self, path: &str, data: &Value) -> Result<Value, String> {
        match self {
            Self::Edit { workspace, listing, discover } => {
                // Serialize listings, but keep saves available against the last index during a walk.
                let _listing = (path == "/files").then(|| listing.lock().unwrap_or_else(|e| e.into_inner()));
                let lock = || workspace.lock().unwrap_or_else(|e| e.into_inner());
                let mut state = lock();
                if path == "/files"
                    && let Some(recursive) = discover
                    && (state.discovery.is_none() || data["refresh"] == true)
                {
                    let root = state.folder.clone();
                    drop(state);
                    let index = Discovery::scan(&root, *recursive);
                    state = lock();
                    state.discovery = Some(index);
                }
                state.action(path, data)
            }
            Self::Review(patch) if path == "/diff" => Ok(json!({"patch":patch})),
            Self::Review(_) => Err("a review link only provides its patch".into()),
            Self::Architecture(report) if path == "/architecture" => Ok(report.clone()),
            Self::Architecture(_) => Err("an architecture link only provides its report".into()),
        }
    }
}

struct Session {
    host: String,
    site: String,
    key: String,
    access: Access,
}

impl Session {
    fn respond(&self, mut stream: TcpStream) -> io::Result<bool> {
        stream.set_read_timeout(Some(Duration::from_secs(5)))?;
        stream.set_write_timeout(Some(Duration::from_secs(10)))?;
        let Received { method, path, headers, body } = receive(&stream)?;
        if headers.get("host") != Some(&self.host) || headers.get("origin") != Some(&self.site) {
            stream.write_all(b"HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n")?;
            return Ok(false);
        }
        let (status, response) = if method == "OPTIONS" {
            ("204 No Content", String::new())
        } else if method != "POST" || !headers.get("x-braki-key").is_some_and(|k| is_same(k, &self.key)) {
            ("403 Forbidden", "{}".to_string())
        } else if let Ok(data) = serde_json::from_slice(&body) {
            match self.access.action(&path, &data) {
                Ok(value) => ("200 OK", value.to_string()),
                Err(e) => ("409 Conflict", json!({"error":e}).to_string()),
            }
        } else {
            ("400 Bad Request", "{}".to_string())
        };
        write!(
            stream,
            "HTTP/1.1 {status}\r\nAccess-Control-Allow-Origin: {}\r\n\
            Access-Control-Allow-Headers: X-Braki-Key, Content-Type\r\nAccess-Control-Allow-Methods: POST\r\n\
            Access-Control-Max-Age: 300\r\nCache-Control: no-store\r\nContent-Type: application/json\r\n\
            X-Content-Type-Options: nosniff\r\nConnection: close\r\n\r\n{response}",
            self.site
        )?;
        Ok(status == "200 OK")
    }
}

pub fn serve(selected: Option<&Path>, open: bool, recursive: bool) -> Result<ExitCode, String> {
    let folder = selected.unwrap_or(Path::new(".")).canonicalize().map_err(|e| e.to_string())?;
    if !folder.is_dir() {
        return Err("choose a folder for braki edit".into());
    }
    let mut shown = super::words::shown_path(&braki::plain_path(&folder));
    let discover = if recursive {
        shown.push_str(" and its discovered subfolders");
        Some(true)
    } else if selected.is_none() {
        shown.push_str(" plus .braki/ and diagrams/");
        Some(false)
    } else {
        None
    };
    let workspace = Workspace { folder, discovery: None, open, child: None, result: None };
    let access = Access::Edit { workspace: Mutex::new(workspace), listing: Mutex::new(()), discover };
    listen(access, open, &shown)
}

fn read_patch(input: impl Read) -> Result<String, String> {
    const MAX_PATCH: u64 = 8 * 1024 * 1024;
    let mut patch = String::new();
    input.take(MAX_PATCH + 1).read_to_string(&mut patch).map_err(|e| format!("cannot read UTF-8 patch: {e}"))?;
    if patch.len() as u64 > MAX_PATCH {
        return Err("choose a patch up to 8 MiB".into());
    }
    if !patch.lines().any(|line| line.starts_with("diff --git ") || line.starts_with("--- ")) {
        return Err("no changes found. Supply a Git or unified diff".into());
    }
    Ok(patch)
}

pub fn review(input: &str, open: bool) -> Result<ExitCode, String> {
    let patch = if input == "-" {
        read_patch(io::stdin().lock())?
    } else {
        read_patch(fs::File::open(input).map_err(|e| format!("cannot open patch: {e}"))?)?
    };
    listen(Access::Review(patch), open, "")
}

pub(super) fn architecture(report: Value, open: bool) -> Result<ExitCode, String> {
    listen(Access::Architecture(report), open, "")
}

fn listen(access: Access, open: bool, shown: &str) -> Result<ExitCode, String> {
    let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).map_err(|e| e.to_string())?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();
    let session = Arc::new(Session { host: format!("127.0.0.1:{port}"), site: origin()?, key: key()?, access });
    let kind = match session.access {
        Access::Edit { .. } => "connect",
        Access::Review(_) => "review",
        Access::Architecture(_) => "architecture",
    };
    let snapshot = kind != "connect";
    let address = format!("{}/#{kind}={port}.{}", session.site, session.key);
    if snapshot {
        eprintln!("Allowing {} to read the {kind} snapshot once. Keep this link private:\n{address}", session.site);
    } else {
        eprintln!("Allowing {} to read and save .braki files in {shown} and request live runs.", session.site);
        eprintln!(
            "Keep this Connect CLI link private.\n{address}\nConnected folder available. Keep this terminal open. Ctrl+C disconnects."
        );
    }
    if open {
        let _ = super::live::show_page(&address, &super::home()?)?;
    }
    let count = Arc::new(AtomicUsize::new(0));
    for stream in listener.incoming().flatten() {
        if snapshot {
            // A preflight or failed request must not consume the one-time link.
            if session.respond(stream).unwrap_or(false) {
                break;
            }
            continue;
        }
        if count.load(Ordering::Relaxed) >= 16 {
            continue;
        }
        let (session, count) = (session.clone(), count.clone());
        count.fetch_add(1, Ordering::Relaxed);
        thread::spawn(move || {
            let _ = session.respond(stream);
            count.fetch_sub(1, Ordering::Relaxed);
        });
    }
    Ok(ExitCode::SUCCESS)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn review_is_a_bounded_patch_without_workspace_access() {
        let text = "--- old\n+++ new\n@@ -1 +1 @@\n-before\n+after\n";
        let access = Access::Review(read_patch(text.as_bytes()).unwrap());
        assert_eq!(access.action("/diff", &json!({})).unwrap()["patch"], text);
        for path in ["/files", "/save", "/run"] {
            assert!(access.action(path, &json!({"name":"test.braki"})).is_err());
        }
        assert!(read_patch("".as_bytes()).is_err());
        assert!(read_patch(format!("diff --git a/a b/a\n{}", "X".repeat(8 * 1024 * 1024)).as_bytes()).is_err());
    }
    #[test]
    fn architecture_links_only_allow_reading_the_report() {
        let report = json!({"version":1,"title":"Example"});
        let access = Access::Architecture(report.clone());
        assert_eq!(access.action("/architecture", &json!({})).unwrap(), report);
        for path in ["/files", "/save", "/run", "/diff"] {
            assert!(access.action(path, &json!({})).is_err());
        }
    }
    #[test]
    fn only_diagram_basenames() {
        for name in [
            "../bad.braki",
            "x\\w.braki",
            ".secret.braki",
            "aux.braki",
            "foo:bar.braki",
            "--yes",
            "-f.braki",
            "file.js",
        ] {
            assert!(!allowed(name), "{name}");
        }
        assert!(allowed("My diagram-2.braki"));
        assert!(allowed("components.braki"));
        assert!(!allowed("COM1.braki"));
    }

    #[test]
    fn project_discovery_and_explicit_folders_keep_saves_in_scope() {
        let folder = env::temp_dir().join(key().unwrap());
        for dir in ["diagrams/api", "node_modules/lib", ".git", "target", "other"] {
            fs::create_dir_all(folder.join(dir)).unwrap();
        }
        for name in
            ["flow.braki", "diagrams/api/flow.braki", "node_modules/lib/x.braki", ".git/x.braki", "target/x.braki"]
        {
            fs::write(folder.join(name), "[Original]").unwrap();
        }
        let mut workspace =
            Workspace { folder: folder.clone(), discovery: None, open: false, child: None, result: None };
        let list = |w: &mut Workspace| w.action("/files", &json!({})).unwrap()["files"].take();
        let mut save = json!({"name":"diagrams/api/flow.braki","source":"[Updated]","version":version("[Original]")});
        assert_eq!(list(&mut workspace).as_array().unwrap().len(), 1);
        assert!(workspace.action("/save", &save).is_err());
        workspace.discovery = Some(Discovery::scan(&folder, false));
        assert_eq!(workspace.action("/files", &json!({})).unwrap()["recursive"], false);
        fs::write(folder.join("diagrams/top.braki"), "[Top]").unwrap();
        assert_eq!(list(&mut workspace).as_array().unwrap().len(), 2);
        assert!(workspace.action("/save", &save).is_err());
        fs::remove_file(folder.join("diagrams/top.braki")).unwrap();
        workspace.discovery = Some(Discovery::scan(&folder, true));
        assert_eq!(list(&mut workspace).as_array().unwrap().len(), 2);
        workspace.action("/save", &save).unwrap();
        assert_eq!(fs::read_to_string(folder.join("diagrams/api/flow.braki")).unwrap(), "[Updated]");
        assert_eq!(fs::read_to_string(folder.join("flow.braki")).unwrap(), "[Original]");
        save["version"] = Value::Null;
        for name in ["../x.braki", "diagrams/../x.braki", "/x.braki", "other/x.braki", "target/new.braki"] {
            save["name"] = name.into();
            assert!(workspace.action("/save", &save).is_err());
        }
        assert!(!folder.join(".braki").exists());
        save["name"] = ".braki/new.braki".into();
        workspace.action("/save", &save).unwrap();
        assert_eq!(list(&mut workspace).as_array().unwrap().len(), 3);
        #[cfg(any(unix, windows))]
        {
            fs::rename(folder.join("diagrams"), folder.join("before")).unwrap();
            #[cfg(unix)]
            std::os::unix::fs::symlink("before", folder.join("diagrams")).unwrap();
            #[cfg(windows)]
            {
                let link = Command::new("cmd")
                    .args(["/d", "/c", "mklink", "/J", "diagrams", "before"])
                    .current_dir(&folder)
                    .output()
                    .unwrap();
                assert!(link.status.success(), "{}", String::from_utf8_lossy(&link.stderr));
            }
            save["name"] = "diagrams/api/new.braki".into();
            assert!(workspace.action("/save", &save).is_err());
            assert!(!folder.join("before/api/new.braki").exists());
            assert_eq!(list(&mut workspace).as_array().unwrap().len(), 2);
        }
        fs::remove_dir_all(folder).unwrap();
    }

    #[test]
    fn discovery_preserves_real_names_and_only_walks_again_on_refresh() {
        let folder = env::temp_dir().join(key().unwrap());
        fs::create_dir_all(folder.join("Diagrams")).unwrap();
        let case_sensitive = !folder.join("diagrams").exists();
        for name in ["Diagrams", "diagrams", "venv"] {
            fs::create_dir_all(folder.join(name)).unwrap();
            fs::write(folder.join(name).join("test.braki"), "[Test]").unwrap();
        }
        let mut expected = vec!["Diagrams/test.braki"];
        if case_sensitive {
            expected.push("diagrams/test.braki");
        }
        let workspace = Workspace { folder: folder.clone(), discovery: None, open: false, child: None, result: None };
        let access = Access::Edit { workspace: Mutex::new(workspace), listing: Mutex::new(()), discover: Some(true) };
        let names = |refresh| {
            let data = access.action("/files", &json!({"refresh":refresh})).unwrap();
            assert_eq!(data["recursive"], true);
            data["files"].as_array().unwrap().iter().map(|f| f["name"].as_str().unwrap().to_owned()).collect::<Vec<_>>()
        };
        assert_eq!(names(false), expected);
        fs::create_dir(folder.join("other")).unwrap();
        fs::write(folder.join("other/test.braki"), "[Extra]").unwrap();
        assert_eq!(names(false), expected);
        expected.push("other/test.braki");
        assert_eq!(names(true), expected);
        fs::remove_dir_all(folder).unwrap();
    }

    #[test]
    fn checks_versions_before_saving_or_running() {
        let folder = env::temp_dir().join(key().unwrap());
        fs::create_dir(&folder).unwrap();
        let file = folder.join("test.braki");
        let mut workspace =
            Workspace { folder: folder.clone(), discovery: None, open: false, child: None, result: None };
        let mut request = json!({"name":"test.braki","source":"[Hello]"});
        let created = workspace.action("/save", &request).unwrap();
        assert!(workspace.action("/save", &request).is_err());
        request["version"] = created["version"].clone();
        fs::write(&file, "[External]").unwrap();
        assert!(workspace.action("/save", &request).is_err());
        assert!(workspace.action("/run", &request).is_err());
        assert_eq!(fs::read_to_string(&file).unwrap(), "[External]");
        fs::remove_file(file).unwrap();
        fs::remove_dir(folder).unwrap();
    }
}
