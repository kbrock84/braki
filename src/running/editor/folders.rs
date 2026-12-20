//! Only a CLI scan can grant access to a subdirectory. Browser requests
//! select an indexed folder and a validated diagram basename independently.
use std::collections::{BTreeSet, VecDeque};
use std::fs;
use std::path::{Path, PathBuf};

use super::allowed;

const MAX_FOLDERS: usize = 4096;
const MAX_DEPTH: usize = 16;
const SKIP: &[&str] =
    &["node_modules", "vendor", "target", "dist", "build", "coverage", "__pycache__", "venv", "out", "bin", "obj"];

pub(super) struct Discovery {
    folders: BTreeSet<String>,
    pub save_folder: String,
    pub limited: bool,
    pub recursive: bool,
}

// Use the actual directory spelling only if the preset resolves here.
// A case-sensitive volume may contain both Diagrams and diagrams.
fn preset(root: &Path, name: &str) -> Option<String> {
    checked(root, name)?;
    fs::read_dir(root)
        .ok()?
        .flatten()
        .filter_map(|entry| entry.file_name().into_string().ok())
        .filter(|entry| entry.eq_ignore_ascii_case(name))
        .min_by_key(|entry| entry != name)
}

fn include(name: &str) -> bool {
    (!name.starts_with('.') || name == ".braki")
        && !name.contains('\\')
        && !name.chars().any(char::is_control)
        && !SKIP.contains(&name)
}

// A directory can be replaced by a link while the editor is running.
fn checked(root: &Path, relative: &str) -> Option<PathBuf> {
    let mut path = root.to_owned();
    for part in relative.split('/') {
        path.push(part);
        let meta = path.symlink_metadata().ok()?;
        if !meta.is_dir() || meta.is_symlink() {
            return None;
        }
    }
    Some(path)
}

impl Discovery {
    pub(super) fn scan(root: &Path, recursive: bool) -> Self {
        let save_folder = preset(root, ".braki").unwrap_or_else(|| ".braki".into());
        let diagrams = preset(root, "diagrams").unwrap_or_else(|| "diagrams".into());
        let folders = BTreeSet::from([save_folder.clone(), diagrams]);
        let mut index = Self { folders, save_folder, limited: false, recursive };
        if recursive {
            index.walk(root);
        }
        if index.limited {
            eprintln!(
                "Diagram scan reached its limit ({MAX_FOLDERS} folders or {MAX_DEPTH} levels). Use braki edit <folder> --discover to narrow the scan."
            );
        }
        index
    }

    fn walk(&mut self, root: &Path) {
        // Budget the queue as well as the walk. Visit shallow folders first.
        let mut todo = VecDeque::from([(String::new(), 0)]);
        let mut count = 0;
        while let Some((relative, depth)) = todo.pop_front() {
            let Some(folder) = checked(root, &relative) else { continue };
            let Ok(entries) = fs::read_dir(folder) else { continue };
            for entry in entries.flatten() {
                let Ok(name) = entry.file_name().into_string() else { continue };
                let Ok(kind) = entry.file_type() else { continue };
                if kind.is_dir() && (include(&name) || (depth == 0 && name == self.save_folder)) {
                    if depth == MAX_DEPTH || count == MAX_FOLDERS {
                        self.limited = true;
                        continue;
                    }
                    count += 1;
                    let child = if relative.is_empty() { name } else { format!("{relative}/{name}") };
                    todo.push_back((child, depth + 1));
                } else if !relative.is_empty() && kind.is_file() && allowed(&name) {
                    self.folders.insert(relative.clone());
                }
            }
        }
    }

    pub(super) fn folders(&self, root: &Path) -> impl Iterator<Item = (&str, PathBuf)> {
        self.folders.iter().filter_map(move |dir| Some((dir.as_str(), checked(root, dir)?)))
    }

    pub(super) fn directory(&self, root: &Path, dir: &str, create: bool) -> Result<PathBuf, String> {
        // An empty project stays untouched until the first explicit save.
        if dir == self.save_folder && create {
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
