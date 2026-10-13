//! The Passwords module's backend. It holds the one open vault and puts values
//! on the clipboard, so the rules live outside the command layer.

use std::sync::{Arc, Mutex, MutexGuard};

use serde::Serialize;
use tauri::{AppHandle, Runtime};
use tauri_plugin_clipboard_manager::ClipboardExt;

use crate::error::AppError;
use crate::totp::TotpCode;
use crate::vault::{self, EntrySummary, Field, Vault};

/// The open vault, shared with every command. It stays locked until a master
/// password is given, and holds nothing until a file is chosen.
#[derive(Clone, Default)]
pub struct SharedVault(Arc<Mutex<Option<Vault>>>);

/// What the screens need to know before they can show anything.
#[derive(Serialize)]
pub struct VaultStatus {
    /// The file the vault was opened from, empty when none is open.
    pub path: String,
    pub unlocked: bool,
}

impl SharedVault {
    pub fn status(&self) -> VaultStatus {
        let vault = self.lock();

        VaultStatus {
            path: vault.as_ref().map(|v| v.path().display().to_string()).unwrap_or_default(),
            unlocked: vault.as_ref().is_some_and(|v| v.is_unlocked()),
        }
    }

    /// Points the module at a file, replacing any vault already open.
    pub fn open(&self, path: &str) -> Result<(), AppError> {
        let vault = Vault::open(path).map_err(map)?;

        *self.lock() = Some(vault);

        Ok(())
    }

    pub fn unlock(&self, password: &str) -> Result<Vec<EntrySummary>, AppError> {
        self.with_mut(|vault| {
            vault.unlock(password).map_err(map)?;

            vault.search("").map_err(map)
        })
    }

    pub fn search(&self, query: &str) -> Result<Vec<EntrySummary>, AppError> {
        self.with(|vault| vault.search(query).map_err(map))
    }

    pub fn copy(&self, app: &AppHandle, id: &str, field: Field) -> Result<(), AppError> {
        self.with(|vault| copy_field(vault, app, id, field).map_err(map))
    }

    pub fn totp(&self, id: &str) -> Result<TotpCode, AppError> {
        self.with(|vault| vault.totp(id).map_err(map))
    }

    /// Runs `read` against the open vault. A locked vault is an error, since no
    /// screen asks for anything before unlocking.
    fn with<T>(&self, read: impl FnOnce(&Vault) -> Result<T, AppError>) -> Result<T, AppError> {
        let guard = self.lock();

        let vault = guard.as_ref().ok_or_else(|| AppError::invalid("No database is open"))?;

        read(vault)
    }

    /// The same, for the calls that change the vault, such as unlocking.
    fn with_mut<T>(&self, read: impl FnOnce(&mut Vault) -> Result<T, AppError>) -> Result<T, AppError> {
        let mut guard = self.lock();

        let vault = guard.as_mut().ok_or_else(|| AppError::invalid("No database is open"))?;

        read(vault)
    }

    fn lock(&self) -> MutexGuard<'_, Option<Vault>> {
        // A panic while the vault was held would only mean it is dropped, and
        // the user unlocks again anyway.
        self.0.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}

/// A bad password or an unknown entry is the caller's mistake. Anything else
/// is the file, the disk or the clipboard.
fn map(e: vault::Error) -> AppError {
    match e {
        vault::Error::WrongPassword
        | vault::Error::Locked
        | vault::Error::NoSuchEntry(_)
        | vault::Error::EmptyField { .. }
        | vault::Error::NoTotp(_) => AppError::invalid(e.to_string()),
        _ => AppError::storage(e.to_string()),
    }
}

/// Puts a value on the system clipboard.
pub fn copy<R: Runtime>(app: &AppHandle<R>, text: &str) -> vault::Result<()> {
    app.clipboard()
        .write_text(text.to_string())
        .map_err(|e| vault::Error::Clipboard(e.to_string()))
}

/// Reads a username or password from the vault and copies it.
pub fn copy_field<R: Runtime>(vault: &Vault, app: &AppHandle<R>, id: &str, field: Field) -> vault::Result<()> {
    copy(app, &vault.field(id, field)?)
}

/// Reads an entry's TOTP settings, generates the code and copies it. The code
/// is returned as well, so the caller can show how long it lasts.
pub fn copy_totp<R: Runtime>(vault: &Vault, app: &AppHandle<R>, id: &str) -> vault::Result<TotpCode> {
    let code = vault.totp(id)?;
    copy(app, &code.code)?;

    Ok(code)
}