//! Today's date. The commands read it from here so that end-to-end runs can move
//! it. Only a `wdio` build has a command that sets it.

use chrono::{Local, NaiveDate};
use std::sync::Mutex;

/// The local date, unless a test run has set one.
#[derive(Default)]
pub struct Clock {
    set: Mutex<Option<NaiveDate>>,
}

impl Clock {
    pub fn today(&self) -> NaiveDate {
        let set = self.set.lock().map(|date| *date).unwrap_or(None);
        set.unwrap_or_else(|| Local::now().date_naive())
    }

    /// Fixes the date `today` returns, or with `None` goes back to the real one.
    pub fn set_today(&self, date: Option<NaiveDate>) {
        if let Ok(mut set) = self.set.lock() {
            *set = date;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn day(text: &str) -> NaiveDate {
        NaiveDate::parse_from_str(text, "%Y-%m-%d").unwrap()
    }

    #[test]
    fn uses_the_local_date_when_none_is_set() {
        let before = Local::now().date_naive();
        let today = Clock::default().today();
        let after = Local::now().date_naive();

        assert!(today == before || today == after);
    }

    #[test]
    fn returns_the_date_that_was_set() {
        let clock = Clock::default();

        clock.set_today(Some(day("2026-10-12")));

        assert_eq!(clock.today(), day("2026-10-12"));
    }

    #[test]
    fn goes_back_to_the_real_date_when_the_set_date_is_cleared() {
        let clock = Clock::default();
        clock.set_today(Some(day("2031-01-01")));

        clock.set_today(None);

        assert_ne!(clock.today(), day("2031-01-01"));
    }
}
