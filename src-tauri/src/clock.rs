//! Today's date. The commands read it from here so that end-to-end runs can move
//! it. Only a `wdio` build has a command that sets it.

use chrono::{Local, NaiveDate};
use std::sync::{Mutex, MutexGuard, PoisonError};

/// The local date, unless a test run has set one.
#[derive(Default)]
pub struct Clock {
    set: Mutex<Option<NaiveDate>>,
}

impl Clock {
    pub fn today(&self) -> NaiveDate {
        let set = *self.set();
        set.unwrap_or_else(|| Local::now().date_naive())
    }

    /// Fixes the date `today` returns, or with `None` goes back to the real one.
    pub fn set_today(&self, date: Option<NaiveDate>) {
        *self.set() = date;
    }

    /// The set date. A panic while the lock was held can't leave a half-written
    /// `Option<NaiveDate>`, so a poisoned lock's value is still good.
    fn set(&self) -> MutexGuard<'_, Option<NaiveDate>> {
        self.set.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Arc;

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

        let before = Local::now().date_naive();
        clock.set_today(None);
        let today = clock.today();
        let after = Local::now().date_naive();

        assert!(today == before || today == after);
    }

    #[test]
    fn a_lock_poisoned_by_a_panic_does_not_stop_the_date_being_set() {
        let clock = Arc::new(Clock::default());
        let poisoner = Arc::clone(&clock);
        let _ = std::thread::spawn(move || {
            let _guard = poisoner.set.lock().unwrap();
            panic!("poisons the lock on purpose");
        })
        .join();

        clock.set_today(Some(day("2026-10-12")));

        assert_eq!(clock.today(), day("2026-10-12"));
    }
}
