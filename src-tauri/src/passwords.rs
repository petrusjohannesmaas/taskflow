//! The Passwords module's backend. It holds the one open vault and puts values
//! on the clipboard.

use std::sync::{Arc, Mutex, MutexGuard};

use serde::Serialize;
use tauri::{AppHandle, Runtime};
use tauri_plugin_clipboard_manager::ClipboardExt;

use crate::error::AppError;
use crate::totp::TotpCode;
use crate::vault::{EntrySummary, Field, Vault};

/// The open vault, shared with every command. It holds nothing until a file is
/// chosen, and stays locked until the master password is given.
#[derive(Clone, Default)]
pub struct SharedVault(Arc<Mutex<Option<Vault>>>);

/// What a screen needs to know before it can show anything.
#[derive(Serialize)]
pub struct VaultStatus {
    /// The open file, or empty when none is open.
    pub path: String,
    pub unlocked: bool,
}

impl SharedVault {
    pub fn status(&self) -> VaultStatus {
        let vault = self.lock();

        VaultStatus {
            path: vault.as_ref().map(|v| v.path().display().to_string()).unwrap_or_default(),
            unlocked: vault.as_ref().is_some_and(Vault::is_unlocked),
        }
    }

    /// Points at a file, replacing any vault that is open.
    pub fn open(&self, path: &str) -> Result<(), AppError> {
        *self.lock() = Some(Vault::open(path)?);

        Ok(())
    }

    /// Unlocks the vault and returns every entry.
    pub fn unlock(&self, password: &str) -> Result<Vec<EntrySummary>, AppError> {
        let mut guard = self.lock();
        let vault = guard.as_mut().ok_or_else(no_database)?;

        vault.unlock(password)?;

        vault.search("")
    }

    pub fn search(&self, query: &str) -> Result<Vec<EntrySummary>, AppError> {
        self.with(|vault| vault.search(query))
    }

    /// Makes an entry's current TOTP code and copies it. The code is returned
    /// too, so the screen can show how long it lasts.
    pub fn copy_totp<R: Runtime>(&self, app: &AppHandle<R>, id: &str) -> Result<TotpCode, AppError> {
        let code = self.with(|vault| vault.totp(id))?;

        copy(app, &code.code)?;

        Ok(code)
    }

    /// Copies an entry's username or password.
    pub fn copy<R: Runtime>(&self, app: &AppHandle<R>, id: &str, field: Field) -> Result<(), AppError> {
        let value = self.with(|vault| vault.field(id, field))?;

        copy(app, &value)
    }

    /// Drops the open vault. Only the end-to-end tests need this, to start a
    /// scenario with nothing open.
    #[cfg(feature = "wdio")]
    pub fn close(&self) {
        *self.lock() = None;
    }

    fn with<T>(&self, read: impl FnOnce(&Vault) -> Result<T, AppError>) -> Result<T, AppError> {
        let guard = self.lock();

        read(guard.as_ref().ok_or_else(no_database)?)
    }

    fn lock(&self) -> MutexGuard<'_, Option<Vault>> {
        // A panic while the lock was held only loses the open vault, and the
        // user unlocks again anyway.
        self.0.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}

fn no_database() -> AppError {
    AppError::invalid("No database is open")
}

/// Puts text on the system clipboard.
pub fn copy<R: Runtime>(app: &AppHandle<R>, text: &str) -> Result<(), AppError> {
    app.clipboard()
        .write_text(text)
        .map_err(|e| AppError::storage(format!("Could not reach the clipboard: {e}")))
}

#[cfg(test)]
mod tests {
    use std::path::Path;

    use super::*;

    const FIXTURE: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../features/fixtures/passwords.kdbx");

    fn opened() -> SharedVault {
        let vault = SharedVault::default();
        vault.open(FIXTURE).unwrap();
        vault
    }

    #[test]
    fn nothing_is_open_at_first() {
        let status = SharedVault::default().status();

        assert_eq!(status.path, "");
        assert!(!status.unlocked);
    }

    #[test]
    fn calls_before_a_file_is_chosen_are_refused() {
        let vault = SharedVault::default();

        assert_eq!(vault.search("").unwrap_err(), AppError::invalid("No database is open"));
        assert_eq!(vault.unlock("x").unwrap_err(), AppError::invalid("No database is open"));
    }

    #[test]
    fn opening_a_file_shows_its_path_and_stays_locked() {
        let vault = opened();
        let status = vault.status();

        assert!(Path::new(&status.path).ends_with("passwords.kdbx"));
        assert!(!status.unlocked);
    }

    #[test]
    fn unlocking_returns_every_entry_and_unlocks() {
        let vault = opened();

        assert_eq!(vault.unlock("fixture-password").unwrap().len(), 7);
        assert!(vault.status().unlocked);
    }

    #[test]
    fn a_wrong_master_password_keeps_the_vault_locked() {
        let vault = opened();

        assert_eq!(vault.unlock("wrong").unwrap_err(), AppError::invalid("Wrong master password"));
        assert!(!vault.status().unlocked);
    }

    #[test]
    fn choosing_another_file_replaces_an_unlocked_vault_with_a_locked_one() {
        let vault = opened();
        vault.unlock("fixture-password").unwrap();

        vault.open(FIXTURE).unwrap();

        assert!(!vault.status().unlocked);
    }

    #[test]
    fn a_file_that_cannot_be_read_leaves_the_open_vault_alone() {
        let vault = opened();

        assert!(vault.open("/nonexistent/passwords.kdbx").is_err());
        assert!(Path::new(&vault.status().path).ends_with("passwords.kdbx"));
    }
}
