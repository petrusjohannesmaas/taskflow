//! The report query and the CSV save. The screen works out the totals, the
//! chart, the JSON and the CSV text from the entries. This file only reads the
//! rows and writes the file.

use crate::error::AppError;
use crate::tracker::{self, client_name, db_error};
use chrono::NaiveDate;
use rusqlite::Connection;
use serde::Serialize;
use std::fs;
use std::path::Path;

/// One timeblock of a report. The screen works out the minutes from the times.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct ReportEntry {
    pub date: String,
    pub start: String,
    pub end: String,
    pub activity: String,
    pub description: String,
}

/// The client's timeblocks for the days from `from` to `to`, both included,
/// oldest first.
pub fn report_entries(connection: &Connection, client_id: i64, from: &str, to: &str) -> Result<Vec<ReportEntry>, AppError> {
    let (from, to) = check_window(from, to)?;
    client_name(connection, client_id)?;
    let mut statement = connection
        .prepare(
            "SELECT t.date, t.start_time, t.end_time, a.name, t.description
             FROM timeblocks t JOIN activities a ON a.id = t.activity_id
             WHERE t.client_id = ?1 AND t.date BETWEEN ?2 AND ?3
             ORDER BY t.date, t.start_time, t.id",
        )
        .map_err(db_error)?;
    let rows = statement
        .query_map((client_id, from.to_string(), to.to_string()), |row| {
            Ok(ReportEntry {
                date: row.get(0)?,
                start: row.get(1)?,
                end: row.get(2)?,
                activity: row.get(3)?,
                description: row.get(4)?,
            })
        })
        .map_err(db_error)?;
    rows.collect::<Result<_, _>>().map_err(db_error)
}

/// Parses `YYYY-MM-DD` strictly, so "2026-1-1" and "../x" are refused.
fn parse_date(text: &str, which: &str) -> Result<NaiveDate, AppError> {
    Some(text)
        .filter(|t| t.len() == 10)
        .and_then(|t| NaiveDate::parse_from_str(t, "%Y-%m-%d").ok())
        .ok_or_else(|| AppError::invalid(format!("The {which} date must be a real day in the form YYYY-MM-DD.")))
}

fn check_window(from: &str, to: &str) -> Result<(NaiveDate, NaiveDate), AppError> {
    let (from, to) = (parse_date(from, "start")?, parse_date(to, "end")?);
    if to < from {
        return Err(AppError::invalid("The end date can't be before the start date."));
    }
    Ok((from, to))
}

