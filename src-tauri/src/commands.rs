//! Thin `#[tauri::command]` wrappers. The rules live in the modules they call,
//! so `cargo test` covers them without a window.

use crate::clock::Clock;
use crate::db::Database;
use crate::error::AppError;
use crate::images::{self, Crop, PreparedImage, StoredImage};
use crate::paths::Paths;
use crate::reports::{self, ReportEntry};
use crate::routines::{self, RoutineDay, RoutineState};
use crate::secrets::{self, KeyStatus, SharedSecrets};
use crate::todoist::{self, Task, TaskInput, TodoistClient};
use crate::timer::{self, TimerInput, TimerRun, TimerState, TimerUpdate};
use crate::tracker::{self, Activity, Client, Timeblock, TimeblockInput};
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

/// Reads a chosen profile picture, ready for the crop tool.
#[tauri::command]
pub async fn prepare_profile_image_file(path: String) -> Result<PreparedImage, AppError> {
    images::prepare_file(std::path::Path::new(&path))
}

/// Saves the cropped profile picture under its reserved id.
#[tauri::command]
pub async fn set_profile_image(data: String, crop: Crop, paths: State<'_, Paths>) -> Result<StoredImage, AppError> {
    images::store(&paths.images_dir(), images::PROFILE_IMAGE_ID, &data, crop)
}

/// The profile picture's 512 px thumbnail, or none when no picture is saved.
#[tauri::command]
pub async fn read_profile_thumb(paths: State<'_, Paths>) -> Result<Option<String>, AppError> {
    images::read_thumb(&paths.images_dir(), images::PROFILE_IMAGE_ID)
}

