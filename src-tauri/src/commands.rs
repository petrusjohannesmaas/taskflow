//! Thin `#[tauri::command]` wrappers. The rules live in the modules they call,
//! so `cargo test` covers them without a window.

use crate::error::AppError;
use crate::secrets::{self, KeyStatus, SharedSecrets};
use tauri::State;

/// Runs blocking work, such as a keyring call, off the async threads.
async fn off_thread<T: Send + 'static>(work: impl FnOnce() -> Result<T, AppError> + Send + 'static) -> Result<T, AppError> {
    tauri::async_runtime::spawn_blocking(work)
        .await
        .map_err(|e| AppError::storage(format!("A background task failed: {e}")))?
}

#[tauri::command]
pub async fn todoist_key_status(secrets: State<'_, SharedSecrets>) -> Result<KeyStatus, AppError> {
    let store = secrets.inner().clone();
    off_thread(move || secrets::key_status(store.as_ref())).await
}

#[tauri::command]
pub async fn save_todoist_key(key: String, secrets: State<'_, SharedSecrets>) -> Result<(), AppError> {
    let store = secrets.inner().clone();
    off_thread(move || secrets::save_key(store.as_ref(), &key)).await
}

#[tauri::command]
pub async fn remove_todoist_key(secrets: State<'_, SharedSecrets>) -> Result<(), AppError> {
    let store = secrets.inner().clone();
    off_thread(move || secrets::remove_key(store.as_ref())).await
}