/// Writes `contents` to `<work>/<client>/Time/<from>_<to>.csv`, replacing a
/// file of that name, and returns the path. The file name comes from the two
/// checked dates, so nothing the screen sends reaches the path.
pub fn save_report_csv(
    connection: &Connection,
    work_dir: &Path,
    client_id: i64,
    from: &str,
    to: &str,
    contents: &str,
) -> Result<String, AppError> {
    let (from, to) = check_window(from, to)?;
    let name = client_name(connection, client_id)?;
    // The name was checked when the client was added. Checking it again keeps a
    // damaged row from pointing the file outside the Work folder.
    tracker::check_folder_name(&name)?;
    let folder = tracker::time_folder(work_dir, &name);
    fs::create_dir_all(&folder)
        .map_err(|e| AppError::storage(format!("Could not create the Time folder {}: {e}", folder.display())))?;
    let file = folder.join(format!("{}_{}.csv", from.format("%Y-%m-%d"), to.format("%Y-%m-%d")));
    fs::write(&file, contents).map_err(|e| AppError::storage(format!("Could not save {}: {e}", file.display())))?;
    Ok(file.display().to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db;
    use crate::error::ErrorKind;
    use crate::tracker::{add_activity, add_client, add_timeblock, Activity, Client, TimeblockInput};
    use tempfile::{tempdir, TempDir};

    struct Setup {
        root: TempDir,
        connection: Connection,
        acme: Client,
        design: Activity,
    }

    impl Setup {
        fn new() -> Self {
            let root = tempdir().unwrap();
            let mut connection = db::open_memory();
            let acme = add_client(&mut connection, &root.path().join("Work"), "Acme").unwrap();
            let design = add_activity(&mut connection, "Design").unwrap();
            Self { root, connection, acme, design }
        }

        fn work(&self) -> std::path::PathBuf {
            self.root.path().join("Work")
        }

        fn block(&mut self, client: i64, date: &str, start: &str, end: &str, description: &str) {
            add_timeblock(
                &mut self.connection,
                &TimeblockInput {
                    client_id: client,
                    activity_id: self.design.id,
                    date: date.into(),
                    start: start.into(),
                    end: end.into(),
                    description: description.into(),
                },
            )
            .unwrap();
        }

        fn entries(&self, from: &str, to: &str) -> Result<Vec<ReportEntry>, AppError> {
            report_entries(&self.connection, self.acme.id, from, to)
        }

        fn save(&self, from: &str, to: &str, contents: &str) -> Result<String, AppError> {
            save_report_csv(&self.connection, &self.work(), self.acme.id, from, to, contents)
        }
    }

    fn descriptions(entries: &[ReportEntry]) -> Vec<&str> {
        entries.iter().map(|e| e.description.as_str()).collect()
    }

    #[test]
    fn includes_both_ends_of_the_window_and_leaves_out_the_days_around_it() {
        let mut setup = Setup::new();
        let acme = setup.acme.id;
        setup.block(acme, "2026-09-30", "09:00", "10:00", "day before");
        setup.block(acme, "2026-10-01", "09:00", "10:00", "first day");
        setup.block(acme, "2026-10-10", "09:00", "10:00", "last day");
        setup.block(acme, "2026-10-11", "09:00", "10:00", "day after");

        let entries = setup.entries("2026-10-01", "2026-10-10").unwrap();

        assert_eq!(descriptions(&entries), ["first day", "last day"]);
    }

    #[test]
    fn returns_the_activity_name_and_the_times_as_typed() {
        let mut setup = Setup::new();
        let acme = setup.acme.id;
        setup.block(acme, "2026-10-05", "09:15", "11:45", "Wrote the brief");

        let entries = setup.entries("2026-10-01", "2026-10-31").unwrap();

        assert_eq!(
            entries,
            [ReportEntry {
                date: "2026-10-05".into(),
                start: "09:15".into(),
                end: "11:45".into(),
                activity: "Design".into(),
                description: "Wrote the brief".into(),
            }]
        );
    }

    #[test]
    fn leaves_out_the_timeblocks_of_other_clients() {
        let mut setup = Setup::new();
        let work = setup.work();
        let other = add_client(&mut setup.connection, &work, "Beta").unwrap();
        let acme = setup.acme.id;
        setup.block(acme, "2026-10-05", "09:00", "10:00", "Acme work");
        setup.block(other.id, "2026-10-05", "11:00", "12:00", "Beta work");

        assert_eq!(descriptions(&setup.entries("2026-10-01", "2026-10-31").unwrap()), ["Acme work"]);
    }

    #[test]
    fn lists_the_oldest_first_by_date_then_start_time() {
        let mut setup = Setup::new();
        let acme = setup.acme.id;
        setup.block(acme, "2026-10-09", "15:00", "16:00", "third");
        setup.block(acme, "2026-10-05", "13:00", "14:00", "second");
        setup.block(acme, "2026-10-05", "08:00", "09:00", "first");
        setup.block(acme, "2026-10-09", "16:30", "17:00", "fourth");

        assert_eq!(
            descriptions(&setup.entries("2026-10-01", "2026-10-31").unwrap()),
            ["first", "second", "third", "fourth"]
        );
    }

    #[test]
    fn a_window_of_one_day_is_allowed_and_an_empty_window_is_not_an_error() {
        let mut setup = Setup::new();
        let acme = setup.acme.id;
        setup.block(acme, "2026-10-05", "09:00", "10:00", "only");

        assert_eq!(descriptions(&setup.entries("2026-10-05", "2026-10-05").unwrap()), ["only"]);
        assert!(setup.entries("2026-11-01", "2026-11-30").unwrap().is_empty());
    }

    #[test]
    fn refuses_an_end_date_before_the_start_date() {
        let setup = Setup::new();

        let error = setup.entries("2026-10-10", "2026-10-09").unwrap_err();

        assert_eq!(error.kind, ErrorKind::Invalid);
        assert!(error.message.contains("before"), "{}", error.message);
        assert_eq!(setup.save("2026-10-10", "2026-10-09", "x").unwrap_err().kind, ErrorKind::Invalid);
    }

    #[test]
    fn refuses_bad_dates() {
        let setup = Setup::new();

        for (from, to) in [
            ("2026-1-1", "2026-10-10"),
            ("2026-10-01", "2026-10-1"),
            ("../x", "2026-10-10"),
            ("2026-10-01", "../../etc"),
            ("", "2026-10-10"),
            ("2026-10-01", ""),
            ("2026-02-30", "2026-03-01"),
            ("2026-10-01 ", "2026-10-10"),
        ] {
            let error = setup.entries(from, to).unwrap_err();
            assert_eq!(error.kind, ErrorKind::Invalid, "{from:?} {to:?}");
            assert!(error.message.to_lowercase().contains("date"), "{}", error.message);
            assert_eq!(setup.save(from, to, "x").unwrap_err().kind, ErrorKind::Invalid, "{from:?} {to:?}");
        }
        // Nothing was written for any of them.
        assert_eq!(fs::read_dir(setup.work().join("Acme").join("Time")).unwrap().count(), 0);
    }

    #[test]
    fn an_unknown_client_is_an_error() {
        let setup = Setup::new();

        let entries = report_entries(&setup.connection, 999, "2026-10-01", "2026-10-31").unwrap_err();
        let save = save_report_csv(&setup.connection, &setup.work(), 999, "2026-10-01", "2026-10-31", "x").unwrap_err();

        assert_eq!((entries.kind, save.kind), (ErrorKind::Invalid, ErrorKind::Invalid));
        assert!(entries.message.contains("client"), "{}", entries.message);
    }

    #[test]
    fn saves_the_file_named_after_the_window_in_the_clients_time_folder() {
        let setup = Setup::new();

        let path = setup.save("2026-10-01", "2026-10-10", "Date,Start\n2026-10-05,09:00\n").unwrap();

        let expected = setup.work().join("Acme").join("Time").join("2026-10-01_2026-10-10.csv");
        assert_eq!(Path::new(&path), expected);
        assert_eq!(fs::read_to_string(expected).unwrap(), "Date,Start\n2026-10-05,09:00\n");
    }

    #[test]
    fn saving_again_replaces_the_file() {
        let setup = Setup::new();
        setup.save("2026-10-01", "2026-10-10", "first").unwrap();

        let path = setup.save("2026-10-01", "2026-10-10", "second").unwrap();

        assert_eq!(fs::read_to_string(path).unwrap(), "second");
        assert_eq!(fs::read_dir(setup.work().join("Acme").join("Time")).unwrap().count(), 1);
    }

    #[test]
    fn recreates_a_missing_time_folder() {
        let setup = Setup::new();
        fs::remove_dir_all(setup.work().join("Acme").join("Time")).unwrap();

        let path = setup.save("2026-10-01", "2026-10-10", "csv").unwrap();

        assert_eq!(fs::read_to_string(path).unwrap(), "csv");
    }

    #[test]
    fn keeps_the_other_files_in_the_time_folder() {
        let setup = Setup::new();
        let other = setup.work().join("Acme").join("Time").join("2026-09-01_2026-09-30.csv");
        fs::write(&other, "september").unwrap();

        setup.save("2026-10-01", "2026-10-10", "csv").unwrap();

        assert_eq!(fs::read_to_string(other).unwrap(), "september");
    }

    #[test]
    fn writes_a_client_name_that_is_a_folder_trick_nowhere() {
        let setup = Setup::new();
        let sentinel = setup.root.path().join("Time");
        fs::create_dir_all(&sentinel).unwrap();
        setup.connection.execute("INSERT INTO clients (id, name, name_key) VALUES (99, '..', '..')", []).unwrap();

        let error = save_report_csv(&setup.connection, &setup.work(), 99, "2026-10-01", "2026-10-10", "x").unwrap_err();

        assert_eq!(error.kind, ErrorKind::Invalid);
        assert_eq!(fs::read_dir(&sentinel).unwrap().count(), 0);
    }

    #[test]
    fn reports_a_save_failure_as_a_storage_error() {
        let setup = Setup::new();
        let time = setup.work().join("Acme").join("Time");
        fs::remove_dir_all(&time).unwrap();
        // A file where the folder should be, so the folder can't be made.
        fs::write(&time, "in the way").unwrap();

        let error = setup.save("2026-10-01", "2026-10-10", "csv").unwrap_err();

        assert_eq!(error.kind, ErrorKind::Storage);
    }

    #[test]
    fn a_database_failure_while_saving_a_csv_is_a_storage_error() {
        let work = tempdir().unwrap();
        let broken = Connection::open_in_memory().unwrap();

        let error = save_report_csv(&broken, work.path(), 1, "2026-10-01", "2026-10-10", "x").unwrap_err();

        assert_eq!(error.kind, ErrorKind::Storage);
    }

    #[test]
    fn a_database_failure_while_listing_entries_is_a_storage_error() {
        let broken = Connection::open_in_memory().unwrap();

        let error = report_entries(&broken, 1, "2026-10-01", "2026-10-10").unwrap_err();

        assert_eq!(error.kind, ErrorKind::Storage);
    }
}
