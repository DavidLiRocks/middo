#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod connection;
mod domain;
mod platform;
mod projects;
mod providers;
mod storage;
mod sync;

const APP_NAME: &str = env!("APP_NAME");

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

#[cfg(target_os = "macos")]
fn macos_menu(app: &tauri::AppHandle) -> tauri::Result<tauri::menu::Menu<tauri::Wry>> {
    use tauri::menu::{AboutMetadata, Menu, SubmenuBuilder};

    // The default macOS labels can use the executable name in unbundled builds.
    let menu = Menu::default(app)?;
    let about = AboutMetadata {
        name: Some(APP_NAME.into()),
        version: Some(app.package_info().version.to_string()),
        copyright: app.config().bundle.copyright.clone(),
        ..Default::default()
    };
    let app_menu = SubmenuBuilder::new(app, APP_NAME)
        .about_with_text(format!("About {APP_NAME}"), Some(about))
        .separator()
        .services()
        .separator()
        .hide_with_text(format!("Hide {APP_NAME}"))
        .hide_others()
        .separator()
        .quit_with_text(format!("Quit {APP_NAME}"))
        .build()?;
    menu.remove_at(0)?;
    menu.prepend(&app_menu)?;
    Ok(menu)
}

fn main() {
    let mut context = tauri::generate_context!();
    context.config_mut().app.windows[0].title = APP_NAME.into();
    let builder = tauri::Builder::default();
    #[cfg(target_os = "macos")]
    let builder = builder.menu(macos_menu);
    builder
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
            connection::retry_credentials,
            connection::provider_connect,
            connection::provider_discover,
            connection::provider_disconnect
        ])
        .run(context)
        .expect(concat!(env!("APP_NAME"), " failed to start"));
}

#[test]
fn reports_build_metadata() {
    assert_eq!(app_info().version, env!("CARGO_PKG_VERSION"));
    assert!(!app_info().platform.is_empty());
}
