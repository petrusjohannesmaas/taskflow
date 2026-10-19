use crate::paths::Paths;
use std::path::Path;

/// The files carried across, as the name in the old Knipmes folder and the
/// name in the new one. Only these two move. The WebKit caches, `logs` and
/// `storage` in the old folder are disposable, and the Work folder sits
/// outside the data folder, so neither is touched.
const CARRIED: [(&str, &str); 2] = [("knipmes.db", "taskflow.db"), ("settings.json", "settings.json")];

/// Copies the old Knipmes data into the app's data folder, once.
///
/// The identifier changed on 18 October 2026, which moved the data folder with
/// it, so the first launch finds a new folder and an old one still full. Each
/// file is copied only when the new folder holds no file of that name, so a
/// later start can never replace a database the owner has since worked in. It
/// is a copy and never a move: the old folder is left exactly as it was.
///
/// The Todoist key is not carried across. It lives in the keyring under a
/// service named after the identifier, so the owner saves it once in API Keys.
///
/// A failure is an error rather than a silent skip. Skipping it would let the
/// app open a fresh empty database over data the owner still has, and the first
/// thing they would see is no clients and no timeblocks.
pub fn copy_into_new_folder(paths: &Paths) -> Result<(), String> {
    for (old_name, new_name) in CARRIED {
        copy_one(&paths.legacy_dir.join(old_name), &paths.data_dir.join(new_name))?;
    }
    Ok(())
}

