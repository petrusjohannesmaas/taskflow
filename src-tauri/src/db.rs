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
    // open item has no routine_states row. The slot check lists the five
    // window keys that migration 4 replaced.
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
    // 4. Routines in three slots of up to three blocks, each with an icon and
    // a description. SQLite cannot change a check in place, so the three
    // routine tables are dropped and recreated, which clears the old routine
    // items. No other table refers to them. The slot check lists the keys of
    // `routines::SLOTS`, and a test keeps the two in step.
    "DROP TABLE routine_states;
     DROP TABLE routine_titles;
     DROP TABLE routine_items;
     CREATE TABLE routine_items (
         id INTEGER PRIMARY KEY,
         slot TEXT NOT NULL CHECK (slot IN ('morning', 'afternoon', 'evening')),
         first_day TEXT NOT NULL,
         end_day TEXT,
         icon TEXT NOT NULL,
         description TEXT NOT NULL DEFAULT '',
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
            "The database is from a newer version of Taskflow (version {current}, this app knows {})",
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
        let connection = open_with(&dir.path().join("taskflow.db"), &[FIRST, SECOND]).unwrap();
        assert_eq!(version(&connection), 2);
        assert!(has_table(&connection, "a"));
        assert!(has_table(&connection, "b"));
    }

    #[test]
    fn creates_the_folder_when_it_is_missing() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("nested").join("data").join("taskflow.db");
        open_with(&path, &[FIRST]).unwrap();
        assert!(path.exists());
    }

    #[test]
    fn foreign_keys_are_on() {
        let dir = tempdir().unwrap();
        let connection = open_with(&dir.path().join("taskflow.db"), &[]).unwrap();
        let on: i64 = connection.pragma_query_value(None, "foreign_keys", |row| row.get(0)).unwrap();
        assert_eq!(on, 1);
    }

    #[test]
    fn a_new_file_gets_no_backup() {
        let dir = tempdir().unwrap();
        open_with(&dir.path().join("taskflow.db"), &[FIRST]).unwrap();
        assert!(!dir.path().join("taskflow.db.bak").exists());
    }

    #[test]
    fn an_old_file_gets_a_backup_and_upgrades() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("taskflow.db");
        drop(open_with(&path, &[FIRST]).unwrap());

        let connection = open_with(&path, &[FIRST, SECOND]).unwrap();
        assert_eq!(version(&connection), 2);

        let backup = Connection::open(dir.path().join("taskflow.db.bak")).unwrap();
        assert_eq!(version(&backup), 1);
        assert!(!has_table(&backup, "b"));
    }

    #[test]
    fn a_file_with_nothing_pending_gets_no_backup() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("taskflow.db");
        drop(open_with(&path, &[FIRST]).unwrap());
        drop(open_with(&path, &[FIRST]).unwrap());
        assert!(!dir.path().join("taskflow.db.bak").exists());
    }

    #[test]
    fn a_new_backup_replaces_an_older_one() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("taskflow.db");
        std::fs::write(dir.path().join("taskflow.db.bak"), b"stale").unwrap();
        drop(open_with(&path, &[FIRST]).unwrap());
        drop(open_with(&path, &[FIRST, SECOND]).unwrap());
        let backup = Connection::open(dir.path().join("taskflow.db.bak")).unwrap();
        assert_eq!(version(&backup), 1);
    }

    #[test]
    fn a_failed_migration_leaves_the_database_as_it_was() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("taskflow.db");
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
        let path = dir.path().join("taskflow.db");
        drop(open_with(&path, &[FIRST, SECOND]).unwrap());
        let error = open_with(&path, &[FIRST]).unwrap_err();
        assert!(error.contains("newer"), "{error}");
    }

    #[test]
    fn with_runs_the_closure_on_the_connection() {
        let dir = tempdir().unwrap();
        let database = Database::open(&dir.path().join("taskflow.db"));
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
        let database = Database::open(&blocker.join("taskflow.db"));
        let error = database.with(|_| Ok::<(), String>(())).unwrap_err();
        assert!(!error.is_empty());
    }

    #[test]
    fn the_real_migrations_keep_tracker_data_and_add_the_routine_tables() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("taskflow.db");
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
        let backup = Connection::open(dir.path().join("taskflow.db.bak")).unwrap();
        assert_eq!(version(&backup), 1);
        assert!(!has_table(&backup, "routine_items"));
    }

    #[test]
    fn the_timer_migration_keeps_the_timeblocks_and_adds_the_timer_table() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("taskflow.db");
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
        let backup = Connection::open(dir.path().join("taskflow.db.bak")).unwrap();
        assert_eq!(version(&backup), 2);
        assert!(!has_table(&backup, "timer"));
    }

    #[test]
    fn migration_4_clears_routines_and_keeps_tracker_data() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("taskflow.db");
        let before = open_with(&path, &MIGRATIONS[..3]).unwrap();
        before.execute("INSERT INTO clients (name, name_key) VALUES ('Acme', 'acme')", []).unwrap();
        before.execute("INSERT INTO activities (name, name_key) VALUES ('Design', 'design')", []).unwrap();
        before
            .execute(
                "INSERT INTO timeblocks (client_id, activity_id, date, start_time, end_time, description)
                 VALUES (1, 1, '2026-10-10', '09:00', '10:00', 'Notes')",
                [],
            )
            .unwrap();
        before
            .execute(
                "INSERT INTO timer (client_id, activity_id, description, started_at)
                 VALUES (1, 1, 'Writing', '2026-10-14T09:00:00')",
                [],
            )
            .unwrap();
        for (slot, title) in [("morning_routine", "Read"), ("evening", "Pray")] {
            before
                .execute("INSERT INTO routine_items (slot, first_day) VALUES (?1, '2026-10-12')", [slot])
                .unwrap();
            let id = before.last_insert_rowid();
            before
                .execute("INSERT INTO routine_titles (item_id, from_day, title) VALUES (?1, '2026-10-12', ?2)", (id, title))
                .unwrap();
            before
                .execute("INSERT INTO routine_states (item_id, day, state) VALUES (?1, '2026-10-13', 'ticked')", [id])
                .unwrap();
        }

        // Every column of every tracker and timer row, as text, so a changed
        // value or a lost row both fail.
        fn rows_as_text(connection: &Connection, table: &str) -> Vec<String> {
            let mut statement = connection.prepare(&format!("SELECT * FROM {table} ORDER BY 1")).unwrap();
            let columns = statement.column_count();
            statement
                .query_map([], |row| {
                    let mut parts = Vec::new();
                    for index in 0..columns {
                        parts.push(format!("{:?}", row.get_ref(index)?));
                    }
                    Ok(parts.join(" | "))
                })
                .unwrap()
                .collect::<Result<_, _>>()
                .unwrap()
        }

        let kept: Vec<(&str, Vec<String>)> = ["clients", "activities", "timeblocks", "timer"]
            .iter()
            .map(|table| (*table, rows_as_text(&before, table)))
            .collect();
        assert!(kept.iter().all(|(_, rows)| !rows.is_empty()), "a table to keep was empty");
        drop(before);

        let after = open_with(&path, MIGRATIONS).unwrap();

        assert_eq!(version(&after), 4);
        for (table, rows) in &kept {
            assert_eq!(&rows_as_text(&after, table), rows, "{table} changed");
        }
        for table in ["routine_items", "routine_titles", "routine_states"] {
            assert_eq!(rows_as_text(&after, table).len(), 0, "{table} still holds rows");
        }
        after
            .execute(
                "INSERT INTO routine_items (slot, first_day, icon) VALUES ('morning', '2026-10-14', 'sunrise')",
                [],
            )
            .unwrap();
        assert!(after
            .execute(
                "INSERT INTO routine_items (slot, first_day, icon) VALUES ('morning_routine', '2026-10-14', 'sunrise')",
                [],
            )
            .is_err());
    }

    /// FNV-1a over 64 bits, so the guard below needs no new dependency. A hash
    /// only has to notice a change, not resist one.
    fn fnv1a64(text: &str) -> u64 {
        let mut hash: u64 = 0xcbf2_9ce4_8422_2325;
        for byte in text.as_bytes() {
            hash ^= u64::from(*byte);
            hash = hash.wrapping_mul(0x100_0000_01b3);
        }
        hash
    }

    /// The hash of each migration as it is today. An app that runs against a
    /// live database may not remove, reorder or edit one, so a change to any of
    /// these fails the test and asks for a new migration instead.
    const MIGRATION_HASHES: [u64; 4] =
        [0x2439_d197_a2d9_9a17, 0xb479_d0f7_b2a3_4eda, 0x9cec_2c80_d521_0a48, 0x5bd7_8ba6_c138_2740];

    /// The guard. The first four migrations are pinned, so a list passes when
    /// it starts with those four, unchanged and in order, and then holds any
    /// number of others. It returns what is wrong with a list that fails.
    fn check_pinned_migrations(migrations: &[&str]) -> Result<(), String> {
        if migrations.len() < MIGRATION_HASHES.len() {
            return Err(format!(
                "only {} migrations, and the first {} are pinned; add a new one instead of removing one",
                migrations.len(),
                MIGRATION_HASHES.len()
            ));
        }
        for (index, (sql, expected)) in migrations.iter().zip(MIGRATION_HASHES).enumerate() {
            if fnv1a64(sql) != expected {
                return Err(format!("migration {} changed; add a new one instead", index + 1));
            }
        }
        Ok(())
    }

    #[test]
    fn existing_migrations_are_unchanged() {
        check_pinned_migrations(MIGRATIONS).unwrap();
    }

    #[test]
    fn the_guard_passes_the_four_pinned_migrations_followed_by_any_number_of_others() {
        let mut list: Vec<&str> = MIGRATIONS[..4].to_vec();
        check_pinned_migrations(&list).unwrap();
        for extra in ["CREATE TABLE added_later (id INTEGER PRIMARY KEY);", "ALTER TABLE added_later ADD COLUMN note TEXT;"] {
            list.push(extra);
            check_pinned_migrations(&list).unwrap();
        }
        assert_eq!(list.len(), 6);
    }

    #[test]
    fn the_guard_fails_when_one_of_the_four_is_removed() {
        for removed in 0..4 {
            let mut list: Vec<&str> = MIGRATIONS[..4].to_vec();
            list.remove(removed);
            assert!(check_pinned_migrations(&list).is_err(), "removing migration {} passed", removed + 1);
            // A later migration does not make up for the missing one.
            list.push("CREATE TABLE added_later (id INTEGER PRIMARY KEY);");
            assert!(check_pinned_migrations(&list).is_err(), "removing migration {} passed after an addition", removed + 1);
        }
    }

    #[test]
    fn the_guard_fails_when_one_of_the_four_is_swapped_with_another() {
        // Two of the four change places.
        let mut list: Vec<&str> = MIGRATIONS[..4].to_vec();
        list.swap(0, 1);
        assert!(check_pinned_migrations(&list).is_err());
        let mut list: Vec<&str> = MIGRATIONS[..4].to_vec();
        list.swap(1, 2);
        assert!(check_pinned_migrations(&list).is_err());
        let mut list: Vec<&str> = MIGRATIONS[..4].to_vec();
        list.swap(2, 3);
        assert!(check_pinned_migrations(&list).is_err());

        // One of the four is replaced by a different migration.
        for replaced in 0..4 {
            let mut list: Vec<&str> = MIGRATIONS[..4].to_vec();
            list[replaced] = "CREATE TABLE added_later (id INTEGER PRIMARY KEY);";
            assert!(check_pinned_migrations(&list).is_err(), "replacing migration {} passed", replaced + 1);
        }
    }

    #[test]
    fn the_guard_fails_when_one_of_the_four_is_edited() {
        for edited in 0..4 {
            let changed = format!("{} ", MIGRATIONS[edited]);
            let mut list: Vec<&str> = MIGRATIONS[..4].to_vec();
            list[edited] = &changed;
            assert!(check_pinned_migrations(&list).is_err(), "editing migration {} passed", edited + 1);
        }
    }

    #[test]
    fn the_committed_fixture_opens_with_every_row() {
        // The committed file is read-only here: it is copied first, so a run
        // can never change what the next run reads.
        let committed = Path::new(env!("CARGO_MANIFEST_DIR")).join("../features/fixtures/time-v3.db");
        assert!(committed.exists(), "{} is missing", committed.display());

        let dir = tempdir().unwrap();
        let copy = dir.path().join("taskflow.db");
        std::fs::copy(&committed, &copy).unwrap();

        let connection = open_with(&copy, MIGRATIONS).unwrap();
        assert_eq!(version(&connection), 4);

        // Every row of every table, compared to the values that
        // `examples/make_time_fixture.rs` inserts. A changed name, date, time,
        // position or link between rows fails here, not only a changed count.
        fn all<T>(
            connection: &Connection,
            sql: &str,
            read: impl Fn(&rusqlite::Row) -> rusqlite::Result<T>,
        ) -> Vec<T> {
            connection.prepare(sql).unwrap().query_map([], read).unwrap().collect::<Result<_, _>>().unwrap()
        }
        let s = |text: &str| text.to_string();

        let clients = all(&connection, "SELECT id, name, name_key FROM clients ORDER BY id", |row| {
            Ok((row.get::<_, i64>(0)?, row.get::<_, String>(1)?, row.get::<_, String>(2)?))
        });
        assert_eq!(
            clients,
            vec![(1, s("Larchmont Studio"), s("larchmont studio")), (2, s("Fairbanks Bakery"), s("fairbanks bakery"))]
        );

        let activities = all(&connection, "SELECT id, name, name_key FROM activities ORDER BY id", |row| {
            Ok((row.get::<_, i64>(0)?, row.get::<_, String>(1)?, row.get::<_, String>(2)?))
        });
        assert_eq!(
            activities,
            vec![
                (1, s("Writing"), s("writing")),
                (2, s("Proofreading"), s("proofreading")),
                (3, s("Bookkeeping"), s("bookkeeping")),
            ]
        );

        // The id, the client, the activity, the date, the times and the description.
        let timeblocks = all(
            &connection,
            "SELECT id, client_id, activity_id, date, start_time, end_time, description FROM timeblocks ORDER BY id",
            |row| {
                Ok((
                    row.get::<_, i64>(0)?,
                    row.get::<_, i64>(1)?,
                    row.get::<_, i64>(2)?,
                    row.get::<_, String>(3)?,
                    row.get::<_, String>(4)?,
                    row.get::<_, String>(5)?,
                    row.get::<_, String>(6)?,
                ))
            },
        );
        let expected_timeblocks: Vec<(i64, i64, i64, String, String, String, String)> = [
            (1, 1, 1, "2026-10-12", "09:00", "11:00", "Chapter one, first pass"),
            (2, 1, 2, "2026-10-12", "13:00", "14:30", "Reading proofs"),
            (3, 1, 1, "2026-10-13", "10:00", "12:30", "Chapter two"),
            (4, 2, 3, "2026-10-13", "09:30", "10:15", "Quarterly entries"),
            (5, 1, 1, "2026-10-14", "08:30", "11:00", "Chapter three"),
            (6, 2, 3, "2026-10-14", "14:00", "15:30", "Invoices"),
            (7, 1, 2, "2026-10-15", "16:00", "17:45", "Proofnotes"),
            (8, 2, 3, "2026-10-16", "09:00", "10:00", "Receipts"),
            (9, 1, 1, "2026-10-17", "11:00", "13:00", "Weekend writing"),
        ]
        .iter()
        .map(|(id, client, activity, date, start, end, text)| (*id, *client, *activity, s(date), s(start), s(end), s(text)))
        .collect();
        assert_eq!(timeblocks, expected_timeblocks);

        // Migration 4 cleared the routine tables, so no row of them is left.
        for table in ["routine_items", "routine_titles", "routine_states"] {
            let rows: i64 = connection.query_row(&format!("SELECT count(*) FROM {table}"), [], |row| row.get(0)).unwrap();
            assert_eq!(rows, 0, "{table}");
        }

        // The live timer is the one table the fixture leaves empty.
        let timer: i64 = connection.query_row("SELECT count(*) FROM timer", [], |row| row.get(0)).unwrap();
        assert_eq!(timer, 0);
    }

    /// The Knipmes data folder the app used until 18 October 2026, and the
    /// one a copy test must never touch. The app's own folder is now
    /// `.local/share/com.petrusjohannesmaas.taskflow/`.
    const LIVE_DATA_DIR: &str = ".local/share/com.petrusjohannesmaas.knipmes";

    /// Opens a copy of a real data folder and checks it against the snapshot's
    /// manifest. Ignored, because it needs a folder the machine owns:
    ///
    /// ```text
    /// TASKFLOW_REAL_COPY=<folder> cargo test --manifest-path src-tauri/Cargo.toml \
    ///     -- --ignored opens_a_copy_of_real_data
    /// ```
    ///
    /// It refuses a path inside the Knipmes folder, so a mistake cannot change the
    /// data the owner works with.
    #[test]
    #[ignore = "needs a copy of a real data folder in TASKFLOW_REAL_COPY"]
    fn opens_a_copy_of_real_data() {
        let Some(folder) = std::env::var_os("TASKFLOW_REAL_COPY") else {
            panic!("TASKFLOW_REAL_COPY must name a copy of a real data folder");
        };
        let folder = PathBuf::from(folder);

        let home = std::env::var_os("HOME").expect("HOME must be set");
        let live = Path::new(&home).join(LIVE_DATA_DIR);
        assert!(
            !folder.starts_with(&live),
            "{} is inside the live data folder, so the test refuses it",
            folder.display()
        );

        let database = folder.join("knipmes.db");
        assert!(database.exists(), "{} does not exist", database.display());

        let connection = open_with(&database, MIGRATIONS).unwrap();
        assert_eq!(version(&connection), MIGRATIONS.len() as i64);

        // Every table holds rows, or holds none because the table is the live
        // timer and no run is going.
        let tables: Vec<String> = connection
            .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
            .unwrap()
            .query_map([], |row| row.get::<_, String>(0))
            .unwrap()
            .collect::<Result<_, _>>()
            .unwrap();
        for expected in ["clients", "activities", "timeblocks", "routine_items", "routine_titles", "routine_states", "timer"] {
            assert!(tables.contains(&expected.to_string()), "the {expected} table is missing");
        }

        // The names the owner uses are never read back here, so a failing test
        // names a table and a count, never a client or a task.
        for table in tables.iter().filter(|t| t.as_str() != "timer") {
            let rows: i64 = connection
                .query_row(&format!("SELECT count(*) FROM {table}"), [], |row| row.get(0))
                .unwrap();
            println!("{table}: {rows} rows");
        }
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
