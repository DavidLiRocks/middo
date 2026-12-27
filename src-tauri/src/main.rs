#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod connection;
mod domain;
mod platform;
mod projects;
mod providers;
mod storage;
mod sync;

#[derive(serde::Serialize)]
struct AppInfo {
    version: &'static str,
    platform: &'static str,
}

#[tauri::command]
fn app_info() -> AppInfo {
    AppInfo {
        version: env!("CARGO_PKG_VERSION"),
        platform: std::env::consts::OS,
    }
}

fn main() {
    tauri::Builder::default()
        .manage(sync::Workspace::default())
        .manage(platform::Picker::default())
        .invoke_handler(tauri::generate_handler![
            app_info,
            sync::list_projects,
            projects::change_project,
            platform::choose_directory,
            platform::link_directory,
            platform::open_directory,
            sync::add_project,
            sync::cached_project,
            sync::set_issue_read,
            sync::sync_project,
            connection::github_connect,
            connection::github_discover,
            connection::github_disconnect
        ])
        .run(tauri::generate_context!())
        .expect("Middo failed to start");
}

#[test]
fn reports_build_metadata() {
    assert_eq!(app_info().version, env!("CARGO_PKG_VERSION"));
    assert!(!app_info().platform.is_empty());
}
