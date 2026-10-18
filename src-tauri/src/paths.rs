use std::path::{Path, PathBuf};

/// Where the app keeps its files.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Paths {
    /// Holds `taskflow.db` and the other app files.
    pub data_dir: PathBuf,
    /// Holds one folder per Tracker client.
    pub work_dir: PathBuf,
    /// True when an e2e override moved the folders, so the app also swaps the
    /// system keyring for a file.
    pub e2e: bool,
}

/// Works out the paths from the home folder and the app data folder. A usable
/// `e2e_dir` moves both under it, so a test run never touches real data.
pub fn resolve_paths(home: &Path, data_dir: &Path, e2e_dir: Option<&Path>) -> Paths {
    match e2e_dir.filter(|dir| !dir.as_os_str().is_empty()) {
        Some(dir) => Paths { data_dir: dir.join("data"), work_dir: dir.join("Work"), e2e: true },
        None => Paths {
            data_dir: data_dir.to_path_buf(),
            work_dir: home.join("Documents").join("Work"),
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
    fn ignores_an_empty_override() {
        let paths = resolve_paths(
            Path::new("/home/u"),
            Path::new("/home/u/.local/share/app"),
            Some(Path::new("")),
        );
        assert_eq!(paths.work_dir, Path::new("/home/u/Documents/Work"));
        assert!(!paths.e2e);
    }
}
