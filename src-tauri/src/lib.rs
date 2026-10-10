pub mod db;
pub mod paths;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_store::Builder::new().build())
        .setup(|app| {
            let paths = paths::resolve(&app.path().home_dir()?, &app.path().app_data_dir()?);
            // A database that won't open must not stop the app. The Database
            // keeps the error, and each command that needs it returns that.
            let database = db::Database::open(&paths.data_dir.join("knipmes.db"));
            app.manage(paths);
            app.manage(database);
            Ok(())
        });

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