/// Removes the profile picture's original and thumbnail.
#[tauri::command]
pub async fn remove_profile_image(paths: State<'_, Paths>) -> Result<(), AppError> {
    images::delete(&paths.images_dir(), images::PROFILE_IMAGE_ID)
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

#[tauri::command]
pub async fn list_clients(database: State<'_, Database>) -> Result<Vec<Client>, AppError> {
    database.with(|connection| tracker::list_clients(connection))
}

#[tauri::command]
pub async fn add_client(
    name: String,
    database: State<'_, Database>,
    paths: State<'_, Paths>,
) -> Result<Client, AppError> {
    database.with(|connection| tracker::add_client(connection, &paths.work_dir, &name))
}

#[tauri::command]
pub async fn delete_client(id: i64, database: State<'_, Database>, paths: State<'_, Paths>) -> Result<(), AppError> {
    database.with(|connection| tracker::delete_client(connection, &paths.work_dir, id))
}

#[tauri::command]
pub async fn list_activities(database: State<'_, Database>) -> Result<Vec<Activity>, AppError> {
    database.with(|connection| tracker::list_activities(connection))
}

#[tauri::command]
pub async fn add_activity(name: String, database: State<'_, Database>) -> Result<Activity, AppError> {
    database.with(|connection| tracker::add_activity(connection, &name))
}

#[tauri::command]
pub async fn delete_activity(id: i64, database: State<'_, Database>) -> Result<(), AppError> {
    database.with(|connection| tracker::delete_activity(connection, id))
}

#[tauri::command]
pub async fn list_timeblocks(
    from: String,
    to: String,
    database: State<'_, Database>,
) -> Result<Vec<Timeblock>, AppError> {
    database.with(|connection| tracker::list_timeblocks(connection, &from, &to))
}

#[tauri::command]
pub async fn add_timeblock(input: TimeblockInput, database: State<'_, Database>) -> Result<Timeblock, AppError> {
    database.with(|connection| tracker::add_timeblock(connection, &input))
}

#[tauri::command]
pub async fn update_timeblock(
    id: i64,
    input: TimeblockInput,
    database: State<'_, Database>,
) -> Result<Timeblock, AppError> {
    database.with(|connection| tracker::update_timeblock(connection, id, &input))
}

#[tauri::command]
pub async fn delete_timeblock(id: i64, database: State<'_, Database>) -> Result<(), AppError> {
    database.with(|connection| tracker::delete_timeblock(connection, id))
}

/// Today and the timer, so one call answers for both the week and the run.
#[tauri::command]
pub async fn timer_state(database: State<'_, Database>, clock: State<'_, Clock>) -> Result<TimerState, AppError> {
    let now = clock.now();
    let today = clock.today();
    database.with(|connection| timer::state(connection, now, today))
}

#[tauri::command]
pub async fn start_timer(input: TimerInput, database: State<'_, Database>, clock: State<'_, Clock>) -> Result<TimerRun, AppError> {
    let now = clock.now();
    database.with(|connection| timer::start(connection, now, &input))
}

#[tauri::command]
pub async fn pause_timer(database: State<'_, Database>, clock: State<'_, Clock>) -> Result<TimerRun, AppError> {
    let now = clock.now();
    database.with(|connection| timer::pause(connection, now))
}

#[tauri::command]
pub async fn stop_timer(database: State<'_, Database>, clock: State<'_, Clock>) -> Result<Vec<Timeblock>, AppError> {
    let now = clock.now();
    database.with(|connection| timer::stop(connection, now))
}

#[tauri::command]
pub async fn update_timer(
    update: TimerUpdate,
    database: State<'_, Database>,
    clock: State<'_, Clock>,
) -> Result<TimerRun, AppError> {
    let now = clock.now();
    database.with(|connection| timer::update(connection, now, &update))
}

#[tauri::command]
pub async fn report_entries(
    client_id: i64,
    from: String,
    to: String,
    database: State<'_, Database>,
) -> Result<Vec<ReportEntry>, AppError> {
    database.with(|connection| reports::report_entries(connection, client_id, &from, &to))
}

#[tauri::command]
pub async fn save_report_csv(
    client_id: i64,
    from: String,
    to: String,
    contents: String,
    database: State<'_, Database>,
    paths: State<'_, Paths>,
) -> Result<String, AppError> {
    database.with(|connection| reports::save_report_csv(connection, &paths.work_dir, client_id, &from, &to, &contents))
}

#[tauri::command]
pub async fn routine_day(
    date: Option<String>,
    database: State<'_, Database>,
    clock: State<'_, Clock>,
) -> Result<RoutineDay, AppError> {
    database.with(|connection| routines::routine_day(connection, clock.today(), date.as_deref()))
}

#[tauri::command]
pub async fn set_routine_state(
    item_id: i64,
    date: String,
    state: RoutineState,
    database: State<'_, Database>,
) -> Result<(), AppError> {
    database.with(|connection| routines::set_routine_state(connection, item_id, &date, state))
}

#[tauri::command]
pub async fn add_routine_item(
    slot: String,
    title: String,
    icon: String,
    description: String,
    database: State<'_, Database>,
    clock: State<'_, Clock>,
) -> Result<(), AppError> {
    database.with(|connection| {
        routines::add_routine_item(connection, clock.today(), &slot, &title, &icon, &description)
    })
}

#[tauri::command]
pub async fn edit_routine_item(
    id: i64,
    title: String,
    icon: String,
    description: String,
    database: State<'_, Database>,
    clock: State<'_, Clock>,
) -> Result<(), AppError> {
    database.with(|connection| {
        routines::edit_routine_item(connection, clock.today(), id, &title, &icon, &description)
    })
}

#[tauri::command]
pub async fn remove_routine_item(
    id: i64,
    database: State<'_, Database>,
    clock: State<'_, Clock>,
) -> Result<(), AppError> {
    database.with(|connection| routines::remove_routine_item(connection, clock.today(), id))
}

/// Moves today's date, or with no date goes back to the real one. Only a
/// `wdio` build has this command.
#[cfg(feature = "wdio")]
#[tauri::command]
pub async fn e2e_set_today(date: Option<String>, clock: State<'_, Clock>) -> Result<(), AppError> {
    clock.set_today(date.map(|text| routines::parse_day(&text)).transpose()?);
    Ok(())
}

/// Deletes every routine item, title and state. Only a `wdio` build has this command.
#[cfg(feature = "wdio")]
#[tauri::command]
pub async fn e2e_reset_routines(database: State<'_, Database>) -> Result<(), AppError> {
    database.with(|connection| routines::clear(connection))
}
