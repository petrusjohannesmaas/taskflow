pub mod clock;
pub mod commands;
pub mod db;
pub mod error;
pub mod images;
pub mod migration;
pub mod paths;
pub mod reports;
pub mod routines;
pub mod secrets;
pub mod todoist;
pub mod timer;
pub mod tracker;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_store::Builder::new().build())
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let paths = paths::resolve(&app.path().home_dir()?, &app.path().app_data_dir()?);
            // Before the database opens, because opening it would create the
            // file the copy looks for. A copy that fails stops the app, since
            // carrying on would open a fresh empty database over data the
            // owner still has in the Knipmes folder.
            migration::copy_into_new_folder(&paths).map_err(std::io::Error::other)?;
            // A database that won't open must not stop the app. The Database
            // keeps the error, and each command that needs it returns that.
            let database = db::Database::open(&paths.data_dir.join("taskflow.db"));
            app.manage(secrets::open_store(&paths));
            app.manage(paths);
            app.manage(clock::Clock::default());
            app.manage(database);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::todoist_key_status,
            commands::save_todoist_key,
            commands::remove_todoist_key,
            commands::prepare_profile_image_file,
            commands::set_profile_image,
            commands::read_profile_thumb,
            commands::remove_profile_image,
            commands::list_tasks,
            commands::add_task,
            commands::update_task,
            commands::complete_task,
            commands::delete_task,
            commands::list_clients,
            commands::add_client,
            commands::delete_client,
            commands::list_activities,
            commands::add_activity,
            commands::delete_activity,
            commands::list_timeblocks,
            commands::add_timeblock,
            commands::update_timeblock,
            commands::delete_timeblock,
            commands::timer_state,
            commands::start_timer,
            commands::pause_timer,
            commands::stop_timer,
            commands::update_timer,
            commands::report_entries,
            commands::save_report_csv,
            commands::routine_day,
            commands::set_routine_state,
            commands::add_routine_item,
            commands::edit_routine_item,
            commands::remove_routine_item,
            #[cfg(feature = "wdio")]
            commands::e2e_set_today,
            #[cfg(feature = "wdio")]
            commands::e2e_reset_routines,
        ]);

    // Only the e2e builds enable the `wdio` feature, so a normal build has no
    // WebDriver server to reach.
    #[cfg(feature = "wdio")]
    let builder = builder
        .plugin(tauri_plugin_wdio::init())
        .plugin(tauri_plugin_wdio_webdriver::init());

    builder
        .run(tauri::generate_context!())
        .expect("error while building tauri application");
}
