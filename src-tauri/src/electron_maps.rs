//! The maps of the previous WiseMapping Desktop (Electron), which this app replaces. It kept them,
//! one `.wxml` file each, in its own data folder.

use std::{fs, io, path::Path};
use tauri::{AppHandle, Manager, Runtime};

/// The folder of the app's maps where they go. Its name is given by the page, in the user's language.
pub const FOLDER_ID: &str = "wisemapping-desktop";
/// Where the Electron app kept its data, inside the folder of the settings of each system.
const ELECTRON_FOLDER: &str = "WiseMapping";
const DONE_MARK: &str = "electron-maps-imported";

/// Copies them once, and gives how many. The files of the previous app are left where they are.
#[tauri::command]
pub async fn import_electron_maps<R: Runtime>(app: AppHandle<R>) -> Result<usize, String> {
    if cfg!(mobile) {
        return Ok(0);
    }
    let paths = app.path();
    let path = |result: tauri::Result<std::path::PathBuf>| result.map_err(|e| e.to_string());
    let source = path(paths.config_dir())?.join(ELECTRON_FOLDER);
    let target = path(paths.document_dir())?
        .join("WiseMapping")
        .join(FOLDER_ID);
    // Not next to the maps: whoever deletes the folder does not want them back.
    let settings = path(paths.app_config_dir())?;
    import_once(&source, &target, &settings).map_err(|e| e.to_string())
}

fn import_once(source: &Path, target: &Path, settings: &Path) -> io::Result<usize> {
    let mark = settings.join(DONE_MARK);
    if mark.exists() {
        return Ok(0);
    }
    let copied = if source.is_dir() {
        copy_maps(source, target)?
    } else {
        0
    };
    fs::create_dir_all(settings)?;
    fs::write(mark, "")?;
    Ok(copied)
}

fn copy_maps(source: &Path, target: &Path) -> io::Result<usize> {
    let mut copied = 0;
    for entry in fs::read_dir(source)? {
        let from = entry?.path();
        let is_map = from.is_file() && from.extension().is_some_and(|e| e == "wxml");
        let Some(name) = from.file_name().filter(|_| is_map) else {
            continue;
        };
        let to = target.join(name);
        // From an import that did not get to the end.
        if to.exists() {
            continue;
        }
        fs::create_dir_all(target)?;
        // Under another name until it is whole.
        let partial = to.with_extension("tmp");
        fs::copy(&from, &partial)?;
        // The list of maps is sorted by date.
        if let Ok(modified) = from.metadata().and_then(|m| m.modified()) {
            let _ = fs::File::options()
                .write(true)
                .open(&partial)
                .and_then(|file| file.set_modified(modified));
        }
        fs::rename(&partial, &to)?;
        copied += 1;
    }
    Ok(copied)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{
        path::PathBuf,
        time::{Duration, SystemTime},
    };

    fn empty_dir(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("wisemapping-{}-{name}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn copies_the_maps_once_with_their_dates() {
        let root = empty_dir("copies");
        let (source, target, settings) = (root.join("old"), root.join("new"), root.join("app"));
        fs::create_dir_all(source.join("Cache")).unwrap();
        fs::write(source.join("a.wxml"), "<map/>").unwrap();
        fs::write(source.join("b.wxml"), "<map/>").unwrap();
        fs::write(source.join("Preferences"), "{}").unwrap();
        let old = SystemTime::now() - Duration::from_secs(86_400);
        let file = fs::File::options().write(true).open(source.join("a.wxml"));
        file.unwrap().set_modified(old).unwrap();

        assert_eq!(import_once(&source, &target, &settings).unwrap(), 2);
        assert_eq!(fs::read_dir(&target).unwrap().count(), 2);
        assert!(source.join("a.wxml").exists());
        let modified = target
            .join("a.wxml")
            .metadata()
            .unwrap()
            .modified()
            .unwrap();
        assert!(modified.duration_since(old).unwrap_or_default() < Duration::from_secs(1));

        // Deleted by the user: it does not come back.
        fs::remove_dir_all(&target).unwrap();
        assert_eq!(import_once(&source, &target, &settings).unwrap(), 0);
        assert!(!target.exists());
    }

    #[test]
    fn has_nothing_to_do_without_the_previous_app() {
        let root = empty_dir("nothing");
        let result = import_once(&root.join("old"), &root.join("new"), &root.join("app"));
        assert_eq!(result.unwrap(), 0);
        assert!(!root.join("new").exists());
    }
}
