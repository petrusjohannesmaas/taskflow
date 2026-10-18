use std::path::{Path, PathBuf};

/// Where the app keeps its files.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Paths {
    /// Holds `taskflow.db` and the other app files.
    pub data_dir: PathBuf,
    /// Holds one folder per Tracker client.
    pub work_dir: PathBuf,
    /// The Knipmes folder `migration.rs` reads, and that only a copy reads.
    pub legacy_dir: PathBuf,
    /// True when an e2e override moved the folders, so the app also swaps the
    /// system keyring for a file.
    pub e2e: bool,
}

/// The app's own identifier, and so the data folder Tauri hands us. Nothing in
/// `resolve_paths` uses it: Tauri reads it out of `tauri.conf.json`. A test
/// below pins the two against each other, because nothing at build time does.
#[cfg_attr(not(test), allow(dead_code))]
const IDENTIFIER: &str = "com.petrusjohannesmaas.taskflow";

/// The data folder the app used until 18 October 2026, when the identifier
/// changed. The copy in `migration.rs` reads it once and never writes to it.
const LEGACY_IDENTIFIER: &str = "com.petrusjohannesmaas.knipmes";

/// Works out the paths from the home folder and the app data folder. A usable
/// `e2e_dir` moves both under it, so a test run never touches real data.
pub fn resolve_paths(home: &Path, data_dir: &Path, e2e_dir: Option<&Path>) -> Paths {
    match e2e_dir.filter(|dir| !dir.as_os_str().is_empty()) {
        Some(dir) => Paths {
            data_dir: dir.join("data"),
            work_dir: dir.join("Work"),
            legacy_dir: dir.join("legacy"),
            e2e: true,
        },
        None => Paths {
            data_dir: data_dir.to_path_buf(),
            work_dir: home.join("Documents").join("Work"),
            legacy_dir: home.join(".local/share").join(LEGACY_IDENTIFIER),
            e2e: false,
        },
    }
}

/// The e2e folder comes from `TASKFLOW_E2E_DIR`, which only a `wdio` build reads.
#[cfg(feature = "wdio")]
fn e2e_dir() -> Option<PathBuf> {
    std::env::var_os("TASKFLOW_E2E_DIR").map(PathBuf::from)
}

#[cfg(not(feature = "wdio"))]
fn e2e_dir() -> Option<PathBuf> {
    None
}

/// The paths for this build: the real ones, or the e2e ones in a `wdio` build.
pub fn resolve(home: &Path, data_dir: &Path) -> Paths {
    resolve_paths(home, data_dir, e2e_dir().as_deref())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn uses_the_data_folder_and_documents_work_without_an_override() {
        let paths = resolve_paths(Path::new("/home/u"), Path::new("/home/u/.local/share/app"), None);
        assert_eq!(paths.data_dir, Path::new("/home/u/.local/share/app"));
        assert_eq!(paths.work_dir, Path::new("/home/u/Documents/Work"));
        assert!(!paths.e2e);
    }

    #[test]
    fn reads_the_knipmes_folder_from_the_home_folder() {
        // Not from the app's own data folder, which the identifier just moved.
        let paths = resolve_paths(Path::new("/home/u"), Path::new("/home/u/.local/share/taskflow"), None);
        assert_eq!(paths.legacy_dir, Path::new("/home/u/.local/share/com.petrusjohannesmaas.knipmes"));
        assert_ne!(paths.legacy_dir, paths.data_dir);
    }

    #[test]
    fn the_identifier_is_the_folder_the_app_reads_and_writes() {
        // A wrong identifier moves the data folder, and with it the data.
        assert_eq!(IDENTIFIER, "com.petrusjohannesmaas.taskflow");
        assert_ne!(IDENTIFIER, LEGACY_IDENTIFIER);
    }

    #[test]
    fn the_named_identifier_is_the_one_the_app_is_built_with() {
        // `data_dir` comes from Tauri, which reads the identifier out of
        // tauri.conf.json. Keeping the two in step stops the app reading one
        // folder and the config promising another.
        let config = std::fs::read_to_string(concat!(env!("CARGO_MANIFEST_DIR"), "/tauri.conf.json")).unwrap();
        assert!(config.contains(&format!("\"identifier\": \"{IDENTIFIER}\"")), "{}", config);
    }

    #[test]
    fn moves_both_folders_under_the_override() {
        let paths = resolve_paths(
            Path::new("/home/u"),
            Path::new("/home/u/.local/share/app"),
            Some(Path::new("/tmp/e2e")),
        );
        assert_eq!(paths.data_dir, Path::new("/tmp/e2e/data"));
        assert_eq!(paths.work_dir, Path::new("/tmp/e2e/Work"));
        assert!(paths.e2e);
    }

    #[test]
    fn an_override_also_moves_the_folder_the_copy_reads() {
        // Without this, an end-to-end run would read the owner's real Knipmes
        // data and copy it into its temporary folder.
        let paths = resolve_paths(
            Path::new("/home/u"),
            Path::new("/home/u/.local/share/taskflow"),
            Some(Path::new("/tmp/e2e")),
        );
        assert_eq!(paths.legacy_dir, Path::new("/tmp/e2e/legacy"));
        assert!(paths.legacy_dir.starts_with("/tmp/e2e"));
    }

    #[test]
    fn ignores_an_empty_override() {
        let paths = resolve_paths(
            Path::new("/home/u"),
            Path::new("/home/u/.local/share/app"),
            Some(Path::new("")),
        );
        assert_eq!(paths.work_dir, Path::new("/home/u/Documents/Work"));
        assert_eq!(paths.legacy_dir, Path::new("/home/u/.local/share/com.petrusjohannesmaas.knipmes"));
        assert!(!paths.e2e);
    }
}
