//! Only a CLI scan can grant access to a subdirectory. Browser requests
//! select an indexed folder and a validated diagram basename independently.
use std::collections::BTreeSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

use super::allowed;

pub(super) struct Discovery {
    folders: BTreeSet<String>,
    scanned: Option<Instant>,
    recursive: bool,
}

pub(super) fn linked(meta: &fs::Metadata) -> bool {
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        // Junctions are reparse points, even when they aren't symlinks.
        if meta.file_attributes() & 0x400 != 0 {
            return true;
        }
    }
    meta.is_symlink()
}

fn include(name: &str) -> bool {
    (!name.starts_with('.') || name == ".braki")
        && !name.contains('\\')
        && !name.chars().any(char::is_control)
        && !matches!(name, "node_modules" | "vendor" | "target" | "dist" | "build" | "coverage" | "__pycache__")
}

// A directory can be replaced by a link while the editor is running.
fn checked(root: &Path, relative: &str) -> Option<PathBuf> {
    let mut path = root.to_owned();
    for part in relative.split('/') {
        path.push(part);
        let meta = path.symlink_metadata().ok()?;
        if !meta.is_dir() || linked(&meta) {
            return None;
        }
    }
    Some(path)
}

impl Discovery {
    pub(super) fn new(recursive: bool) -> Self {
        Self { folders: BTreeSet::from([".braki".into(), "diagrams".into()]), recursive, scanned: None }
    }

    pub(super) fn folders(&mut self, root: &Path, refresh: bool) -> impl Iterator<Item = (&str, PathBuf)> {
        // The editor polls for changes every two seconds. Only walk the
        // whole project on connection and periodically for new folders.
        if self.recursive && (refresh || self.scanned.is_none_or(|last| last.elapsed() >= Duration::from_secs(30))) {
            self.folders.retain(|d| d == ".braki" || d == "diagrams");
            let mut todo = vec![String::new()];
            while let Some(relative) = todo.pop() {
                let Some(folder) = checked(root, &relative) else { continue };
                let Ok(entries) = fs::read_dir(folder) else { continue };
                for entry in entries.flatten() {
                    let Ok(name) = entry.file_name().into_string() else { continue };
                    let Ok(kind) = entry.file_type() else { continue };
                    if kind.is_dir() && include(&name) {
                        todo.push(if relative.is_empty() { name } else { format!("{relative}/{name}") });
                    } else if !relative.is_empty() && kind.is_file() && allowed(&name) {
                        self.folders.insert(relative.clone());
                    }
                }
            }
            self.scanned = Some(Instant::now());
        }
        self.folders.iter().filter_map(move |dir| Some((dir.as_str(), checked(root, dir)?)))
    }

    pub(super) fn directory(&self, root: &Path, dir: &str, create: bool) -> Result<PathBuf, String> {
        // An empty project stays untouched until the first explicit save.
        if dir == ".braki" && create {
            match fs::create_dir(root.join(dir)) {
                Ok(()) => {}
                Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => {}
                Err(e) => return Err(e.to_string()),
            }
        }
        if !self.folders.contains(dir) {
            return Err("choose a discovered diagram folder".into());
        }
        checked(root, dir).ok_or_else(|| "diagram folder is missing or linked".into())
    }
}
