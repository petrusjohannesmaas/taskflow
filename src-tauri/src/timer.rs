//! The one live timer: start, pause, update and stop. The run lives in the
//! `timer` table, so it survives a restart and keeps counting while the app is
//! closed. Every function takes the current time, so `cargo test` sets it.

use crate::error::AppError;
use crate::tracker::{self, Timeblock, TimeblockInput};
use chrono::{Duration, NaiveDate, NaiveDateTime, NaiveTime, Timelike};
use rusqlite::Connection;
use serde::{Deserialize, Serialize};

/// How the times are written in the table, as local time with no time zone.
const MOMENT: &str = "%Y-%m-%dT%H:%M:%S";

/// What `start_timer` needs. The description, client and activity are all
/// required, because a run with nothing to bill it to is not worth keeping.
#[derive(Debug, Clone, Deserialize)]
pub struct TimerInput {
    pub description: String,
    pub client_id: i64,
    pub activity_id: i64,
}

/// What `update_timer` changes. `start` is `HH:MM` on the timer's own day, and
/// is left alone when it is not sent.
#[derive(Debug, Clone, Deserialize)]
pub struct TimerUpdate {
    pub description: String,
    pub client_id: i64,
    pub activity_id: i64,
    pub start: Option<String>,
}

/// The timer as the screen shows it. `seconds` is the time it has run so far,
/// which the screen counts on from.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct TimerRun {
    pub description: String,
    pub client_id: i64,
    pub activity_id: i64,
    pub date: String,
    pub start: String,
    pub paused: bool,
    pub seconds: i64,
}

/// Today's date and the timer, or no timer. `timer_state` always answers, so
/// the screen gets "this week" and the run in one call.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct TimerState {
    pub today: String,
    pub timer: Option<TimerRun>,
}

/// One block a run saves, before it becomes a timeblock.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RunBlock {
    pub date: String,
    pub start: String,
    pub end: String,
}

/// The row as the database holds it.
struct Row {
    client_id: i64,
    activity_id: i64,
    description: String,
    started_at: NaiveDateTime,
    paused_at: Option<NaiveDateTime>,
    paused_seconds: i64,
}

fn parse_moment(text: &str) -> Result<NaiveDateTime, AppError> {
    NaiveDateTime::parse_from_str(text, MOMENT)
        .map_err(|_| AppError::storage("The stored timer time could not be read."))
}

fn moment_text(moment: NaiveDateTime) -> String {
    moment.format(MOMENT).to_string()
}

fn time_text(time: NaiveTime) -> String {
    time.format("%H:%M").to_string()
}

fn read_row(connection: &Connection) -> Result<Option<Row>, AppError> {
    let row = connection
        .query_row(
            "SELECT client_id, activity_id, description, started_at, paused_at, paused_seconds FROM timer WHERE id = 1",
            [],
            |row| {
                Ok((
                    row.get::<_, i64>(0)?,
                    row.get::<_, i64>(1)?,
                    row.get::<_, String>(2)?,
                    row.get::<_, String>(3)?,
                    row.get::<_, Option<String>>(4)?,
                    row.get::<_, i64>(5)?,
                ))
            },
        )
        .ok();

    let Some((client_id, activity_id, description, started_at, paused_at, paused_seconds)) = row else {
        // No row is the normal case. Any other failure is the real error.
        let count: i64 = connection.query_row("SELECT count(*) FROM timer", [], |row| row.get(0)).map_err(tracker::db_error)?;
        if count > 0 {
            return Err(AppError::storage("The stored timer could not be read."));
        }
        return Ok(None);
    };

    Ok(Some(Row {
        client_id,
        activity_id,
        description,
        started_at: parse_moment(&started_at)?,
        paused_at: paused_at.as_deref().map(parse_moment).transpose()?,
        paused_seconds,
    }))
}

/// The wall clock from the start to `now`, or to the pause, minus the finished
/// pauses. It never goes below zero, which a start moved later than the pause
/// can cause.
fn seconds_run(row: &Row, now: NaiveDateTime) -> i64 {
    let until = row.paused_at.unwrap_or(now);
    let elapsed = if until <= row.started_at { 0 } else { (until - row.started_at).num_seconds() };
    (elapsed - row.paused_seconds).max(0)
}

fn run_view(row: &Row, now: NaiveDateTime) -> TimerRun {
    TimerRun {
        description: row.description.clone(),
        client_id: row.client_id,
        activity_id: row.activity_id,
        date: row.started_at.date().format("%Y-%m-%d").to_string(),
        start: time_text(row.started_at.time()),
        paused: row.paused_at.is_some(),
        seconds: seconds_run(row, now),
    }
}

