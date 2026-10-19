//! Rebuilds `features/fixtures/time-v3.db`, the made-up version-3 database the
//! migration guard and the end-to-end scenarios use. It applies the real
//! `MIGRATIONS` and inserts invented rows, so the file can always be rebuilt
//! from the code it stands in for.
//!
//! Real data never goes in the repository. Every name here is invented.

use taskflow_lib::db::{migrate, MIGRATIONS};

fn main() -> Result<(), String> {
    let path = std::env::args().nth(1).unwrap_or_else(|| "features/fixtures/time-v3.db".to_string());
    if let Some(folder) = std::path::Path::new(&path).parent() {
        std::fs::create_dir_all(folder).map_err(|e| format!("Could not create {}: {e}", folder.display()))?;
    }
    // A rebuild starts from nothing, so a removed row cannot linger.
    let _ = std::fs::remove_file(&path);

    let mut connection = rusqlite::Connection::open(&path).map_err(|e| e.to_string())?;
    migrate(&mut connection, MIGRATIONS)?;

    // Two clients and three activities. The week of 12 October 2026, which is a
    // Monday, so a scenario can fix "today" with e2e_set_today.
    for name in ["Larchmont Studio", "Fairbanks Bakery"] {
        connection
            .execute("INSERT INTO clients (name, name_key) VALUES (?1, lower(trim(?1)))", [name])
            .map_err(|e| e.to_string())?;
    }
    for name in ["Writing", "Proofreading", "Bookkeeping"] {
        connection
            .execute("INSERT INTO activities (name, name_key) VALUES (?1, lower(trim(?1)))", [name])
            .map_err(|e| e.to_string())?;
    }

    let timeblocks: &[(i64, i64, &str, &str, &str, &str)] = &[
        (1, 1, "2026-10-12", "09:00", "11:00", "Chapter one, first pass"),
        (1, 2, "2026-10-12", "13:00", "14:30", "Reading proofs"),
        (1, 1, "2026-10-13", "10:00", "12:30", "Chapter two"),
        (2, 3, "2026-10-13", "09:30", "10:15", "Quarterly entries"),
        (1, 1, "2026-10-14", "08:30", "11:00", "Chapter three"),
        (2, 3, "2026-10-14", "14:00", "15:30", "Invoices"),
        (1, 2, "2026-10-15", "16:00", "17:45", "Proofnotes"),
        (2, 3, "2026-10-16", "09:00", "10:00", "Receipts"),
        (1, 1, "2026-10-17", "11:00", "13:00", "Weekend writing"),
    ];
    for (client, activity, date, start, end, description) in timeblocks {
        connection
            .execute(
                "INSERT INTO timeblocks (client_id, activity_id, date, start_time, end_time, description)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                rusqlite::params![client, activity, date, start, end, description],
            )
            .map_err(|e| e.to_string())?;
    }

    // A few routine items, one of them renamed since it was added, one with a
    // state and one that ended. No timer row, so the table the app keeps empty
    // stays empty.
    let items: &[(i64, &str, &str)] = &[
        (1, "morning_routine", "Read the chapter"),
        (2, "evening", "Plan tomorrow"),
        (3, "lunch_routine", "Walk the dog"),
        (4, "evening", "Pack the bag"),
    ];
    for (slot_id, slot, title) in items {
        connection
            .execute(
                "INSERT INTO routine_items (id, slot, first_day) VALUES (?1, ?2, '2026-10-12')",
                rusqlite::params![slot_id, slot],
            )
            .map_err(|e| e.to_string())?;
        connection
            .execute(
                "INSERT INTO routine_titles (item_id, from_day, title) VALUES (?1, '2026-10-12', ?2)",
                rusqlite::params![slot_id, title],
            )
            .map_err(|e| e.to_string())?;
    }
    // The first item was renamed on the Wednesday.
    connection
        .execute(
            "INSERT INTO routine_titles (item_id, from_day, title) VALUES (1, '2026-10-14', 'Write the chapter')",
            [],
        )
        .map_err(|e| e.to_string())?;
    connection
        .execute("INSERT INTO routine_states (item_id, day, state) VALUES (1, '2026-10-14', 'ticked')", [])
        .map_err(|e| e.to_string())?;
    // Both states sit on the Wednesday, the day a scenario sets as today.
    connection
        .execute("INSERT INTO routine_states (item_id, day, state) VALUES (3, '2026-10-14', 'crossed')", [])
        .map_err(|e| e.to_string())?;

    let version: i64 = connection
        .pragma_query_value(None, "user_version", |row| row.get(0))
        .map_err(|e| e.to_string())?;
    println!("Wrote {path} at version {version}");
    Ok(())
}