/// Copies one file, unless either side says not to. A missing old file means
/// there is nothing to carry across, which is the normal first launch of a
/// fresh install. A present new file means the copy has already run.
fn copy_one(old: &Path, new: &Path) -> Result<(), String> {
    if !old.exists() || new.exists() {
        return Ok(());
    }
    // The new folder may not exist yet on a first launch, and the copy runs
    // before the database opens, which is what would otherwise create it.
    if let Some(folder) = new.parent() {
        std::fs::create_dir_all(folder)
            .map_err(|e| format!("Could not create the data folder {}: {e}", folder.display()))?;
    }
    std::fs::copy(old, new).map_err(|e| format!("Could not copy {} to {}: {e}", old.display(), new.display()))?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::BTreeMap;
    use tempfile::tempdir;

    const SETTINGS: &[u8] = br#"{"accent":"red","theme":"dark"}"#;

    /// A Knipmes folder holding a database and a settings file, and a Taskflow
    /// folder beside it. The database is built by the real migrations, so the
    /// copy has something worth copying.
    fn old_and_new() -> (tempfile::TempDir, Paths) {
        let dir = tempdir().unwrap();
        let legacy = dir.path().join("knipmes");
        std::fs::create_dir_all(&legacy).unwrap();
        {
            let mut connection = rusqlite::Connection::open(legacy.join("knipmes.db")).unwrap();
            crate::db::migrate(&mut connection, crate::db::MIGRATIONS).unwrap();
        }
        std::fs::write(legacy.join("settings.json"), SETTINGS).unwrap();

        let paths = Paths {
            data_dir: dir.path().join("taskflow"),
            work_dir: dir.path().join("Work"),
            legacy_dir: legacy,
            e2e: false,
        };
        (dir, paths)
    }

    /// Every file under a folder with its bytes, so a change to the old folder
    /// shows up whatever its name is.
    fn contents(folder: &Path) -> BTreeMap<String, Vec<u8>> {
        let mut files = BTreeMap::new();
        let mut stack = vec![folder.to_path_buf()];
        while let Some(current) = stack.pop() {
            for entry in std::fs::read_dir(&current).unwrap() {
                let path = entry.unwrap().path();
                if path.is_dir() {
                    stack.push(path);
                } else {
                    files.insert(
                        path.strip_prefix(folder).unwrap().to_string_lossy().into_owned(),
                        std::fs::read(&path).unwrap(),
                    );
                }
            }
        }
        files
    }

    #[test]
    fn an_empty_taskflow_folder_receives_the_database_and_the_settings() {
        let (_dir, paths) = old_and_new();
        copy_into_new_folder(&paths).unwrap();

        assert!(paths.data_dir.join("taskflow.db").is_file());
        assert_eq!(std::fs::read(paths.data_dir.join("settings.json")).unwrap(), SETTINGS);
    }

    #[test]
    fn the_copied_database_opens_at_the_version_the_old_one_had() {
        let (_dir, paths) = old_and_new();
        copy_into_new_folder(&paths).unwrap();

        let copied = paths.data_dir.join("taskflow.db");
        let connection = crate::db::open_with(&copied, crate::db::MIGRATIONS).unwrap();
        let version: i64 = connection.pragma_query_value(None, "user_version", |row| row.get(0)).unwrap();
        assert_eq!(version, crate::db::MIGRATIONS.len() as i64);
    }

    #[test]
    fn a_missing_taskflow_folder_is_created_by_the_copy() {
        let (_dir, paths) = old_and_new();
        assert!(!paths.data_dir.exists());

        copy_into_new_folder(&paths).unwrap();
        assert!(paths.data_dir.join("taskflow.db").is_file());
    }

    #[test]
    fn a_settings_file_the_owner_already_has_is_left_alone() {
        let (_dir, paths) = old_and_new();
        std::fs::create_dir_all(&paths.data_dir).unwrap();
        std::fs::write(paths.data_dir.join("settings.json"), br#"{"theme":"sepia"}"#).unwrap();

        copy_into_new_folder(&paths).unwrap();

        // The database came across in the same run, so the settings file was
        // passed over rather than the whole copy being skipped.
        assert!(paths.data_dir.join("taskflow.db").is_file());
        assert_eq!(std::fs::read(paths.data_dir.join("settings.json")).unwrap(), br#"{"theme":"sepia"}"#);
    }

    #[test]
    fn a_second_start_changes_neither_file() {
        let (_dir, paths) = old_and_new();
        copy_into_new_folder(&paths).unwrap();

        // The owner works in the copy, so it no longer matches the old file.
        let worked_in = paths.data_dir.join("taskflow.db");
        let connection = rusqlite::Connection::open(&worked_in).unwrap();
        connection.execute("INSERT INTO clients (name, name_key) VALUES ('Larchmont Studio', 'larchmont studio')", []).unwrap();
        drop(connection);
        let after_work = std::fs::read(&worked_in).unwrap();

        copy_into_new_folder(&paths).unwrap();
        assert_eq!(std::fs::read(&worked_in).unwrap(), after_work);
        assert_eq!(std::fs::read(paths.data_dir.join("settings.json")).unwrap(), SETTINGS);
    }

    #[test]
    fn the_old_folder_holds_the_same_names_and_the_same_bytes_afterwards() {
        let (_dir, paths) = old_and_new();
        let before = contents(&paths.legacy_dir);

        copy_into_new_folder(&paths).unwrap();
        // The copy has to have done something, or this test proves nothing.
        assert!(paths.data_dir.join("taskflow.db").is_file());
        assert_eq!(contents(&paths.legacy_dir), before);

        // The same again after a second start, so the gate is checked too.
        copy_into_new_folder(&paths).unwrap();
        assert_eq!(contents(&paths.legacy_dir), before);
    }

    #[test]
    fn a_fresh_install_with_no_knipmes_folder_copies_nothing() {
        let dir = tempdir().unwrap();
        let paths = Paths {
            data_dir: dir.path().join("taskflow"),
            work_dir: dir.path().join("Work"),
            legacy_dir: dir.path().join("knipmes"),
            e2e: false,
        };

        copy_into_new_folder(&paths).unwrap();
        assert!(!paths.data_dir.join("taskflow.db").exists());
        assert!(!paths.data_dir.exists());
    }

    #[test]
    fn a_copy_that_cannot_be_written_is_an_error() {
        let (_dir, paths) = old_and_new();
        // A folder where the old database belongs. The gate lets it through,
        // because the file is there, and the copy then has nothing readable to
        // take. The cause is forced, because a real one needs a full disk or a
        // folder the machine cannot write to, and what is being checked is that
        // the failure is reported instead of skipped.
        std::fs::remove_file(paths.legacy_dir.join("knipmes.db")).unwrap();
        std::fs::create_dir_all(paths.legacy_dir.join("knipmes.db")).unwrap();

        let error = copy_into_new_folder(&paths).unwrap_err();
        assert!(error.contains("knipmes.db"), "{}", error);
        assert!(error.contains("taskflow.db"), "{}", error);
        // Nothing half-written is left where the app would open it.
        assert!(!paths.data_dir.join("taskflow.db").exists());
    }

    #[test]
    fn nothing_is_copied_from_a_folder_the_e2e_run_owns() {
        // A wdio build points legacy_dir at an empty folder, so a run can never
        // reach the owner's real data. See paths::resolve_paths.
        let dir = tempdir().unwrap();
        let paths = Paths {
            data_dir: dir.path().join("data"),
            work_dir: dir.path().join("Work"),
            legacy_dir: dir.path().join("legacy"),
            e2e: true,
        };
        std::fs::create_dir_all(&paths.data_dir).unwrap();
        std::fs::write(paths.data_dir.join("taskflow.db"), b"the e2e database").unwrap();

        copy_into_new_folder(&paths).unwrap();
        assert_eq!(std::fs::read(paths.data_dir.join("taskflow.db")).unwrap(), b"the e2e database");
    }
}
