use rusqlite::Connection;
use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

/// The migrations every module adds to, in order. `PRAGMA user_version` holds
/// how many have been applied.
pub const MIGRATIONS: &[&str] = &[
    // 1. Tracker. Deleting a client or an activity deletes its timeblocks. A
    // name_key is the trimmed name in lower case, so "Acme" and "acme" clash.
    "CREATE TABLE clients (
         id INTEGER PRIMARY KEY,
         name TEXT NOT NULL,
         name_key TEXT NOT NULL UNIQUE
     );
     CREATE TABLE activities (
         id INTEGER PRIMARY KEY,
         name TEXT NOT NULL,
         name_key TEXT NOT NULL UNIQUE
     );
     CREATE TABLE timeblocks (
         id INTEGER PRIMARY KEY,
         client_id INTEGER NOT NULL REFERENCES clients (id) ON DELETE CASCADE,
         activity_id INTEGER NOT NULL REFERENCES activities (id) ON DELETE CASCADE,
         date TEXT NOT NULL,
         start_time TEXT NOT NULL,
         end_time TEXT NOT NULL,
         description TEXT NOT NULL DEFAULT '',
         CHECK (end_time > start_time)
     );
     CREATE INDEX timeblocks_client_date ON timeblocks (client_id, date);
     CREATE INDEX timeblocks_activity ON timeblocks (activity_id);",
    // 2. Routines. An item shows from first_day up to, but not including,
    // end_day. A title applies from its day until the next title's day. An
    // open item has no routine_states row. The slot check lists the keys of
    // `routines::WINDOWS`, and a test keeps the two in step.
    "CREATE TABLE routine_items (
         id INTEGER PRIMARY KEY,
         slot TEXT NOT NULL CHECK (slot IN (
             'morning_routine', 'morning_session', 'lunch_routine', 'afternoon_session', 'evening'
         )),
         first_day TEXT NOT NULL,
         end_day TEXT,
         CHECK (end_day IS NULL OR end_day > first_day)
     );
     CREATE TABLE routine_titles (
         item_id INTEGER NOT NULL REFERENCES routine_items (id) ON DELETE CASCADE,
         from_day TEXT NOT NULL,
         title TEXT NOT NULL,
         PRIMARY KEY (item_id, from_day)
     );
     CREATE TABLE routine_states (
         item_id INTEGER NOT NULL REFERENCES routine_items (id) ON DELETE CASCADE,
         day TEXT NOT NULL,
         state TEXT NOT NULL CHECK (state IN ('ticked', 'crossed')),
         PRIMARY KEY (item_id, day)
     );",
    // 3. The live timer. At most one row, so the timer is the row and no id is
    // needed. The times are local `YYYY-MM-DDTHH:MM:SS` with no time zone, like
    // the timeblocks. `paused_at` is set while the timer is paused, and
    // `paused_seconds` adds up the finished pauses. The two ids are foreign keys
    // with no cascade, so the delete commands refuse a row the timer is using
    // before SQLite would.
    "CREATE TABLE timer (
         id INTEGER PRIMARY KEY CHECK (id = 1),
         client_id INTEGER NOT NULL REFERENCES clients (id),
         activity_id INTEGER NOT NULL REFERENCES activities (id),
         description TEXT NOT NULL,
         started_at TEXT NOT NULL,
         paused_at TEXT,
         paused_seconds INTEGER NOT NULL DEFAULT 0
     );",
];

/// The shared database, or the reason it could not be opened.
pub struct Database(Result<Mutex<Connection>, String>);

impl Database {
    pub fn open(path: &Path) -> Self {
        Self(open_with(path, MIGRATIONS).map(Mutex::new))
    }

    /// Runs `f` with the connection, or returns the error from opening it.
    pub fn with<T, E: From<String>>(&self, f: impl FnOnce(&mut Connection) -> Result<T, E>) -> Result<T, E> {
        let connection = self.0.as_ref().map_err(|e| E::from(e.clone()))?;
        let mut connection =
            connection.lock().map_err(|_| E::from("The database lock is poisoned".to_string()))?;
        f(&mut connection)
    }
}

/// An in-memory database with the real migrations, for tests.
#[cfg(test)]
pub fn open_memory() -> Connection {
    let mut connection = Connection::open_in_memory().unwrap();
    connection.pragma_update(None, "foreign_keys", true).unwrap();
    migrate(&mut connection, MIGRATIONS).unwrap();
    connection
}

/// Opens or creates the database at `path` and applies `migrations`.
pub fn open_with(path: &Path, migrations: &[&str]) -> Result<Connection, String> {
    let existed = path.exists();
    if let Some(folder) = path.parent() {
        std::fs::create_dir_all(folder)
            .map_err(|e| format!("Could not create the data folder {}: {e}", folder.display()))?;
    }
    let mut connection =
        Connection::open(path).map_err(|e| format!("Could not open the database {}: {e}", path.display()))?;
    connection.pragma_update(None, "foreign_keys", true).map_err(|e| e.to_string())?;

    if existed && stored_version(&connection)? < migrations.len() {
        let backup = backup_path(path);
        std::fs::copy(path, &backup)
            .map_err(|e| format!("Could not back up the database to {}: {e}", backup.display()))?;
    }
    migrate(&mut connection, migrations)?;
    Ok(connection)
}

