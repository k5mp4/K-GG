//! Which After Effects plugins K-GG may load.
//!
//! The renderer never names a file. It refers to a plugin by key, and only
//! `.aex` files found here have one: in Adobe's shared plug-in folder and in
//! folders the user picked in the native dialog.

use serde::Serialize;
use std::collections::HashSet;
use std::path::{Path, PathBuf};

const MAX_DEPTH: usize = 6;

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AePlugin {
    /// The match name After Effects identifies the effect by, or
    /// `file:<name>` when the plugin has no readable PiPL resource.
    pub key: String,
    pub name: String,
    pub category: String,
    #[serde(skip)]
    pub path: PathBuf,
}

pub fn shared_plugin_folder() -> Option<PathBuf> {
    let program_files = std::env::var_os("ProgramFiles")?;
    Some([Path::new(&program_files), Path::new(r"Adobe\Common\Plug-ins\7.0\MediaCore")].iter().collect())
}

/// Every effect in `folders`. The first of several files with one key wins.
pub fn scan(folders: &[PathBuf]) -> Vec<AePlugin> {
    let mut files = Vec::new();
    for folder in folders {
        collect_aex(folder, 0, &mut files);
    }
    let mut seen = HashSet::new();
    let mut plugins: Vec<AePlugin> = files
        .iter()
        .filter_map(|path| read_plugin(path))
        .filter(|plugin| seen.insert(plugin.key.clone()))
        .collect();
    plugins.sort_by_cached_key(|plugin| (plugin.category.to_lowercase(), plugin.name.to_lowercase()));
    plugins
}

fn collect_aex(folder: &Path, depth: usize, files: &mut Vec<PathBuf>) {
    let Ok(entries) = std::fs::read_dir(folder) else { return };
    let mut paths: Vec<PathBuf> =
        entries.flatten().map(|entry| entry.path()).filter(|path| !is_ignored(path)).collect();
    paths.sort();
    for path in paths {
        if path.is_dir() {
            if depth < MAX_DEPTH {
                collect_aex(&path, depth + 1, files);
            }
        } else if path.extension().is_some_and(|extension| extension.eq_ignore_ascii_case("aex")) {
            files.push(path);
        }
    }
}

/// After Effects skips files and folders whose name is in parentheses.
fn is_ignored(path: &Path) -> bool {
    path.file_name().and_then(|name| name.to_str()).is_some_and(|name| {
        name.starts_with('(') && (name.ends_with(')') || name.to_ascii_lowercase().ends_with(").aex"))
    })
}

/// Reads the PiPL resource from the file; the plugin's code does not run.
fn read_plugin(path: &Path) -> Option<AePlugin> {
    let stem = path.file_stem()?.to_string_lossy().trim().to_owned();
    let file_key = format!("file:{}", stem.to_lowercase());
    let Some(pipl) = aexlo::Pipl::read(path).ok().flatten() else {
        return Some(AePlugin { key: file_key, name: stem, category: String::new(), path: path.to_owned() });
    };
    // Importers and AEGPs are .aex files too, but not effects.
    if pipl.kind().is_some_and(|kind| kind != "eFKT") {
        return None;
    }
    let text = |value: Option<String>| value.map(|value| value.trim().to_owned()).filter(|value| !value.is_empty());
    Some(AePlugin {
        key: text(pipl.match_name()).unwrap_or(file_key),
        name: text(pipl.name()).unwrap_or(stem),
        category: text(pipl.category()).unwrap_or_default(),
        path: path.to_owned(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn scans_nested_folders_and_skips_what_after_effects_skips() {
        let root = std::env::temp_dir().join(format!("kgg-ae-catalog-{}", uuid::Uuid::new_v4()));
        for folder in ["Vendor", "(Disabled)", "Other"] {
            std::fs::create_dir_all(root.join(folder)).unwrap();
        }
        for file in ["Vendor/Glow.aex", "(Disabled)/Hidden.aex", "(Off).aex", "Blur.AEX", "note.txt", "Other/glow.aex"]
        {
            std::fs::write(root.join(file), b"not a real plugin").unwrap();
        }
        let plugins = scan(&[root.clone(), root.join("missing")]);
        std::fs::remove_dir_all(&root).unwrap();
        // "Other" sorts before "Vendor", so its Glow is the one that is kept.
        let found: Vec<_> = plugins.iter().map(|plugin| (plugin.key.as_str(), plugin.name.as_str())).collect();
        assert_eq!(found, [("file:blur", "Blur"), ("file:glow", "glow")]);
    }
}