/// Today, and the timer if there is one.
pub fn state(connection: &Connection, now: NaiveDateTime, today: NaiveDate) -> Result<TimerState, AppError> {
    let timer = read_row(connection)?.map(|row| run_view(&row, now));
    Ok(TimerState { today: today.format("%Y-%m-%d").to_string(), timer })
}

/// The moment at the start of its own 5-minute step.
fn floor5(moment: NaiveDateTime) -> NaiveDateTime {
    let step = moment.minute() / 5 * 5;
    moment.with_second(0).and_then(|m| m.with_minute(step)).expect("a minute is always valid")
}

/// The moment at the start of the next 5-minute step, or itself when it is
/// already on one. It can roll into the next day.
fn ceil5(moment: NaiveDateTime) -> NaiveDateTime {
    let floor = floor5(moment);
    if floor == moment { floor } else { floor + Duration::minutes(5) }
}

/// The blocks a run saves, one per calendar day it touches. The start rounds
/// down to the 5-minute grid and the end rounds up, so a block is never shorter
/// than the time that ran. No block crosses midnight, and a day with nothing
/// left of the run on it gets none.
fn blocks_for_run(start: NaiveDateTime, end: NaiveDateTime) -> Vec<RunBlock> {
    let from = floor5(start);
    let mut to = ceil5(end);
    // A run that starts and stops inside one step still needs a block with time in it.
    if to <= from {
        to = from + Duration::minutes(5);
    }

    let last_day = end.date();
    let mut day = from.date();
    let mut blocks = Vec::new();
    loop {
        let midnight = day.and_hms_opt(0, 0, 0).expect("a day has a midnight");
        let last_minute = day.and_hms_opt(23, 59, 0).expect("a day has a last minute");
        let segment_from = from.max(midnight);
        let segment_to = to.min(last_minute);
        if segment_to > segment_from {
            blocks.push(RunBlock {
                date: day.format("%Y-%m-%d").to_string(),
                start: time_text(segment_from.time()),
                end: time_text(segment_to.time()),
            });
        }
        if day >= last_day {
            return blocks;
        }
        day = day.succ_opt().expect("a real day has a next day");
    }
}

/// The blocks a saved run turns into timeblocks. The block starts as long after
/// `started_at` as the run spent paused, which includes a pause still open when
/// the run is stopped.
fn blocks_for(row: &Row, now: NaiveDateTime) -> Vec<RunBlock> {
    let open_pause = row.paused_at.map_or(0, |paused_at| (now - paused_at).num_seconds().max(0));
    blocks_for_run(row.started_at + Duration::seconds(row.paused_seconds + open_pause), now)
}

/// The message for every field that is missing, so one refusal names them all.
fn missing_fields(connection: &Connection, description: &str, client_id: i64, activity_id: i64) -> Result<Vec<&'static str>, AppError> {
    let mut missing = Vec::new();
    if description.trim().is_empty() {
        missing.push("a description");
    }
    if !tracker::exists(connection, "clients", client_id)? {
        missing.push("a client");
    }
    if !tracker::exists(connection, "activities", activity_id)? {
        missing.push("an activity");
    }
    Ok(missing)
}

/// "The timer needs a description, a client and an activity."
fn missing_message(missing: &[&str]) -> AppError {
    let list = match missing {
        [one] => one.to_string(),
        [first, second] => format!("{first} and {second}"),
        _ => format!("{}, {} and {}", missing[0], missing[1], missing[2]),
    };
    AppError::invalid(format!("The timer needs {list}."))
}

fn check_fields(connection: &Connection, description: &str, client_id: i64, activity_id: i64) -> Result<String, AppError> {
    let missing = missing_fields(connection, description, client_id, activity_id)?;
    if missing.is_empty() { Ok(description.trim().to_string()) } else { Err(missing_message(&missing)) }
}

/// Starts a timer, or resumes a paused one. A resumed run keeps its stored
/// fields, which `update_timer` has been keeping up to date.
pub fn start(connection: &mut Connection, now: NaiveDateTime, input: &TimerInput) -> Result<TimerRun, AppError> {
    match read_row(connection)? {
        Some(row) if row.paused_at.is_none() => Err(AppError::invalid("The timer is already running.")),
        Some(row) => {
            let paused = row.paused_at.expect("the timer is paused");
            let seconds = row.paused_seconds + (now - paused).num_seconds().max(0);
            connection
                .execute(
                    "UPDATE timer SET paused_at = NULL, paused_seconds = ?1 WHERE id = 1",
                    [seconds],
                )
                .map_err(tracker::db_error)?;
            let row = read_row(connection)?.ok_or_else(|| AppError::storage("The stored timer could not be read."))?;
            Ok(run_view(&row, now))
        }
        None => {
            let description = check_fields(connection, &input.description, input.client_id, input.activity_id)?;
            connection
                .execute(
                    "INSERT INTO timer (id, client_id, activity_id, description, started_at, paused_at, paused_seconds)
                     VALUES (1, ?1, ?2, ?3, ?4, NULL, 0)",
                    (input.client_id, input.activity_id, description, moment_text(now)),
                )
                .map_err(tracker::db_error)?;
            let row = read_row(connection)?.ok_or_else(|| AppError::storage("The stored timer could not be read."))?;
            Ok(run_view(&row, now))
        }
    }
}

