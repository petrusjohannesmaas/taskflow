//! Thin `#[tauri::command]` wrappers. The rules live in the modules they call,
//! so `cargo test` covers them without a window.

use crate::error::AppError;
use crate::secrets::{self, KeyStatus, SharedSecrets};
use crate::todoist::{self, Task, TaskInput, TodoistClient};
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

/// A client with the key as it is in the store right now.
async fn todoist_client(secrets: &State<'_, SharedSecrets>) -> Result<TodoistClient, AppError> {
    let store = secrets.inner().clone();
    off_thread(move || todoist::client_from(store.as_ref(), todoist::BASE_URL)).await
}

#[tauri::command]
pub async fn list_tasks(secrets: State<'_, SharedSecrets>) -> Result<Vec<Task>, AppError> {
    todoist_client(&secrets).await?.list_tasks().await
}

#[tauri::command]
pub async fn add_task(input: TaskInput, secrets: State<'_, SharedSecrets>) -> Result<Task, AppError> {
    todoist_client(&secrets).await?.add_task(&input).await
}

#[tauri::command]
pub async fn update_task(id: String, input: TaskInput, secrets: State<'_, SharedSecrets>) -> Result<Task, AppError> {
    todoist_client(&secrets).await?.update_task(&id, &input).await
}

#[tauri::command]
pub async fn complete_task(id: String, secrets: State<'_, SharedSecrets>) -> Result<(), AppError> {
    todoist_client(&secrets).await?.complete_task(&id).await
}

#[tauri::command]
pub async fn delete_task(id: String, secrets: State<'_, SharedSecrets>) -> Result<(), AppError> {
    todoist_client(&secrets).await?.delete_task(&id).await
}
