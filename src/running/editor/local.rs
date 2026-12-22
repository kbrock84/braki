//! Terminal workspace. Use the browser's discovery, version checks and atomic
//! save path without starting a server or granting a browser access.
use super::*;

pub struct Project {
    workspace: Workspace,
    pub name: Option<String>,
}
impl Project {
    pub fn open(target: Option<&Path>, recursive: bool) -> Result<Self, String> {
        let path = target.unwrap_or(Path::new("."));
        let file = path.extension().is_some_and(|s| s == "braki") && !path.is_dir();
        if file && recursive {
            return Err("use --discover with a folder".into());
        }
        let root =
            if file { path.parent().filter(|p| !p.as_os_str().is_empty()).unwrap_or(Path::new(".")) } else { path };
        let folder = root.canonicalize().map_err(|e| e.to_string())?;
        if !folder.is_dir() {
            return Err("choose a folder or a .braki file".into());
        }
        let name = if file {
            Some(
                path.file_name()
                    .and_then(|n| n.to_str())
                    .filter(|n| allowed(n))
                    .ok_or("invalid diagram name")?
                    .to_owned(),
            )
        } else {
            None
        };
        let discovery = (recursive || target.is_none()).then(|| Discovery::scan(&folder, recursive));
        Ok(Self { workspace: Workspace { folder, discovery, open: false, child: None, result: None }, name })
    }
    pub fn list(&self) -> Vec<String> {
        let mut files = vec![];
        let root = &self.workspace.folder;
        let sub = self.workspace.discovery.iter().flat_map(|index| index.folders(root));
        for (dir, path) in std::iter::once(("", root.clone())).chain(sub) {
            for item in fs::read_dir(path).into_iter().flatten().flatten() {
                if let Some(base) = item.file_name().to_str().filter(|s| allowed(s))
                    && item.file_type().is_ok_and(|k| k.is_file())
                {
                    files.push(if dir.is_empty() { base.into() } else { format!("{dir}/{base}") })
                }
            }
        }
        files.sort();
        files
    }
    pub fn new_name(&self, input: &str) -> Result<String, String> {
        let mut name = input.trim().to_owned();
        if !name.ends_with(".braki") {
            name.push_str(".braki")
        }
        if !allowed(&name) {
            return Err("Choose a simple diagram name".into());
        }
        Ok(self.workspace.discovery.as_ref().map_or_else(|| name.clone(), |d| format!("{}/{name}", d.save_folder)))
    }
    pub fn path(&self, name: &str) -> PathBuf {
        self.workspace.folder.join(name)
    }
    pub fn load(&self, name: &str) -> Result<Option<String>, String> {
        if let Some((dir, _)) = name.rsplit_once('/') {
            let d = self.workspace.discovery.as_ref().ok_or("unknown directory")?;
            if dir == d.save_folder && !self.workspace.folder.join(dir).exists() {
                return Ok(None);
            }
            d.directory(&self.workspace.folder, dir, false)?;
        }
        read(&self.path(name))
    }
    pub fn save(&mut self, name: &str, before: Option<&str>, source: &str) -> Result<(), String> {
        self.workspace.action("/save", &json!({"name":name,"source":source,"version":before.map(version)}))?;
        Ok(())
    }
}