/// Freezes the time that ran. The run stays in the table, so `start` resumes it.
pub fn pause(connection: &mut Connection, now: NaiveDateTime) -> Result<TimerRun, AppError> {
    let row = read_row(connection)?.ok_or_else(|| no_timer())?;
    if row.paused_at.is_some() {
        return Err(AppError::invalid("The timer is already paused."));
    }
    connection
        .execute("UPDATE timer SET paused_at = ?1 WHERE id = 1", [moment_text(now)])
        .map_err(tracker::db_error)?;
    let row = read_row(connection)?.ok_or_else(|| AppError::storage("The stored timer could not be read."))?;
    Ok(run_view(&row, now))
}

/// Changes the description, client, activity and start of a timer that exists.
/// The start keeps its day and can't move later than the current minute.
pub fn update(connection: &mut Connection, now: NaiveDateTime, change: &TimerUpdate) -> Result<TimerRun, AppError> {
    let row = read_row(connection)?.ok_or_else(|| no_timer())?;
    let description = check_fields(connection, &change.description, change.client_id, change.activity_id)?;

    let mut started_at = row.started_at;
    if let Some(start) = &change.start {
        tracker::check_time(start, "start")?;
        let time = NaiveTime::parse_from_str(start, "%H:%M").expect("the time was just checked");
        if time > now.time().with_second(0).expect("a time has seconds") {
            return Err(AppError::invalid("The timer can't start later than now."));
        }
        started_at = row.started_at.date().and_time(time);
    }

    connection
        .execute(
            "UPDATE timer SET description = ?1, client_id = ?2, activity_id = ?3, started_at = ?4 WHERE id = 1",
            (description, change.client_id, change.activity_id, moment_text(started_at)),
        )
        .map_err(tracker::db_error)?;
    let row = read_row(connection)?.ok_or_else(|| AppError::storage("The stored timer could not be read."))?;
    Ok(run_view(&row, now))
}

/// Saves what the run worked out as one timeblock per day, then deletes the
/// timer row, all in one transaction so a refusal leaves the timer running.
pub fn stop(connection: &mut Connection, now: NaiveDateTime) -> Result<Vec<Timeblock>, AppError> {
    let transaction = connection.transaction().map_err(tracker::db_error)?;
    let row = read_row(&transaction)?.ok_or_else(|| no_timer())?;
    let mut saved = Vec::new();
    for block in blocks_for(&row, now) {
        let input = TimeblockInput {
            client_id: row.client_id,
            activity_id: row.activity_id,
            date: block.date,
            start: block.start,
            end: block.end,
            description: row.description.clone(),
        };
        let connection: &Connection = &transaction;
        saved.push(tracker::add_timeblock(connection, &input)?);
    }
    transaction.execute("DELETE FROM timer WHERE id = 1", []).map_err(tracker::db_error)?;
    transaction.commit().map_err(tracker::db_error)?;
    Ok(saved)
}

fn no_timer() -> AppError {
    AppError::invalid("There is no timer to stop.")
}

/// Whether the timer is using a client. `delete_client` refuses one, because a
/// cascade would leave a run that can never be saved.
pub(crate) fn uses_client(connection: &Connection, id: i64) -> Result<bool, AppError> {
    uses(connection, "client_id", id)
}

/// Whether the timer is using an activity.
pub(crate) fn uses_activity(connection: &Connection, id: i64) -> Result<bool, AppError> {
    uses(connection, "activity_id", id)
}

