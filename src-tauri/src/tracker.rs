//! Clients, activities and the `Time` folder each client gets under the Work
//! folder. Timeblocks have a table here because deletes cascade to them. Their
//! commands come with the timeblock form.

use crate::error::AppError;
use rusqlite::Connection;
use serde::Serialize;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};

/// A client with how many timeblocks use it, for the delete confirmation.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Client {
    pub id: i64,
    pub name: String,
    pub timeblocks: i64,
}

/// An activity with how many timeblocks use it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Activity {
    pub id: i64,
    pub name: String,
    pub timeblocks: i64,
}

fn db_error(error: rusqlite::Error) -> AppError {
    AppError::storage(format!("The database failed: {error}"))
}

/// The lower-case form two names are compared by, so "Acme" and "acme" clash.
fn name_key(name: &str) -> String {
    name.trim().to_lowercase()
}

fn is_taken(connection: &Connection, table: &str, key: &str) -> Result<bool, AppError> {
    // `table` is always a literal from this file.
    connection
        .query_row(&format!("SELECT count(*) FROM {table} WHERE name_key = ?1"), [key], |row| row.get::<_, i64>(0))
        .map(|count| count > 0)
        .map_err(db_error)
}

/// A name that can be a folder directly under the Work folder.
fn check_folder_name(name: &str) -> Result<(), AppError> {
    if name.is_empty() {
        return Err(AppError::invalid("The name can't be empty."));
    }
    if name == "." || name == ".." {
        return Err(AppError::invalid("The name can't be \".\" or \"..\", because those are folder names."));
    }
    if name.contains('/') {
        return Err(AppError::invalid("The name can't contain a slash, because it is also a folder name."));
    }
    if name.contains('\0') {
        return Err(AppError::invalid("The name can't contain a NUL character."));
    }
    Ok(())
}

/// Trims a client name and refuses one that can't be a folder name, or that
/// another client already has.
pub fn check_client_name(connection: &Connection, name: &str) -> Result<String, AppError> {
    let name = name.trim();
    check_folder_name(name)?;
    if is_taken(connection, "clients", &name_key(name))? {
        return Err(AppError::invalid(format!("A client named \"{name}\" already exists.")));
    }
    Ok(name.to_string())
}

fn time_folder(work_dir: &Path, client_name: &str) -> PathBuf {
    work_dir.join(client_name).join("Time")
}

/// Creates `<work>/<name>/Time/`, then the client row. An existing folder is kept as it is.
pub fn add_client(connection: &mut Connection, work_dir: &Path, name: &str) -> Result<Client, AppError> {
    let name = check_client_name(connection, name)?;
    let folder = time_folder(work_dir, &name);
    fs::create_dir_all(&folder)
        .map_err(|e| AppError::storage(format!("Could not create the Time folder {}: {e}", folder.display())))?;
    let id = insert_named(connection, "clients", &name)?;
    Ok(Client { id, name, timeblocks: 0 })
}

fn insert_named(connection: &Connection, table: &str, name: &str) -> Result<i64, AppError> {
    connection
        .execute(&format!("INSERT INTO {table} (name, name_key) VALUES (?1, ?2)"), (name, name_key(name)))
        .map_err(db_error)?;
    Ok(connection.last_insert_rowid())
}

pub fn list_clients(connection: &Connection) -> Result<Vec<Client>, AppError> {
    let mut statement = connection
        .prepare(
            "SELECT c.id, c.name, count(t.id) FROM clients c
             LEFT JOIN timeblocks t ON t.client_id = c.id
             GROUP BY c.id ORDER BY c.name_key",
        )
        .map_err(db_error)?;
    let rows = statement
        .query_map([], |row| Ok(Client { id: row.get(0)?, name: row.get(1)?, timeblocks: row.get(2)? }))
        .map_err(db_error)?;
    rows.collect::<Result<_, _>>().map_err(db_error)
}

/// Deletes the client, its timeblocks and its `Time` folder in one transaction.
/// If the folder can't be deleted, nothing changes.
pub fn delete_client(connection: &mut Connection, work_dir: &Path, id: i64) -> Result<(), AppError> {
    let transaction = connection.transaction().map_err(db_error)?;
    let name: String = transaction
        .query_row("SELECT name FROM clients WHERE id = ?1", [id], |row| row.get(0))
        .map_err(|_| AppError::invalid("That client no longer exists."))?;
    // The name was checked when the client was added. Checking it again keeps a
    // damaged row from pointing the delete outside the Work folder.
    check_folder_name(&name)?;
    transaction.execute("DELETE FROM clients WHERE id = ?1", [id]).map_err(db_error)?;
    delete_time_folder(&time_folder(work_dir, &name))?;
    transaction.commit().map_err(db_error)
}

