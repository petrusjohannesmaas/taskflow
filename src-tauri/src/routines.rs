//! The routine checklist: five fixed windows, each holding items that repeat on
//! every weekday. An item has a first day and, once removed, a day it stops
//! showing. Its title and its ticked or crossed-out state are kept per day, so
//! a change starts today and earlier days stay as they were.

use crate::error::AppError;
use crate::tracker::{db_error, missing_row};
use chrono::{Datelike, NaiveDate, Weekday};
use rusqlite::Connection;
use serde::{Deserialize, Serialize};

/// The windows in the order they show, as (key, name). The key is stored with
/// each item, and the migration's check lists the same keys.
pub const WINDOWS: [(&str, &str); 5] = [
    ("morning_routine", "Morning routine"),
    ("morning_session", "Morning session"),
    ("lunch_routine", "Lunch routine"),
    ("afternoon_session", "Afternoon session"),
    ("evening", "Evening"),
];

/// What the owner did with an item on one day. An open item has no stored row.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RoutineState {
    Open,
    Ticked,
    Crossed,
}

impl RoutineState {
    /// What the states table holds, or nothing for an open item.
    fn stored(self) -> Option<&'static str> {
        match self {
            RoutineState::Open => None,
            RoutineState::Ticked => Some("ticked"),
            RoutineState::Crossed => Some("crossed"),
        }
    }

    /// The states table only holds the two values its check allows.
    fn from_stored(text: Option<&str>) -> Self {
        match text {
            Some("ticked") => RoutineState::Ticked,
            Some("crossed") => RoutineState::Crossed,
            _ => RoutineState::Open,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct RoutineItem {
    pub id: i64,
    pub title: String,
    pub state: RoutineState,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct RoutineWindow {
    pub key: &'static str,
    pub name: &'static str,
    pub items: Vec<RoutineItem>,
}

/// One day of the checklist. `today` comes with it so the screen needs no clock
/// of its own. On a weekend `windows` is empty.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct RoutineDay {
    pub date: String,
    pub today: String,
    pub weekend: bool,
    pub windows: Vec<RoutineWindow>,
}

/// The checklist for `date`, or for `today` when no date is given.
pub fn routine_day(connection: &Connection, today: NaiveDate, date: Option<&str>) -> Result<RoutineDay, AppError> {
    let shown = match date {
        Some(text) => parse_day(text)?,
        None => today,
    };
    let weekend = is_weekend(shown);
    Ok(RoutineDay {
        date: day_text(shown),
        today: day_text(today),
        weekend,
        windows: if weekend { Vec::new() } else { windows_on(connection, shown)? },
    })
}

/// Parses `YYYY-MM-DD` strictly, so "2026-1-5" and "../x" are refused.
fn parse_day(text: &str) -> Result<NaiveDate, AppError> {
    Some(text)
        .filter(|t| t.len() == 10)
        .and_then(|t| NaiveDate::parse_from_str(t, "%Y-%m-%d").ok())
        .ok_or_else(|| AppError::invalid("The date must be a real day in the form YYYY-MM-DD."))
}

fn day_text(day: NaiveDate) -> String {
    day.format("%Y-%m-%d").to_string()
}

fn is_weekend(day: NaiveDate) -> bool {
    matches!(day.weekday(), Weekday::Sat | Weekday::Sun)
}

/// The condition for an item to show on the day bound to `?1`.
const SHOWS_ON_DAY: &str = "i.first_day <= ?1 AND (i.end_day IS NULL OR ?1 < i.end_day)";

/// The five windows with the items that show on `day`, in the order added.
fn windows_on(connection: &Connection, day: NaiveDate) -> Result<Vec<RoutineWindow>, AppError> {
    let mut statement = connection
        .prepare(&format!(
            "SELECT i.id, i.slot,
                    (SELECT t.title FROM routine_titles t
                     WHERE t.item_id = i.id AND t.from_day <= ?1
                     ORDER BY t.from_day DESC LIMIT 1),
                    s.state
             FROM routine_items i
             LEFT JOIN routine_states s ON s.item_id = i.id AND s.day = ?1
             WHERE {SHOWS_ON_DAY}
             ORDER BY i.id"
        ))
        .map_err(db_error)?;
    let rows = statement
        .query_map([day_text(day)], |row| {
            Ok((row.get::<_, i64>(0)?, row.get::<_, String>(1)?, row.get::<_, String>(2)?, row.get::<_, Option<String>>(3)?))
        })
        .map_err(db_error)?
        .collect::<Result<Vec<_>, _>>()
        .map_err(db_error)?;

    Ok(WINDOWS
        .iter()
        .map(|&(key, name)| RoutineWindow {
            key,
            name,
            items: rows
                .iter()
                .filter(|(_, slot, _, _)| slot == key)
                .map(|(id, _, title, state)| RoutineItem {
                    id: *id,
                    title: title.clone(),
                    state: RoutineState::from_stored(state.as_deref()),
                })
                .collect(),
        })
        .collect())
}

/// Sets what the owner did with an item on one day. `Open` removes the stored state.
pub fn set_routine_state(
    connection: &mut Connection,
    item_id: i64,
    date: &str,
    state: RoutineState,
) -> Result<(), AppError> {
    let day = parse_day(date)?;
    if is_weekend(day) {
        return Err(AppError::invalid("There is no routine on a weekend."));
    }
    connection
        .query_row("SELECT id FROM routine_items WHERE id = ?1", [item_id], |row| row.get::<_, i64>(0))
        .map_err(|error| missing_row(error, "item"))?;
    let shows: i64 = connection
        .query_row(
            &format!("SELECT count(*) FROM routine_items i WHERE i.id = ?2 AND {SHOWS_ON_DAY}"),
            (day_text(day), item_id),
            |row| row.get(0),
        )
        .map_err(db_error)?;
    if shows == 0 {
        return Err(AppError::invalid("That item isn't on that day."));
    }

    match state.stored() {
        Some(stored) => connection.execute(
            "INSERT INTO routine_states (item_id, day, state) VALUES (?1, ?2, ?3)
             ON CONFLICT (item_id, day) DO UPDATE SET state = excluded.state",
            (item_id, day_text(day), stored),
        ),
        None => connection.execute(
            "DELETE FROM routine_states WHERE item_id = ?1 AND day = ?2",
            (item_id, day_text(day)),
        ),
    }
    .map(|_| ())
    .map_err(db_error)
}

/// Adds an item to the end of a window, starting today.
pub fn add_routine_item(connection: &mut Connection, today: NaiveDate, slot: &str, title: &str) -> Result<(), AppError> {
    let title = check_title(title)?;
    if !WINDOWS.iter().any(|&(key, _)| key == slot) {
        return Err(AppError::invalid("That window doesn't exist."));
    }
    let transaction = connection.transaction().map_err(db_error)?;
    transaction
        .execute("INSERT INTO routine_items (slot, first_day) VALUES (?1, ?2)", (slot, day_text(today)))
        .map_err(db_error)?;
    let id = transaction.last_insert_rowid();
    transaction
        .execute(
            "INSERT INTO routine_titles (item_id, from_day, title) VALUES (?1, ?2, ?3)",
            (id, day_text(today), title),
        )
        .map_err(db_error)?;
    transaction.commit().map_err(db_error)
}

/// A title without its edges, or the refusal for an empty one.
fn check_title(title: &str) -> Result<&str, AppError> {
    let title = title.trim();
    if title.is_empty() { Err(AppError::invalid("Enter a title for the item.")) } else { Ok(title) }
}

/// The first day of an item that is still live. An item that was removed, or
/// never existed, says it no longer exists.
fn live_first_day(connection: &Connection, id: i64) -> Result<String, AppError> {
    connection
        .query_row("SELECT first_day FROM routine_items WHERE id = ?1 AND end_day IS NULL", [id], |row| row.get(0))
        .map_err(|error| missing_row(error, "item"))
}

/// Gives a live item a new title from today. Earlier days keep the old one.
pub fn rename_routine_item(connection: &Connection, today: NaiveDate, id: i64, title: &str) -> Result<(), AppError> {
    let title = check_title(title)?;
    live_first_day(connection, id)?;
    connection
        .execute(
            "INSERT INTO routine_titles (item_id, from_day, title) VALUES (?1, ?2, ?3)
             ON CONFLICT (item_id, from_day) DO UPDATE SET title = excluded.title",
            (id, day_text(today), title),
        )
        .map(|_| ())
        .map_err(db_error)
}

/// Hides an item from today onward. Earlier days still show it.
pub fn remove_routine_item(connection: &mut Connection, today: NaiveDate, id: i64) -> Result<(), AppError> {
    let transaction = connection.transaction().map_err(db_error)?;
    let first_day = live_first_day(&transaction, id)?;
    let today = day_text(today);
    if first_day >= today {
        // No earlier day ever showed it, so nothing needs to be kept.
        transaction.execute("DELETE FROM routine_items WHERE id = ?1", [id]).map_err(db_error)?;
    } else {
        transaction.execute("UPDATE routine_items SET end_day = ?2 WHERE id = ?1", (id, &today)).map_err(db_error)?;
        transaction
            .execute("DELETE FROM routine_states WHERE item_id = ?1 AND day >= ?2", (id, &today))
            .map_err(db_error)?;
    }
    transaction.commit().map_err(db_error)
}

/// Deletes every item, title and state, for the end-to-end runs.
#[cfg(any(test, feature = "wdio"))]
pub fn clear(connection: &Connection) -> Result<(), AppError> {
    // The titles and states go with their items.
    connection.execute("DELETE FROM routine_items", []).map(|_| ()).map_err(db_error)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db;
    use crate::error::ErrorKind;
    use tempfile::tempdir;

    // Days of the week of October 2026: the 12th is a Monday, the 10th a Saturday.
    const SATURDAY: &str = "2026-10-10";
    const SUNDAY: &str = "2026-10-11";
    const MONDAY: &str = "2026-10-12";
    const TUESDAY: &str = "2026-10-13";
    const WEDNESDAY: &str = "2026-10-14";

    fn day(text: &str) -> NaiveDate {
        NaiveDate::parse_from_str(text, "%Y-%m-%d").unwrap()
    }

    /// A connection with no tables, so every query fails the way a damaged file would.
    fn broken_connection() -> Connection {
        Connection::open_in_memory().unwrap()
    }

    /// Adds an item straight into the tables, since adding is a separate command.
    fn insert_item(connection: &Connection, slot: &str, title: &str, first_day: &str, end_day: Option<&str>) -> i64 {
        connection
            .execute("INSERT INTO routine_items (slot, first_day, end_day) VALUES (?1, ?2, ?3)", (slot, first_day, end_day))
            .unwrap();
        let id = connection.last_insert_rowid();
        connection
            .execute("INSERT INTO routine_titles (item_id, from_day, title) VALUES (?1, ?2, ?3)", (id, first_day, title))
            .unwrap();
        id
    }

    fn view(connection: &Connection, date: &str) -> RoutineDay {
        routine_day(connection, day(MONDAY), Some(date)).unwrap()
    }

    fn items<'a>(day: &'a RoutineDay, key: &str) -> Vec<(&'a str, RoutineState)> {
        let window = day.windows.iter().find(|w| w.key == key).unwrap();
        window.items.iter().map(|i| (i.title.as_str(), i.state)).collect()
    }

    fn state_of(connection: &Connection, id: i64, date: &str) -> RoutineState {
        let day = view(connection, date);
        day.windows.iter().flat_map(|w| &w.items).find(|i| i.id == id).unwrap().state
    }

    #[test]
    fn shows_the_five_windows_in_order_with_their_names() {
        let connection = db::open_memory();

        let day = view(&connection, MONDAY);

        let windows: Vec<_> = day.windows.iter().map(|w| (w.key, w.name)).collect();
        assert_eq!(
            windows,
            [
                ("morning_routine", "Morning routine"),
                ("morning_session", "Morning session"),
                ("lunch_routine", "Lunch routine"),
                ("afternoon_session", "Afternoon session"),
                ("evening", "Evening"),
            ]
        );
        assert!(day.windows.iter().all(|w| w.items.is_empty()));
    }

    #[test]
    fn the_table_accepts_every_window_key_and_nothing_else() {
        let connection = db::open_memory();

        for (key, _) in WINDOWS {
            connection
                .execute("INSERT INTO routine_items (slot, first_day) VALUES (?1, ?2)", (key, MONDAY))
                .unwrap();
        }

        assert!(connection
            .execute("INSERT INTO routine_items (slot, first_day) VALUES ('midnight', ?1)", [MONDAY])
            .is_err());
    }

    #[test]
    fn an_item_starts_open_in_its_window() {
        let connection = db::open_memory();
        insert_item(&connection, "evening", "Pray", MONDAY, None);

        let day = view(&connection, MONDAY);

        assert_eq!(items(&day, "evening"), [("Pray", RoutineState::Open)]);
        assert!(items(&day, "morning_routine").is_empty());
    }

    #[test]
    fn items_keep_the_order_they_were_added_in() {
        let connection = db::open_memory();
        insert_item(&connection, "evening", "Second window item", MONDAY, None);
        insert_item(&connection, "morning_routine", "Zebra", MONDAY, None);
        insert_item(&connection, "morning_routine", "Apple", MONDAY, None);

        let day = view(&connection, MONDAY);

        let titles: Vec<_> = items(&day, "morning_routine").into_iter().map(|(t, _)| t).collect();
        assert_eq!(titles, ["Zebra", "Apple"]);
    }

    #[test]
    fn an_item_shows_from_its_first_day_and_not_before() {
        let connection = db::open_memory();
        insert_item(&connection, "evening", "Pray", TUESDAY, None);

        assert!(items(&view(&connection, MONDAY), "evening").is_empty());
        assert_eq!(items(&view(&connection, TUESDAY), "evening").len(), 1);
        assert_eq!(items(&view(&connection, WEDNESDAY), "evening").len(), 1);
    }

    #[test]
    fn an_item_stops_showing_on_its_end_day() {
        let connection = db::open_memory();
        insert_item(&connection, "evening", "Pray", MONDAY, Some(WEDNESDAY));

        assert_eq!(items(&view(&connection, MONDAY), "evening").len(), 1);
        assert_eq!(items(&view(&connection, TUESDAY), "evening").len(), 1);
        assert!(items(&view(&connection, WEDNESDAY), "evening").is_empty());
    }

    #[test]
    fn the_title_is_the_latest_one_from_on_or_before_the_day() {
        let connection = db::open_memory();
        let id = insert_item(&connection, "evening", "Pray", MONDAY, None);
        connection
            .execute("INSERT INTO routine_titles (item_id, from_day, title) VALUES (?1, ?2, 'Pray and read')", (id, WEDNESDAY))
            .unwrap();

        assert_eq!(items(&view(&connection, MONDAY), "evening")[0].0, "Pray");
        assert_eq!(items(&view(&connection, TUESDAY), "evening")[0].0, "Pray");
        assert_eq!(items(&view(&connection, WEDNESDAY), "evening")[0].0, "Pray and read");
    }

    #[test]
    fn ticks_and_crosses_out_an_item_and_sets_it_open_again() {
        let mut connection = db::open_memory();
        let id = insert_item(&connection, "evening", "Pray", MONDAY, None);

        set_routine_state(&mut connection, id, MONDAY, RoutineState::Ticked).unwrap();
        assert_eq!(state_of(&connection, id, MONDAY), RoutineState::Ticked);

        set_routine_state(&mut connection, id, MONDAY, RoutineState::Crossed).unwrap();
        assert_eq!(state_of(&connection, id, MONDAY), RoutineState::Crossed);

        set_routine_state(&mut connection, id, MONDAY, RoutineState::Open).unwrap();
        assert_eq!(state_of(&connection, id, MONDAY), RoutineState::Open);
        let rows: i64 = connection.query_row("SELECT count(*) FROM routine_states", [], |r| r.get(0)).unwrap();
        assert_eq!(rows, 0);
    }

    #[test]
    fn a_state_belongs_to_one_item_on_one_day() {
        let mut connection = db::open_memory();
        let first = insert_item(&connection, "evening", "Pray", MONDAY, None);
        let second = insert_item(&connection, "evening", "Read", MONDAY, None);

        set_routine_state(&mut connection, first, MONDAY, RoutineState::Ticked).unwrap();

        assert_eq!(state_of(&connection, first, MONDAY), RoutineState::Ticked);
        assert_eq!(state_of(&connection, first, TUESDAY), RoutineState::Open);
        assert_eq!(state_of(&connection, second, MONDAY), RoutineState::Open);
    }

    #[test]
    fn a_state_can_be_set_on_a_past_day_and_a_future_day() {
        let mut connection = db::open_memory();
        let id = insert_item(&connection, "evening", "Pray", MONDAY, None);
        // Today is the Monday, so the Wednesday is in the future.
        set_routine_state(&mut connection, id, WEDNESDAY, RoutineState::Crossed).unwrap();
        assert_eq!(state_of(&connection, id, WEDNESDAY), RoutineState::Crossed);

        // And the Monday is in the past from the Tuesday's point of view.
        let tuesday = routine_day(&connection, day(TUESDAY), Some(MONDAY)).unwrap();
        assert_eq!(tuesday.windows[4].items[0].state, RoutineState::Open);
        set_routine_state(&mut connection, id, MONDAY, RoutineState::Ticked).unwrap();
        assert_eq!(state_of(&connection, id, MONDAY), RoutineState::Ticked);
    }

    #[test]
    fn a_weekend_has_no_windows() {
        let connection = db::open_memory();
        insert_item(&connection, "evening", "Pray", "2026-10-05", None);

        for weekend in [SATURDAY, SUNDAY] {
            let day = view(&connection, weekend);
            assert!(day.weekend, "{weekend}");
            assert!(day.windows.is_empty(), "{weekend}");
            assert_eq!(day.date, weekend);
        }
        assert!(!view(&connection, MONDAY).weekend);
        assert!(!view(&connection, "2026-10-09").weekend);
    }

    #[test]
    fn refuses_a_state_on_a_weekend() {
        let mut connection = db::open_memory();
        let id = insert_item(&connection, "evening", "Pray", "2026-10-05", None);

        let error = set_routine_state(&mut connection, id, SATURDAY, RoutineState::Ticked).unwrap_err();

        assert_eq!(error, AppError::invalid("There is no routine on a weekend."));
    }

    #[test]
    fn refuses_a_state_on_a_day_the_item_does_not_show() {
        let mut connection = db::open_memory();
        let id = insert_item(&connection, "evening", "Pray", TUESDAY, Some(WEDNESDAY));

        for date in [MONDAY, WEDNESDAY] {
            let error = set_routine_state(&mut connection, id, date, RoutineState::Ticked).unwrap_err();
            assert_eq!(error, AppError::invalid("That item isn't on that day."), "{date}");
        }
        set_routine_state(&mut connection, id, TUESDAY, RoutineState::Ticked).unwrap();
    }

    #[test]
    fn refuses_a_state_for_an_item_that_does_not_exist() {
        let mut connection = db::open_memory();

        let error = set_routine_state(&mut connection, 99, MONDAY, RoutineState::Ticked).unwrap_err();

        assert_eq!(error, AppError::invalid("That item no longer exists."));
    }

    #[test]
    fn without_a_date_it_shows_today_and_always_says_which_day_that_is() {
        let connection = db::open_memory();

        let today = routine_day(&connection, day(MONDAY), None).unwrap();
        assert_eq!((today.date.as_str(), today.today.as_str()), (MONDAY, MONDAY));

        let other = routine_day(&connection, day(MONDAY), Some(WEDNESDAY)).unwrap();
        assert_eq!((other.date.as_str(), other.today.as_str()), (WEDNESDAY, MONDAY));
    }

    #[test]
    fn refuses_a_date_that_is_not_a_real_day() {
        let connection = db::open_memory();

        for text in ["2026-1-5", "tomorrow", "2026-02-30", "", "2026-10-12 ", "../x"] {
            let error = routine_day(&connection, day(MONDAY), Some(text)).unwrap_err();
            assert_eq!(error.kind, ErrorKind::Invalid, "{text:?}");
        }
    }

    #[test]
    fn a_database_failure_is_a_storage_error() {
        let error = routine_day(&broken_connection(), day(MONDAY), None).unwrap_err();
        assert_eq!(error.kind, ErrorKind::Storage);

        let error = set_routine_state(&mut broken_connection(), 1, MONDAY, RoutineState::Ticked).unwrap_err();
        assert_eq!(error.kind, ErrorKind::Storage);
    }

    #[test]
    fn items_and_states_survive_closing_and_reopening_the_database() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("knipmes.db");
        let id = {
            let mut connection = db::open_with(&path, db::MIGRATIONS).unwrap();
            let id = insert_item(&connection, "lunch_routine", "Eat", MONDAY, None);
            set_routine_state(&mut connection, id, MONDAY, RoutineState::Crossed).unwrap();
            id
        };

        let connection = db::open_with(&path, db::MIGRATIONS).unwrap();

        let day = view(&connection, MONDAY);
        assert_eq!(items(&day, "lunch_routine"), [("Eat", RoutineState::Crossed)]);
        assert_eq!(day.windows[2].items[0].id, id);
    }

    // The edits take today as an argument, so a test plays out several days.
    fn add(connection: &mut Connection, today: &str, slot: &str, title: &str) {
        add_routine_item(connection, day(today), slot, title).unwrap();
    }

    fn id_of(connection: &Connection, date: &str, title: &str) -> i64 {
        let day = view(connection, date);
        day.windows.iter().flat_map(|w| &w.items).find(|i| i.title == title).unwrap().id
    }

    fn all_items(connection: &Connection, date: &str) -> Vec<String> {
        let day = view(connection, date);
        day.windows.iter().flat_map(|w| &w.items).map(|i| i.title.clone()).collect()
    }

    fn rows(connection: &Connection, table: &str) -> i64 {
        connection.query_row(&format!("SELECT count(*) FROM {table}"), [], |r| r.get(0)).unwrap()
    }

    #[test]
    fn adds_an_item_at_the_end_of_the_window_open_and_starting_today() {
        let mut connection = db::open_memory();
        add(&mut connection, MONDAY, "evening", "Pray");
        add(&mut connection, MONDAY, "evening", "Read");

        let day = view(&connection, MONDAY);

        assert_eq!(items(&day, "evening"), [("Pray", RoutineState::Open), ("Read", RoutineState::Open)]);
        let first: String = connection.query_row("SELECT first_day FROM routine_items LIMIT 1", [], |r| r.get(0)).unwrap();
        assert_eq!(first, MONDAY);
    }

    #[test]
    fn trims_the_title_and_refuses_an_empty_one_without_adding_anything() {
        let mut connection = db::open_memory();
        add(&mut connection, MONDAY, "evening", "  Pray  ");
        assert_eq!(items(&view(&connection, MONDAY), "evening")[0].0, "Pray");

        for title in ["", "   ", "\t\n"] {
            let error = add_routine_item(&mut connection, day(MONDAY), "evening", title).unwrap_err();
            assert_eq!(error, AppError::invalid("Enter a title for the item."), "{title:?}");
        }
        assert_eq!(rows(&connection, "routine_items"), 1);
    }

    #[test]
    fn refuses_a_window_that_is_not_one_of_the_five() {
        let mut connection = db::open_memory();

        let error = add_routine_item(&mut connection, day(MONDAY), "midnight", "Pray").unwrap_err();

        assert_eq!(error.kind, ErrorKind::Invalid);
        assert_eq!(rows(&connection, "routine_items"), 0);
    }

    #[test]
    fn an_added_item_shows_on_every_weekday_from_today_and_not_before() {
        let mut connection = db::open_memory();
        add(&mut connection, WEDNESDAY, "evening", "Pray");

        assert!(all_items(&connection, TUESDAY).is_empty());
        assert_eq!(all_items(&connection, WEDNESDAY), ["Pray"]);
        assert_eq!(all_items(&connection, "2026-10-15"), ["Pray"]);
        assert_eq!(all_items(&connection, "2026-10-16"), ["Pray"]);
        assert!(view(&connection, "2026-10-17").weekend);
        assert_eq!(all_items(&connection, "2026-10-19"), ["Pray"]);
    }

    #[test]
    fn a_rename_starts_today_and_earlier_days_keep_the_old_title_and_state() {
        let mut connection = db::open_memory();
        add(&mut connection, MONDAY, "evening", "Pray");
        let id = id_of(&connection, MONDAY, "Pray");
        set_routine_state(&mut connection, id, MONDAY, RoutineState::Ticked).unwrap();
        set_routine_state(&mut connection, id, TUESDAY, RoutineState::Crossed).unwrap();

        rename_routine_item(&mut connection, day(WEDNESDAY), id, "Pray and read").unwrap();

        assert_eq!(items(&view(&connection, MONDAY), "evening"), [("Pray", RoutineState::Ticked)]);
        assert_eq!(items(&view(&connection, TUESDAY), "evening"), [("Pray", RoutineState::Crossed)]);
        assert_eq!(items(&view(&connection, WEDNESDAY), "evening"), [("Pray and read", RoutineState::Open)]);
        assert_eq!(items(&view(&connection, "2026-10-15"), "evening")[0].0, "Pray and read");
    }

    #[test]
    fn a_rename_keeps_the_state_of_today_and_later_days() {
        let mut connection = db::open_memory();
        add(&mut connection, MONDAY, "evening", "Pray");
        let id = id_of(&connection, MONDAY, "Pray");
        set_routine_state(&mut connection, id, WEDNESDAY, RoutineState::Ticked).unwrap();
        set_routine_state(&mut connection, id, "2026-10-15", RoutineState::Crossed).unwrap();

        rename_routine_item(&mut connection, day(WEDNESDAY), id, "Pray and read").unwrap();

        assert_eq!(items(&view(&connection, WEDNESDAY), "evening"), [("Pray and read", RoutineState::Ticked)]);
        assert_eq!(items(&view(&connection, "2026-10-15"), "evening"), [("Pray and read", RoutineState::Crossed)]);
    }

    #[test]
    fn a_second_rename_on_the_same_day_replaces_the_first() {
        let mut connection = db::open_memory();
        add(&mut connection, MONDAY, "evening", "Pray");
        let id = id_of(&connection, MONDAY, "Pray");

        rename_routine_item(&mut connection, day(WEDNESDAY), id, "First").unwrap();
        rename_routine_item(&mut connection, day(WEDNESDAY), id, "Second").unwrap();

        assert_eq!(all_items(&connection, WEDNESDAY), ["Second"]);
        assert_eq!(all_items(&connection, MONDAY), ["Pray"]);
        assert_eq!(rows(&connection, "routine_titles"), 2);
    }

    #[test]
    fn a_rename_keeps_the_items_place_in_its_window() {
        let mut connection = db::open_memory();
        add(&mut connection, MONDAY, "evening", "A");
        add(&mut connection, MONDAY, "evening", "B");
        let first = id_of(&connection, MONDAY, "A");

        rename_routine_item(&mut connection, day(TUESDAY), first, "Z").unwrap();

        assert_eq!(all_items(&connection, TUESDAY), ["Z", "B"]);
    }

    #[test]
    fn refuses_an_empty_new_title_and_keeps_the_old_one() {
        let mut connection = db::open_memory();
        add(&mut connection, MONDAY, "evening", "Pray");
        let id = id_of(&connection, MONDAY, "Pray");

        let error = rename_routine_item(&mut connection, day(TUESDAY), id, "  ").unwrap_err();

        assert_eq!(error, AppError::invalid("Enter a title for the item."));
        assert_eq!(all_items(&connection, TUESDAY), ["Pray"]);
    }

    #[test]
    fn a_removed_item_is_hidden_from_today_and_earlier_days_still_show_it_with_its_state() {
        let mut connection = db::open_memory();
        add(&mut connection, MONDAY, "evening", "Pray");
        let id = id_of(&connection, MONDAY, "Pray");
        set_routine_state(&mut connection, id, MONDAY, RoutineState::Ticked).unwrap();
        set_routine_state(&mut connection, id, WEDNESDAY, RoutineState::Crossed).unwrap();
        set_routine_state(&mut connection, id, "2026-10-15", RoutineState::Ticked).unwrap();

        remove_routine_item(&mut connection, day(WEDNESDAY), id).unwrap();

        assert_eq!(items(&view(&connection, MONDAY), "evening"), [("Pray", RoutineState::Ticked)]);
        assert_eq!(items(&view(&connection, TUESDAY), "evening"), [("Pray", RoutineState::Open)]);
        assert!(all_items(&connection, WEDNESDAY).is_empty());
        assert!(all_items(&connection, "2026-10-15").is_empty());
        // Only the state from before today is kept.
        assert_eq!(rows(&connection, "routine_states"), 1);
    }

    #[test]
    fn an_item_added_and_removed_on_the_same_day_leaves_nothing_behind() {
        let mut connection = db::open_memory();
        add(&mut connection, MONDAY, "evening", "Pray");
        let id = id_of(&connection, MONDAY, "Pray");
        set_routine_state(&mut connection, id, MONDAY, RoutineState::Ticked).unwrap();

        remove_routine_item(&mut connection, day(MONDAY), id).unwrap();

        for table in ["routine_items", "routine_titles", "routine_states"] {
            assert_eq!(rows(&connection, table), 0, "{table}");
        }
    }

    #[test]
    fn renaming_or_removing_an_item_that_is_gone_says_it_no_longer_exists() {
        let mut connection = db::open_memory();
        add(&mut connection, MONDAY, "evening", "Pray");
        let id = id_of(&connection, MONDAY, "Pray");
        remove_routine_item(&mut connection, day(WEDNESDAY), id).unwrap();
        let gone = AppError::invalid("That item no longer exists.");

        assert_eq!(rename_routine_item(&mut connection, day(WEDNESDAY), id, "New").unwrap_err(), gone);
        assert_eq!(remove_routine_item(&mut connection, day(WEDNESDAY), id).unwrap_err(), gone);
        assert_eq!(rename_routine_item(&mut connection, day(WEDNESDAY), 99, "New").unwrap_err(), gone);
        assert_eq!(remove_routine_item(&mut connection, day(WEDNESDAY), 99).unwrap_err(), gone);
    }

    #[test]
    fn a_window_may_hold_two_items_with_the_same_title() {
        let mut connection = db::open_memory();
        add(&mut connection, MONDAY, "evening", "Pray");
        add(&mut connection, MONDAY, "evening", "Pray");

        assert_eq!(all_items(&connection, MONDAY), ["Pray", "Pray"]);
    }

    #[test]
    fn a_database_failure_while_editing_is_a_storage_error() {
        let storage = |result: Result<(), AppError>| assert_eq!(result.unwrap_err().kind, ErrorKind::Storage);

        storage(add_routine_item(&mut broken_connection(), day(MONDAY), "evening", "Pray"));
        storage(rename_routine_item(&mut broken_connection(), day(MONDAY), 1, "Pray"));
        storage(remove_routine_item(&mut broken_connection(), day(MONDAY), 1));
    }

    #[test]
    fn clearing_removes_every_item_title_and_state() {
        let mut connection = db::open_memory();
        let id = insert_item(&connection, "evening", "Pray", MONDAY, None);
        set_routine_state(&mut connection, id, MONDAY, RoutineState::Ticked).unwrap();

        clear(&connection).unwrap();

        for table in ["routine_items", "routine_titles", "routine_states"] {
            let rows: i64 = connection.query_row(&format!("SELECT count(*) FROM {table}"), [], |r| r.get(0)).unwrap();
            assert_eq!(rows, 0, "{table}");
        }
    }
}