fn backup_path(path: &Path) -> PathBuf {
    let mut name = OsString::from(path.as_os_str());
    name.push(".bak");
    PathBuf::from(name)
}

fn stored_version(connection: &Connection) -> Result<usize, String> {
    let version: i64 =
        connection.pragma_query_value(None, "user_version", |row| row.get(0)).map_err(|e| e.to_string())?;
    usize::try_from(version).map_err(|_| format!("The database has an invalid version, {version}"))
}

/// Applies the migrations after the stored version, in one transaction.
pub fn migrate(connection: &mut Connection, migrations: &[&str]) -> Result<(), String> {
    let current = stored_version(connection)?;
    if current > migrations.len() {
        return Err(format!(
            "The database is from a newer version of Knipmes (version {current}, this app knows {})",
            migrations.len()
        ));
    }
    if current == migrations.len() {
        return Ok(());
    }

    // Dropping the transaction without a commit rolls everything back,
    // including the version, which SQLite stores inside the transaction.
    let transaction = connection.transaction().map_err(|e| e.to_string())?;
    for (index, sql) in migrations.iter().enumerate().skip(current) {
        transaction.execute_batch(sql).map_err(|e| format!("Database migration {} failed: {e}", index + 1))?;
    }
    transaction.pragma_update(None, "user_version", migrations.len() as i64).map_err(|e| e.to_string())?;
    transaction.commit().map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    const FIRST: &str = "CREATE TABLE a (id INTEGER PRIMARY KEY);";
    const SECOND: &str = "CREATE TABLE b (id INTEGER PRIMARY KEY);";

    fn version(connection: &Connection) -> i64 {
        connection.pragma_query_value(None, "user_version", |row| row.get(0)).unwrap()
    }

    fn has_table(connection: &Connection, name: &str) -> bool {
        connection
            .query_row("SELECT count(*) FROM sqlite_master WHERE type = 'table' AND name = ?1", [name], |row| {
                row.get::<_, i64>(0)
            })
            .unwrap()
            == 1
    }

    #[test]
    fn a_new_database_reaches_the_latest_version() {
        let dir = tempdir().unwrap();
        let connection = open_with(&dir.path().join("knipmes.db"), &[FIRST, SECOND]).unwrap();
        assert_eq!(version(&connection), 2);
        assert!(has_table(&connection, "a"));
        assert!(has_table(&connection, "b"));
    }

    #[test]
    fn creates_the_folder_when_it_is_missing() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("nested").join("data").join("knipmes.db");
        open_with(&path, &[FIRST]).unwrap();
        assert!(path.exists());
    }

    #[test]
    fn foreign_keys_are_on() {
        let dir = tempdir().unwrap();
        let connection = open_with(&dir.path().join("knipmes.db"), &[]).unwrap();
        let on: i64 = connection.pragma_query_value(None, "foreign_keys", |row| row.get(0)).unwrap();
        assert_eq!(on, 1);
    }

    #[test]
    fn a_new_file_gets_no_backup() {
        let dir = tempdir().unwrap();
        open_with(&dir.path().join("knipmes.db"), &[FIRST]).unwrap();
        assert!(!dir.path().join("knipmes.db.bak").exists());
    }

    #[test]
    fn an_old_file_gets_a_backup_and_upgrades() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("knipmes.db");
        drop(open_with(&path, &[FIRST]).unwrap());

        let connection = open_with(&path, &[FIRST, SECOND]).unwrap();
        assert_eq!(version(&connection), 2);

        let backup = Connection::open(dir.path().join("knipmes.db.bak")).unwrap();
        assert_eq!(version(&backup), 1);
        assert!(!has_table(&backup, "b"));
    }

    #[test]
    fn a_file_with_nothing_pending_gets_no_backup() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("knipmes.db");
        drop(open_with(&path, &[FIRST]).unwrap());
        drop(open_with(&path, &[FIRST]).unwrap());
        assert!(!dir.path().join("knipmes.db.bak").exists());
    }

    #[test]
    fn a_new_backup_replaces_an_older_one() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("knipmes.db");
        std::fs::write(dir.path().join("knipmes.db.bak"), b"stale").unwrap();
        drop(open_with(&path, &[FIRST]).unwrap());
        drop(open_with(&path, &[FIRST, SECOND]).unwrap());
        let backup = Connection::open(dir.path().join("knipmes.db.bak")).unwrap();
        assert_eq!(version(&backup), 1);
    }

    #[test]
    fn a_failed_migration_leaves_the_database_as_it_was() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("knipmes.db");
        drop(open_with(&path, &[FIRST]).unwrap());

        let error = open_with(&path, &[FIRST, SECOND, "THIS IS NOT SQL;"]).unwrap_err();
        assert!(error.contains("migration 3"), "{error}");

        let connection = Connection::open(&path).unwrap();
        assert_eq!(version(&connection), 1);
        assert!(has_table(&connection, "a"));
        assert!(!has_table(&connection, "b"));
    }

    #[test]
    fn refuses_a_database_from_a_newer_app() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("knipmes.db");
        drop(open_with(&path, &[FIRST, SECOND]).unwrap());
        let error = open_with(&path, &[FIRST]).unwrap_err();
        assert!(error.contains("newer"), "{error}");
    }

    #[test]
    fn with_runs_the_closure_on_the_connection() {
        let dir = tempdir().unwrap();
        let database = Database::open(&dir.path().join("knipmes.db"));
        let answer = database
            .with(|connection| {
                connection.query_row("SELECT 41 + 1", [], |row| row.get::<_, i64>(0)).map_err(|e| e.to_string())
            })
            .unwrap();
        assert_eq!(answer, 42);
    }

    #[test]
    fn with_returns_the_error_when_the_database_could_not_open() {
        let dir = tempdir().unwrap();
        // A file where the data folder should be makes the open fail.
        let blocker = dir.path().join("blocker");
        std::fs::write(&blocker, b"").unwrap();
        let database = Database::open(&blocker.join("knipmes.db"));
        let error = database.with(|_| Ok::<(), String>(())).unwrap_err();
        assert!(!error.is_empty());
    }

    #[test]
    fn the_real_migrations_keep_tracker_data_and_add_the_routine_tables() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("knipmes.db");
        let first_only = &MIGRATIONS[..1];
        let connection = open_with(&path, first_only).unwrap();
        connection.execute("INSERT INTO clients (name, name_key) VALUES ('Acme', 'acme')", []).unwrap();
        connection.execute("INSERT INTO activities (name, name_key) VALUES ('Design', 'design')", []).unwrap();
        connection
            .execute(
                "INSERT INTO timeblocks (client_id, activity_id, date, start_time, end_time, description)
                 VALUES (1, 1, '2026-10-10', '09:00', '10:00', '')",
                [],
            )
            .unwrap();
        drop(connection);

        let connection = open_with(&path, MIGRATIONS).unwrap();

        for table in ["clients", "activities", "timeblocks"] {
            let rows: i64 = connection.query_row(&format!("SELECT count(*) FROM {table}"), [], |row| row.get(0)).unwrap();
            assert_eq!(rows, 1, "{table}");
        }
        for table in ["routine_items", "routine_titles", "routine_states"] {
            assert!(has_table(&connection, table), "{table}");
        }
        let backup = Connection::open(dir.path().join("knipmes.db.bak")).unwrap();
        assert_eq!(version(&backup), 1);
        assert!(!has_table(&backup, "routine_items"));
    }

    #[test]
    fn the_timer_migration_keeps_the_timeblocks_and_adds_the_timer_table() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("knipmes.db");
        let before_timer = &MIGRATIONS[..2];
        let connection = open_with(&path, before_timer).unwrap();
        connection.execute("INSERT INTO clients (name, name_key) VALUES ('Acme', 'acme')", []).unwrap();
        connection.execute("INSERT INTO activities (name, name_key) VALUES ('Design', 'design')", []).unwrap();
        connection
            .execute(
                "INSERT INTO timeblocks (client_id, activity_id, date, start_time, end_time, description)
                 VALUES (1, 1, '2026-10-10', '09:00', '10:00', 'Notes')",
                [],
            )
            .unwrap();
        drop(connection);

        let connection = open_with(&path, MIGRATIONS).unwrap();

        assert!(has_table(&connection, "timer"));
        let description: String =
            connection.query_row("SELECT description FROM timeblocks WHERE id = 1", [], |row| row.get(0)).unwrap();
        assert_eq!(description, "Notes");
        let backup = Connection::open(dir.path().join("knipmes.db.bak")).unwrap();
        assert_eq!(version(&backup), 2);
        assert!(!has_table(&backup, "timer"));
    }

    #[test]
    fn the_timer_table_holds_at_most_one_row() {
        let connection = open_memory();
        connection.execute("INSERT INTO clients (name, name_key) VALUES ('Acme', 'acme')", []).unwrap();
        connection.execute("INSERT INTO activities (name, name_key) VALUES ('Design', 'design')", []).unwrap();
        connection
            .execute(
                "INSERT INTO timer (client_id, activity_id, description, started_at) VALUES (1, 1, 'First', '2026-10-14T09:00:00')",
                [],
            )
            .unwrap();

        let second = connection.execute(
            "INSERT INTO timer (client_id, activity_id, description, started_at) VALUES (1, 1, 'Second', '2026-10-14T10:00:00')",
            [],
        );

        assert!(second.is_err());
    }
}