/// Deletes only the `Time` folder itself. A link is removed as a link, so its
/// target stays, and a missing folder is not an error.
fn delete_time_folder(folder: &Path) -> Result<(), AppError> {
    let kind = match fs::symlink_metadata(folder) {
        Ok(metadata) => metadata.file_type(),
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(()),
        Err(e) => return Err(AppError::storage(format!("Could not look at {}: {e}", folder.display()))),
    };
    let result = if kind.is_symlink() {
        fs::remove_file(folder)
    } else if kind.is_dir() {
        fs::remove_dir_all(folder)
    } else {
        // A plain file called Time is not the folder this app made.
        return Ok(());
    };
    result.map_err(|e| AppError::storage(format!("Could not delete the Time folder {}: {e}", folder.display())))
}

pub fn add_activity(connection: &mut Connection, name: &str) -> Result<Activity, AppError> {
    let name = name.trim();
    if name.is_empty() {
        return Err(AppError::invalid("The name can't be empty."));
    }
    if is_taken(connection, "activities", &name_key(name))? {
        return Err(AppError::invalid(format!("An activity named \"{name}\" already exists.")));
    }
    let id = insert_named(connection, "activities", name)?;
    Ok(Activity { id, name: name.to_string(), timeblocks: 0 })
}

pub fn list_activities(connection: &Connection) -> Result<Vec<Activity>, AppError> {
    let mut statement = connection
        .prepare(
            "SELECT a.id, a.name, count(t.id) FROM activities a
             LEFT JOIN timeblocks t ON t.activity_id = a.id
             GROUP BY a.id ORDER BY a.name_key",
        )
        .map_err(db_error)?;
    let rows = statement
        .query_map([], |row| Ok(Activity { id: row.get(0)?, name: row.get(1)?, timeblocks: row.get(2)? }))
        .map_err(db_error)?;
    rows.collect::<Result<_, _>>().map_err(db_error)
}