fn uses(connection: &Connection, column: &str, id: i64) -> Result<bool, AppError> {
    // `column` is always a literal from this file.
    let count: i64 = connection
        .query_row(&format!("SELECT count(*) FROM timer WHERE {column} = ?1"), [id], |row| row.get(0))
        .map_err(tracker::db_error)?;
    Ok(count > 0)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db;
    use crate::error::ErrorKind;
    use crate::tracker;
    use chrono::NaiveDate;
    use tempfile::tempdir;

    fn at(text: &str) -> NaiveDateTime {
        NaiveDateTime::parse_from_str(text, MOMENT).unwrap()
    }

    fn day(text: &str) -> NaiveDate {
        NaiveDate::parse_from_str(text, "%Y-%m-%d").unwrap()
    }

    /// The blocks a run from `start` to `end` saves, as (date, start, end).
    fn blocks(start: &str, end: &str) -> Vec<(String, String, String)> {
        blocks_for_run(at(start), at(end)).iter().map(|b| (b.date.clone(), b.start.clone(), b.end.clone())).collect()
    }

    struct Setup {
        // Holds the temporary folder open, so the Work folder inside it lives as
        // long as the tests that use it.
        root: tempfile::TempDir,
        connection: Connection,
        client: tracker::Client,
        activity: tracker::Activity,
    }

    impl Setup {
        fn new() -> Self {
            let root = tempdir().unwrap();
            let mut connection = db::open_memory();
            let work = root.path().join("Work");
            let client = tracker::add_client(&mut connection, &work, "Acme").unwrap();
            let activity = tracker::add_activity(&mut connection, "Design").unwrap();
            Self { root, connection, client, activity }
        }

        fn input(&self) -> TimerInput {
            TimerInput {
                description: "Wrote the brief".into(),
                client_id: self.client.id,
                activity_id: self.activity.id,
            }
        }
    }

    #[test]
    fn a_run_inside_one_day_saves_one_block() {
        assert_eq!(
            blocks("2026-10-14T09:00:00", "2026-10-14T10:00:00"),
            [("2026-10-14".into(), "09:00".into(), "10:00".into())]
        );
    }

    #[test]
    fn the_start_rounds_down_and_the_end_rounds_up() {
        assert_eq!(
            blocks("2026-10-14T09:02:00", "2026-10-14T09:58:00"),
            [("2026-10-14".into(), "09:00".into(), "10:00".into())]
        );
    }

    #[test]
    fn a_run_on_the_grid_is_left_alone() {
        assert_eq!(
            blocks("2026-10-14T09:00:00", "2026-10-14T10:00:00"),
            [("2026-10-14".into(), "09:00".into(), "10:00".into())]
        );
        // A second inside the block changes nothing.
        assert_eq!(
            blocks("2026-10-14T09:00:01", "2026-10-14T09:59:59"),
            [("2026-10-14".into(), "09:00".into(), "10:00".into())]
        );
    }

    #[test]
    fn a_run_that_rounds_to_nothing_still_gets_five_minutes() {
        assert_eq!(
            blocks("2026-10-14T09:05:00", "2026-10-14T09:05:00"),
            [("2026-10-14".into(), "09:05".into(), "09:10".into())]
        );
    }

    #[test]
    fn a_run_across_midnight_saves_one_block_per_day() {
        assert_eq!(
            blocks("2026-10-14T23:40:00", "2026-10-15T00:20:00"),
            [
                ("2026-10-14".into(), "23:40".into(), "23:59".into()),
                ("2026-10-15".into(), "00:00".into(), "00:20".into()),
            ]
        );
    }

    #[test]
    fn a_stop_at_exactly_midnight_saves_no_empty_block_on_the_second_day() {
        assert_eq!(
            blocks("2026-10-14T23:55:00", "2026-10-15T00:00:00"),
            [("2026-10-14".into(), "23:55".into(), "23:59".into())]
        );
    }

    #[test]
    fn a_stop_at_2358_ends_at_2359_rather_than_crossing_midnight() {
        assert_eq!(
            blocks("2026-10-14T23:50:00", "2026-10-14T23:58:00"),
            [("2026-10-14".into(), "23:50".into(), "23:59".into())]
        );
    }

    #[test]
    fn a_run_over_three_days_saves_three_blocks() {
        assert_eq!(
            blocks("2026-10-14T23:40:00", "2026-10-16T00:20:00"),
            [
                ("2026-10-14".into(), "23:40".into(), "23:59".into()),
                ("2026-10-15".into(), "00:00".into(), "23:59".into()),
                ("2026-10-16".into(), "00:00".into(), "00:20".into()),
            ]
        );
    }

    #[test]
    fn a_run_over_a_year_boundary_saves_one_block_per_day() {
        assert_eq!(
            blocks("2026-12-31T23:40:00", "2027-01-01T00:20:00"),
            [
                ("2026-12-31".into(), "23:40".into(), "23:59".into()),
                ("2027-01-01".into(), "00:00".into(), "00:20".into()),
            ]
        );
    }

    #[test]
    fn a_run_that_rounds_past_midnight_keeps_its_block_on_the_first_day() {
        // The end rounds up to 00:00, which a block may not reach, so it stops at 23:59.
        assert_eq!(
            blocks("2026-10-14T23:58:00", "2026-10-14T23:59:00"),
            [("2026-10-14".into(), "23:55".into(), "23:59".into())]
        );
    }

    #[test]
    fn start_refuses_a_missing_description_client_or_activity_and_names_each_one() {
        let mut setup = Setup::new();
        let other = tracker::add_activity(&mut setup.connection, "Admin").unwrap();

        let cases = [
            (String::new(), setup.client.id, setup.activity.id, vec!["a description"]),
            ("   ".into(), setup.client.id, setup.activity.id, vec!["a description"]),
            ("Notes".into(), 999, setup.activity.id, vec!["a client"]),
            ("Notes".into(), setup.client.id, 999, vec!["an activity"]),
            (String::new(), 999, 999, vec!["a description", "a client", "an activity"]),
        ];

        for (description, client_id, activity_id, expected) in cases {
            let error = start(&mut setup.connection, at("2026-10-14T09:00:00"), &TimerInput {
                description: description.clone(),
                client_id,
                activity_id,
            })
            .unwrap_err();

            assert_eq!(error.kind, ErrorKind::Invalid, "{description:?}");
            for part in &expected {
                assert!(error.message.contains(part), "{description:?}: {} misses {part}", error.message);
            }
            let stored: i64 = setup.connection.query_row("SELECT count(*) FROM timer", [], |row| row.get(0)).unwrap();
            assert_eq!(stored, 0, "{description:?} started a timer");
            let _ = other;
        }
    }

    #[test]
    fn a_started_timer_reports_its_fields_and_today() {
        let mut setup = Setup::new();

        let input = setup.input();
        let run = start(&mut setup.connection, at("2026-10-14T09:00:00"), &input).unwrap();

        assert_eq!(run.description, "Wrote the brief");
        assert_eq!(run.client_id, setup.client.id);
        assert_eq!(run.activity_id, setup.activity.id);
        assert_eq!((run.date.as_str(), run.start.as_str(), run.paused, run.seconds), ("2026-10-14", "09:00", false, 0));
        let state = state(&setup.connection, at("2026-10-14T09:00:00"), day("2026-10-14")).unwrap();
        assert_eq!(state.today, "2026-10-14");
        assert_eq!(state.timer, Some(run));
    }

    #[test]
    fn the_seconds_run_count_on_while_the_timer_runs() {
        let mut setup = Setup::new();
        let input = setup.input();
        start(&mut setup.connection, at("2026-10-14T09:00:00"), &input).unwrap();

        for (now, seconds) in [("2026-10-14T09:00:00", 0), ("2026-10-14T09:00:30", 30), ("2026-10-14T11:15:45", 8145)] {
            let state = state(&setup.connection, at(now), day("2026-10-14")).unwrap();
            assert_eq!(state.timer.expect("a timer").seconds, seconds, "{now}");
        }
    }

    #[test]
    fn a_pause_freezes_the_seconds_and_a_resume_counts_on_again() {
        let mut setup = Setup::new();
        let input = setup.input();
        start(&mut setup.connection, at("2026-10-14T09:00:00"), &input).unwrap();

        let paused = pause(&mut setup.connection, at("2026-10-14T09:30:00")).unwrap();
        assert!(paused.paused);
        assert_eq!(paused.seconds, 1800);

        // A paused run does not count, however long the app stays closed.
        let later = state(&setup.connection, at("2026-10-15T09:30:00"), day("2026-10-14")).unwrap();
        assert_eq!(later.timer.expect("a timer").seconds, 1800);

        let input = setup.input();
        let resumed = start(&mut setup.connection, at("2026-10-14T09:40:00"), &input).unwrap();
        assert!(!resumed.paused);
        // The half hour before the pause still counts, and the ten minutes of
        // pause no longer do, so the counter picks up where it left off.
        assert_eq!(resumed.seconds, 1800);
        let counted = state(&setup.connection, at("2026-10-14T09:45:00"), day("2026-10-14")).unwrap();
        assert_eq!(counted.timer.expect("a timer").seconds, 2100);
    }

    #[test]
    fn pausing_a_missing_or_paused_timer_is_refused() {
        let mut setup = Setup::new();

        let missing = pause(&mut setup.connection, at("2026-10-14T09:00:00")).unwrap_err();
        assert_eq!(missing.kind, ErrorKind::Invalid);
        assert!(missing.message.contains("no timer"), "{}", missing.message);

        let input = setup.input();
        start(&mut setup.connection, at("2026-10-14T09:00:00"), &input).unwrap();
        pause(&mut setup.connection, at("2026-10-14T09:10:00")).unwrap();

        let twice = pause(&mut setup.connection, at("2026-10-14T09:20:00")).unwrap_err();
        assert_eq!(twice.kind, ErrorKind::Invalid);
        assert!(twice.message.contains("already paused"), "{}", twice.message);
    }

    #[test]
    fn starting_a_running_timer_is_refused() {
        let mut setup = Setup::new();
        let input = setup.input();
        start(&mut setup.connection, at("2026-10-14T09:00:00"), &input).unwrap();

        let input = setup.input();
        let error = start(&mut setup.connection, at("2026-10-14T09:10:00"), &input).unwrap_err();

        assert_eq!(error.kind, ErrorKind::Invalid);
        assert!(error.message.contains("already running"), "{}", error.message);
    }

    #[test]
    fn a_timer_is_still_there_after_the_database_is_reopened() {
        let setup = Setup::new();
        let path = setup.root.path().join("reopened.db");
        let work = setup.root.path().join("File Work");
        let database = db::Database::open(&path);
        let input = database
            .with(|connection| -> Result<TimerInput, AppError> {
                let client = tracker::add_client(connection, &work, "Acme")?;
                let activity = tracker::add_activity(connection, "Design")?;
                Ok(TimerInput {
                    description: "Wrote the brief".into(),
                    client_id: client.id,
                    activity_id: activity.id,
                })
            })
            .unwrap();

        database.with(|connection| start(connection, at("2026-10-14T09:00:00"), &input)).unwrap();
        database.with(|connection| pause(connection, at("2026-10-14T09:20:00"))).unwrap();

        let state = database.with(|connection| state(connection, at("2026-10-14T23:00:00"), day("2026-10-14"))).unwrap();

        let timer = state.timer.expect("the timer survived the reopen");
        assert_eq!(timer.seconds, 1200);
        assert!(timer.paused);
        assert_eq!(timer.description, "Wrote the brief");
    }

    #[test]
    fn update_changes_the_fields_and_the_start() {
        let mut setup = Setup::new();
        let input = setup.input();
        start(&mut setup.connection, at("2026-10-14T09:00:00"), &input).unwrap();
        let admin = tracker::add_activity(&mut setup.connection, "Admin").unwrap();

        let run = update(
            &mut setup.connection,
            at("2026-10-14T10:00:00"),
            &TimerUpdate {
                description: "  Changed  ".into(),
                client_id: setup.client.id,
                activity_id: admin.id,
                start: Some("08:30".into()),
            },
        )
        .unwrap();

        assert_eq!(run.description, "Changed");
        assert_eq!(run.activity_id, admin.id);
        assert_eq!((run.date.as_str(), run.start.as_str()), ("2026-10-14", "08:30"));
        // The moved start is what the run counts from, so it now reads as 08:30 to 10:00.
        assert_eq!(run.seconds, 5400);
    }

    #[test]
    fn update_without_a_start_leaves_it_alone() {
        let mut setup = Setup::new();
        let input = setup.input();
        start(&mut setup.connection, at("2026-10-14T09:00:00"), &input).unwrap();

        let run = update(
            &mut setup.connection,
            at("2026-10-14T10:00:00"),
            &TimerUpdate {
                description: "Changed".into(),
                client_id: setup.client.id,
                activity_id: setup.activity.id,
                start: None,
            },
        )
        .unwrap();

        assert_eq!(run.start, "09:00");
    }

    #[test]
    fn update_refuses_a_start_later_than_the_current_minute() {
        let mut setup = Setup::new();
        let input = setup.input();
        start(&mut setup.connection, at("2026-10-14T09:00:00"), &input).unwrap();
        let change = |start: &str| TimerUpdate {
            description: "Notes".into(),
            client_id: setup.client.id,
            activity_id: setup.activity.id,
            start: Some(start.into()),
        };

        let future = update(&mut setup.connection, at("2026-10-14T10:00:00"), &change("10:01")).unwrap_err();
        assert_eq!(future.kind, ErrorKind::Invalid);
        assert!(future.message.contains("later than now"), "{}", future.message);
        // The current minute is fine, and so is anything before it.
        assert!(update(&mut setup.connection, at("2026-10-14T10:00:00"), &change("10:00")).is_ok());
        assert!(update(&mut setup.connection, at("2026-10-14T10:00:00"), &change("06:00")).is_ok());

        let bad = update(&mut setup.connection, at("2026-10-14T10:00:00"), &change("9:00")).unwrap_err();
        assert_eq!(bad.kind, ErrorKind::Invalid);
        assert!(bad.message.contains("24-hour"), "{}", bad.message);

        // A refused change leaves the stored start where it was.
        let stored: String =
            setup.connection.query_row("SELECT started_at FROM timer", [], |row| row.get(0)).unwrap();
        assert_eq!(stored, "2026-10-14T06:00:00");
    }

    #[test]
    fn update_refuses_missing_fields_and_a_missing_timer() {
        let mut setup = Setup::new();

        let nothing = update(
            &mut setup.connection,
            at("2026-10-14T10:00:00"),
            &TimerUpdate {
                description: "Notes".into(),
                client_id: setup.client.id,
                activity_id: setup.activity.id,
                start: None,
            },
        )
        .unwrap_err();
        assert!(nothing.message.contains("no timer"), "{}", nothing.message);

        let input = setup.input();
        start(&mut setup.connection, at("2026-10-14T09:00:00"), &input).unwrap();

        let blank = update(
            &mut setup.connection,
            at("2026-10-14T10:00:00"),
            &TimerUpdate {
                description: "  ".into(),
                client_id: 999,
                activity_id: setup.activity.id,
                start: None,
            },
        )
        .unwrap_err();
        assert_eq!(blank.kind, ErrorKind::Invalid);
        assert!(blank.message.contains("a description"), "{}", blank.message);
        assert!(blank.message.contains("a client"), "{}", blank.message);
    }

    #[test]
    fn stop_saves_one_timeblock_from_the_pauses_to_the_stop() {
        let mut setup = Setup::new();
        let input = setup.input();
        start(&mut setup.connection, at("2026-10-14T09:00:00"), &input).unwrap();
        pause(&mut setup.connection, at("2026-10-14T09:30:00")).unwrap();
        let input = setup.input();
        start(&mut setup.connection, at("2026-10-14T09:40:00"), &input).unwrap();

        let saved = stop(&mut setup.connection, at("2026-10-14T10:00:00")).unwrap();

        assert_eq!(saved.len(), 1);
        assert_eq!(
            (saved[0].date.as_str(), saved[0].start.as_str(), saved[0].end.as_str()),
            ("2026-10-14", "09:10", "10:00")
        );
        assert_eq!(saved[0].description, "Wrote the brief");
        assert_eq!((saved[0].client.as_str(), saved[0].activity.as_str()), ("Acme", "Design"));
    }

    #[test]
    fn stopping_a_paused_run_counts_the_open_pause_as_paused_time() {
        let mut setup = Setup::new();
        let input = setup.input();
        start(&mut setup.connection, at("2026-10-14T09:00:00"), &input).unwrap();
        pause(&mut setup.connection, at("2026-10-14T09:30:00")).unwrap();

        let saved = stop(&mut setup.connection, at("2026-10-14T10:00:00")).unwrap();

        // The half hour spent paused is not worked time, so the block is the
        // half hour that ran, ending at the stop.
        assert_eq!(saved.len(), 1);
        assert_eq!(
            (saved[0].date.as_str(), saved[0].start.as_str(), saved[0].end.as_str()),
            ("2026-10-14", "09:30", "10:00")
        );
        assert!(read_row(&setup.connection).unwrap().is_none());
    }

    #[test]
    fn stopping_a_run_paused_a_second_time_counts_both_pauses() {
        let mut setup = Setup::new();
        let input = setup.input();
        start(&mut setup.connection, at("2026-10-14T09:00:00"), &input).unwrap();
        pause(&mut setup.connection, at("2026-10-14T09:30:00")).unwrap();
        let input = setup.input();
        start(&mut setup.connection, at("2026-10-14T09:40:00"), &input).unwrap();
        pause(&mut setup.connection, at("2026-10-14T09:50:00")).unwrap();

        let saved = stop(&mut setup.connection, at("2026-10-14T10:00:00")).unwrap();

        // Ten minutes paused before and ten after the pause now open leave 20
        // minutes of pause, so the block starts at 09:20 and ends at the stop.
        assert_eq!(
            (saved[0].start.as_str(), saved[0].end.as_str()),
            ("09:20", "10:00")
        );
    }

    #[test]
    fn stop_rounds_the_block_out_to_the_grid() {
        let mut setup = Setup::new();
        let input = setup.input();
        start(&mut setup.connection, at("2026-10-14T09:02:00"), &input).unwrap();

        let saved = stop(&mut setup.connection, at("2026-10-14T09:58:00")).unwrap();

        assert_eq!(
            (saved[0].start.as_str(), saved[0].end.as_str()),
            ("09:00", "10:00")
        );
    }

    #[test]
    fn a_short_run_still_saves_a_block_with_time_in_it() {
        let mut setup = Setup::new();
        let input = setup.input();
        start(&mut setup.connection, at("2026-10-14T09:05:00"), &input).unwrap();

        let saved = stop(&mut setup.connection, at("2026-10-14T09:05:02")).unwrap();

        assert_eq!((saved[0].start.as_str(), saved[0].end.as_str()), ("09:05", "09:10"));
    }

    #[test]
    fn a_run_across_midnight_saves_two_timeblocks() {
        let mut setup = Setup::new();
        let input = setup.input();
        start(&mut setup.connection, at("2026-10-14T23:40:00"), &input).unwrap();

        let saved = stop(&mut setup.connection, at("2026-10-15T00:20:00")).unwrap();

        let times: Vec<_> = saved.iter().map(|b| (b.date.as_str(), b.start.as_str(), b.end.as_str())).collect();
        assert_eq!(times, [("2026-10-14", "23:40", "23:59"), ("2026-10-15", "00:00", "00:20")]);
    }

    #[test]
    fn stop_deletes_the_timer_and_leaves_the_next_start_clean() {
        let mut setup = Setup::new();
        let input = setup.input();
        start(&mut setup.connection, at("2026-10-14T09:00:00"), &input).unwrap();
        stop(&mut setup.connection, at("2026-10-14T10:00:00")).unwrap();

        let state = state(&setup.connection, at("2026-10-14T10:05:00"), day("2026-10-14")).unwrap();
        assert_eq!(state.timer, None);

        let input = setup.input();
        let run = start(&mut setup.connection, at("2026-10-14T11:00:00"), &input).unwrap();
        assert_eq!((run.date.as_str(), run.start.as_str()), ("2026-10-14", "11:00"));
    }

    #[test]
    fn stopping_with_no_timer_is_refused() {
        let mut setup = Setup::new();

        let error = stop(&mut setup.connection, at("2026-10-14T10:00:00")).unwrap_err();

        assert_eq!(error.kind, ErrorKind::Invalid);
        assert!(error.message.contains("no timer"), "{}", error.message);
        assert_eq!(setup.connection.query_row("SELECT count(*) FROM timeblocks", [], |r| r.get::<_, i64>(0)).unwrap(), 0);
    }

    #[test]
    fn a_refused_stop_leaves_the_timer_running() {
        let mut setup = Setup::new();
        let input = setup.input();
        start(&mut setup.connection, at("2026-10-14T09:00:00"), &input).unwrap();
        // The timer's foreign keys are there to stop exactly this, so the test
        // turns them off to reach a damaged state the app cannot get into.
        setup.connection.pragma_update(None, "foreign_keys", false).unwrap();
        setup.connection.execute("DELETE FROM activities WHERE id = ?1", [setup.activity.id]).unwrap();
        setup.connection.pragma_update(None, "foreign_keys", true).unwrap();

        let error = stop(&mut setup.connection, at("2026-10-14T10:00:00")).unwrap_err();

        assert_eq!(error.kind, ErrorKind::Invalid);
        assert!(error.message.contains("activity"), "{}", error.message);
        assert_eq!(setup.connection.query_row("SELECT count(*) FROM timeblocks", [], |r| r.get::<_, i64>(0)).unwrap(), 0);
        let state = state(&setup.connection, at("2026-10-14T10:00:00"), day("2026-10-14")).unwrap();
        assert!(state.timer.is_some(), "the whole stop rolled back");
    }

    #[test]
    fn a_report_includes_a_block_the_timer_saved() {
        let mut setup = Setup::new();
        let input = setup.input();
        start(&mut setup.connection, at("2026-10-14T09:00:00"), &input).unwrap();
        stop(&mut setup.connection, at("2026-10-14T10:00:00")).unwrap();

        let entries = crate::reports::report_entries(&setup.connection, setup.client.id, "2026-10-14", "2026-10-14").unwrap();

        assert_eq!(entries.len(), 1);
        assert_eq!((entries[0].start.as_str(), entries[0].end.as_str()), ("09:00", "10:00"));
        assert_eq!(entries[0].activity, "Design");
        assert_eq!(entries[0].description, "Wrote the brief");
    }

    #[test]
    fn a_report_over_both_days_of_a_midnight_run_reads_two_entries() {
        let mut setup = Setup::new();
        let input = setup.input();
        start(&mut setup.connection, at("2026-10-14T23:40:00"), &input).unwrap();
        stop(&mut setup.connection, at("2026-10-15T00:20:00")).unwrap();

        let entries = crate::reports::report_entries(&setup.connection, setup.client.id, "2026-10-14", "2026-10-15").unwrap();

        assert_eq!(entries.len(), 2);
        assert_eq!(entries[0].date, "2026-10-14");
        assert_eq!(entries[1].date, "2026-10-15");
    }

    #[test]
    fn the_timer_holds_a_client_and_an_activity_the_deletes_must_refuse() {
        let mut setup = Setup::new();
        assert!(!uses_client(&setup.connection, setup.client.id).unwrap());
        assert!(!uses_activity(&setup.connection, setup.activity.id).unwrap());

        let input = setup.input();
        start(&mut setup.connection, at("2026-10-14T09:00:00"), &input).unwrap();

        assert!(uses_client(&setup.connection, setup.client.id).unwrap());
        assert!(uses_activity(&setup.connection, setup.activity.id).unwrap());
        assert!(!uses_client(&setup.connection, 999).unwrap());
    }
}