/// Deletes the activity and its timeblocks.
pub fn delete_activity(connection: &mut Connection, id: i64) -> Result<(), AppError> {
    let deleted = connection.execute("DELETE FROM activities WHERE id = ?1", [id]).map_err(db_error)?;
    if deleted == 0 {
        return Err(AppError::invalid("That activity no longer exists."));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db;
    use crate::error::ErrorKind;
    use std::fs;
    use std::os::unix::fs::PermissionsExt;
    use tempfile::{tempdir, TempDir};

    struct Setup {
        // Holds the temporary folder open. The Work folder is `work` inside it.
        root: TempDir,
        connection: Connection,
    }

    impl Setup {
        fn new() -> Self {
            Self { root: tempdir().unwrap(), connection: db::open_memory() }
        }

        fn work(&self) -> std::path::PathBuf {
            self.root.path().join("Work")
        }

        fn add(&mut self, name: &str) -> Result<Client, AppError> {
            let work = self.work();
            add_client(&mut self.connection, &work, name)
        }

        fn timeblock(&self, client: i64, activity: i64) {
            self.connection
                .execute(
                    "INSERT INTO timeblocks (client_id, activity_id, date, start_time, end_time, description)
                     VALUES (?1, ?2, '2026-10-10', '09:00', '10:00', '')",
                    [client, activity],
                )
                .unwrap();
        }

        fn timeblock_count(&self) -> i64 {
            self.connection.query_row("SELECT count(*) FROM timeblocks", [], |r| r.get(0)).unwrap()
        }
    }

    fn names(clients: &[Client]) -> Vec<&str> {
        clients.iter().map(|c| c.name.as_str()).collect()
    }

    #[test]
    fn the_first_migration_creates_the_three_tables() {
        let setup = Setup::new();
        let tables: Vec<String> = setup
            .connection
            .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
            .unwrap()
            .query_map([], |r| r.get(0))
            .unwrap()
            .collect::<Result<_, _>>()
            .unwrap();
        assert_eq!(tables, ["activities", "clients", "timeblocks"]);
    }

    #[test]
    fn a_timeblock_must_end_after_it_starts() {
        let mut setup = Setup::new();
        let client = setup.add("Acme").unwrap();
        let activity = add_activity(&mut setup.connection, "Design").unwrap();
        let result = setup.connection.execute(
            "INSERT INTO timeblocks (client_id, activity_id, date, start_time, end_time) VALUES (?1, ?2, '2026-10-10', '10:00', '10:00')",
            [client.id, activity.id],
        );
        assert!(result.is_err());
    }

    #[test]
    fn adds_a_client_and_creates_its_time_folder() {
        let mut setup = Setup::new();

        let client = setup.add("Acme").unwrap();

        assert_eq!((client.name.as_str(), client.timeblocks), ("Acme", 0));
        assert!(setup.work().join("Acme").join("Time").is_dir());
        assert_eq!(names(&list_clients(&setup.connection).unwrap()), ["Acme"]);
    }

    #[test]
    fn trims_the_name_before_it_checks_and_saves() {
        let mut setup = Setup::new();

        let client = setup.add("  Acme Ltd \n").unwrap();

        assert_eq!(client.name, "Acme Ltd");
        assert!(setup.work().join("Acme Ltd").join("Time").is_dir());
    }

    #[test]
    fn refuses_names_that_cannot_be_a_folder_and_creates_nothing() {
        let table = [
            ("", "empty"),
            ("   ", "empty"),
            (".", "folder"),
            ("..", "folder"),
            ("a/b", "slash"),
            ("/", "slash"),
            ("../Time", "slash"),
            ("a\0b", "character"),
        ];
        for (name, reason) in table {
            let mut setup = Setup::new();
            let sentinel = setup.root.path().join("sentinel.txt");
            fs::write(&sentinel, "keep").unwrap();

            let error = setup.add(name).unwrap_err();

            assert_eq!(error.kind, ErrorKind::Invalid, "{name:?}");
            assert!(error.message.to_lowercase().contains(reason), "{name:?}: {}", error.message);
            assert!(list_clients(&setup.connection).unwrap().is_empty(), "{name:?}");
            assert!(!setup.work().exists(), "{name:?} made the Work folder");
            assert!(!setup.root.path().join("Time").exists(), "{name:?} made a Time folder outside Work");
            assert!(sentinel.exists());
        }
    }

    #[test]
    fn accepts_names_with_spaces_dots_and_other_letters() {
        let mut setup = Setup::new();
        for name in ["Acme & Sons", "...", ".hidden", "Ünïcode Co", "日本語"] {
            setup.add(name).unwrap_or_else(|e| panic!("{name}: {e}"));
            assert!(setup.work().join(name).join("Time").is_dir(), "{name}");
        }
    }

    #[test]
    fn refuses_a_name_already_used_ignoring_capitals() {
        let mut setup = Setup::new();
        setup.add("Acme").unwrap();

        for name in ["Acme", "acme", "ACME", " acme "] {
            let error = setup.add(name).unwrap_err();
            assert_eq!(error.kind, ErrorKind::Invalid, "{name}");
            assert!(error.message.contains("already"), "{}", error.message);
        }
        assert_eq!(list_clients(&setup.connection).unwrap().len(), 1);
    }

    #[test]
    fn ignores_capitals_beyond_ascii_too() {
        let mut setup = Setup::new();
        setup.add("Émile").unwrap();

        assert_eq!(setup.add("émile").unwrap_err().kind, ErrorKind::Invalid);
    }

    #[test]
    fn keeps_an_existing_time_folder_and_its_files() {
        let mut setup = Setup::new();
        let time = setup.work().join("Acme").join("Time");
        fs::create_dir_all(&time).unwrap();
        fs::write(time.join("2026-09-01_2026-09-30.csv"), "old").unwrap();

        setup.add("Acme").unwrap();

        assert_eq!(fs::read_to_string(time.join("2026-09-01_2026-09-30.csv")).unwrap(), "old");
        assert_eq!(list_clients(&setup.connection).unwrap().len(), 1);
    }

    #[test]
    fn adds_no_client_when_the_time_folder_cannot_be_created() {
        let mut setup = Setup::new();
        // The Work folder is a file, so nothing can be created inside it.
        fs::write(setup.work(), "not a folder").unwrap();

        let error = setup.add("Acme").unwrap_err();

        assert_eq!(error.kind, ErrorKind::Storage);
        assert!(error.message.contains("Time"), "{}", error.message);
        assert!(list_clients(&setup.connection).unwrap().is_empty());
    }

    #[test]
    fn lists_clients_alphabetically_ignoring_case_with_their_timeblock_counts() {
        let mut setup = Setup::new();
        let zed = setup.add("zed").unwrap();
        let acme = setup.add("Acme").unwrap();
        let beta = setup.add("beta").unwrap();
        let activity = add_activity(&mut setup.connection, "Design").unwrap();
        setup.timeblock(zed.id, activity.id);
        setup.timeblock(zed.id, activity.id);
        setup.timeblock(beta.id, activity.id);

        let clients = list_clients(&setup.connection).unwrap();

        assert_eq!(names(&clients), ["Acme", "beta", "zed"]);
        assert_eq!(clients.iter().map(|c| c.timeblocks).collect::<Vec<_>>(), [0, 1, 2]);
        assert_eq!(clients[0].id, acme.id);
    }

    #[test]
    fn deletes_a_client_with_its_timeblocks_and_its_time_folder_only() {
        let mut setup = Setup::new();
        let acme = setup.add("Acme").unwrap();
        let other = setup.add("Other").unwrap();
        let activity = add_activity(&mut setup.connection, "Design").unwrap();
        setup.timeblock(acme.id, activity.id);
        setup.timeblock(other.id, activity.id);
        let folder = setup.work().join("Acme");
        fs::write(folder.join("Time").join("report.csv"), "csv").unwrap();
        fs::write(folder.join("contract.pdf"), "keep me").unwrap();
        let work = setup.work();

        delete_client(&mut setup.connection, &work, acme.id).unwrap();

        assert!(!folder.join("Time").exists());
        assert_eq!(fs::read_to_string(folder.join("contract.pdf")).unwrap(), "keep me");
        assert!(setup.work().join("Other").join("Time").is_dir());
        assert_eq!(names(&list_clients(&setup.connection).unwrap()), ["Other"]);
        assert_eq!(setup.timeblock_count(), 1);
        assert_eq!(list_activities(&setup.connection).unwrap().len(), 1);
    }

    #[test]
    fn deleting_a_client_whose_time_folder_is_missing_still_succeeds() {
        let mut setup = Setup::new();
        let acme = setup.add("Acme").unwrap();
        fs::remove_dir_all(setup.work().join("Acme").join("Time")).unwrap();
        let work = setup.work();

        delete_client(&mut setup.connection, &work, acme.id).unwrap();

        assert!(list_clients(&setup.connection).unwrap().is_empty());
    }

    #[test]
    fn deleting_a_client_whose_whole_folder_is_missing_still_succeeds() {
        let mut setup = Setup::new();
        let acme = setup.add("Acme").unwrap();
        fs::remove_dir_all(setup.work()).unwrap();
        let work = setup.work();

        delete_client(&mut setup.connection, &work, acme.id).unwrap();

        assert!(list_clients(&setup.connection).unwrap().is_empty());
    }

    #[test]
    fn a_time_symlink_is_removed_as_a_link_and_its_target_is_left_alone() {
        let mut setup = Setup::new();
        let acme = setup.add("Acme").unwrap();
        let time = setup.work().join("Acme").join("Time");
        fs::remove_dir_all(&time).unwrap();
        let elsewhere = setup.root.path().join("elsewhere");
        fs::create_dir_all(&elsewhere).unwrap();
        fs::write(elsewhere.join("precious.txt"), "keep").unwrap();
        std::os::unix::fs::symlink(&elsewhere, &time).unwrap();
        let work = setup.work();

        delete_client(&mut setup.connection, &work, acme.id).unwrap();

        assert!(fs::symlink_metadata(&time).is_err());
        assert_eq!(fs::read_to_string(elsewhere.join("precious.txt")).unwrap(), "keep");
    }

    #[test]
    fn a_time_file_is_not_a_folder_and_is_left_alone() {
        let mut setup = Setup::new();
        let acme = setup.add("Acme").unwrap();
        let time = setup.work().join("Acme").join("Time");
        fs::remove_dir_all(&time).unwrap();
        fs::write(&time, "just a file").unwrap();
        let work = setup.work();

        delete_client(&mut setup.connection, &work, acme.id).unwrap();

        assert_eq!(fs::read_to_string(&time).unwrap(), "just a file");
        assert!(list_clients(&setup.connection).unwrap().is_empty());
    }

    #[test]
    fn a_failed_folder_delete_rolls_everything_back() {
        let mut setup = Setup::new();
        let acme = setup.add("Acme").unwrap();
        let activity = add_activity(&mut setup.connection, "Design").unwrap();
        setup.timeblock(acme.id, activity.id);
        let folder = setup.work().join("Acme");
        // A read-only parent means Time can't be removed from it.
        fs::set_permissions(&folder, fs::Permissions::from_mode(0o555)).unwrap();
        let work = setup.work();

        let error = delete_client(&mut setup.connection, &work, acme.id).unwrap_err();
        fs::set_permissions(&folder, fs::Permissions::from_mode(0o755)).unwrap();

        assert_eq!(error.kind, ErrorKind::Storage);
        assert_eq!(names(&list_clients(&setup.connection).unwrap()), ["Acme"]);
        assert_eq!(setup.timeblock_count(), 1);
        assert!(folder.join("Time").is_dir());
    }

    #[test]
    fn never_deletes_outside_the_work_folder_even_for_a_tampered_name() {
        let mut setup = Setup::new();
        let outside = setup.root.path().join("Time");
        fs::create_dir_all(&outside).unwrap();
        fs::write(outside.join("sentinel.txt"), "keep").unwrap();
        fs::create_dir_all(setup.work()).unwrap();
        setup.connection.execute("INSERT INTO clients (id, name, name_key) VALUES (99, '..', '..')", []).unwrap();
        let work = setup.work();

        let error = delete_client(&mut setup.connection, &work, 99).unwrap_err();

        assert_eq!(error.kind, ErrorKind::Invalid);
        assert!(outside.join("sentinel.txt").exists());
        assert_eq!(list_clients(&setup.connection).unwrap().len(), 1);
    }

    #[test]
    fn deleting_an_unknown_client_is_an_error() {
        let mut setup = Setup::new();
        let work = setup.work();

        let error = delete_client(&mut setup.connection, &work, 42).unwrap_err();

        assert_eq!(error.kind, ErrorKind::Invalid);
    }

    #[test]
    fn adds_an_activity_and_lists_activities_alphabetically_with_counts() {
        let mut setup = Setup::new();
        let design = add_activity(&mut setup.connection, "  design ").unwrap();
        add_activity(&mut setup.connection, "Admin").unwrap();
        let client = setup.add("Acme").unwrap();
        setup.timeblock(client.id, design.id);

        let activities = list_activities(&setup.connection).unwrap();

        assert_eq!(activities.iter().map(|a| a.name.as_str()).collect::<Vec<_>>(), ["Admin", "design"]);
        assert_eq!(activities.iter().map(|a| a.timeblocks).collect::<Vec<_>>(), [0, 1]);
    }

    #[test]
    fn refuses_empty_and_duplicate_activity_names() {
        let mut setup = Setup::new();
        add_activity(&mut setup.connection, "Design").unwrap();

        for name in ["", "  ", "design", "DESIGN "] {
            let error = add_activity(&mut setup.connection, name).unwrap_err();
            assert_eq!(error.kind, ErrorKind::Invalid, "{name:?}");
        }
        assert_eq!(list_activities(&setup.connection).unwrap().len(), 1);
    }

    #[test]
    fn an_activity_name_may_hold_a_slash_because_it_is_not_a_folder() {
        let mut setup = Setup::new();

        add_activity(&mut setup.connection, "Design/Review").unwrap();
        add_activity(&mut setup.connection, "..").unwrap();
    }

    #[test]
    fn deleting_an_activity_deletes_its_timeblocks_and_nothing_else() {
        let mut setup = Setup::new();
        let client = setup.add("Acme").unwrap();
        let design = add_activity(&mut setup.connection, "Design").unwrap();
        let admin = add_activity(&mut setup.connection, "Admin").unwrap();
        setup.timeblock(client.id, design.id);
        setup.timeblock(client.id, admin.id);

        delete_activity(&mut setup.connection, design.id).unwrap();

        assert_eq!(list_activities(&setup.connection).unwrap().iter().map(|a| a.name.as_str()).collect::<Vec<_>>(), ["Admin"]);
        assert_eq!(setup.timeblock_count(), 1);
        assert_eq!(list_clients(&setup.connection).unwrap().len(), 1);
        assert!(setup.work().join("Acme").join("Time").is_dir());
    }

    #[test]
    fn deleting_an_unknown_activity_is_an_error() {
        let mut setup = Setup::new();

        assert_eq!(delete_activity(&mut setup.connection, 42).unwrap_err().kind, ErrorKind::Invalid);
    }
}
