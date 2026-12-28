#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod connection;
mod domain;
mod platform;
mod projects;
mod providers;
mod storage;
mod sync;

const APP_NAME: &str = env!("APP_NAME");

#[derive(Clone, Copy, Debug, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
enum Profile {
    Sample,
    LiveDev,
    Release,
}

impl Profile {
    fn select(dev_server: bool, debug: bool, live: bool) -> Self {
        match (dev_server, debug, live) {
            (true, _, true) => Self::LiveDev,
            (true, _, _) | (_, true, _) => Self::Sample,
            _ => Self::Release,
        }
    }

    fn namespace(self) -> Option<&'static str> {
        match self {
            Self::Sample => None,
            Self::LiveDev => Some("app.middo.desktop.dev"),
            Self::Release => Some("app.middo.desktop"),
        }
    }
}

// `tauri dev --release` still serves development content. Only a packaged
// release can use the original workspace. No webview command can change modes.
static PROFILE: std::sync::LazyLock<Profile> = std::sync::LazyLock::new(|| {
    Profile::select(
        tauri::is_dev(),
        cfg!(debug_assertions),
        std::env::args_os().any(|arg| arg == "--live-dev"),
    )
});

#[derive(serde::Serialize)]
struct AppInfo {
    version: &'static str,
    platform: &'static str,
    profile: Profile,
}

#[tauri::command]
fn app_info() -> AppInfo {
    AppInfo {
        version: env!("CARGO_PKG_VERSION"),
        platform: std::env::consts::OS,
        profile: *PROFILE,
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
    let builder = if let Some(namespace) = PROFILE.namespace() {
        // Tauri uses this identifier for app_data_dir(), including SQLite.
        context.config_mut().identifier = namespace.into();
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
    } else {
        context.config_mut().identifier = "app.middo.desktop.sample".into();
        builder.invoke_handler(tauri::generate_handler![app_info])
    };
    builder
        .run(context)
        .expect(concat!(env!("APP_NAME"), " failed to start"));
}

#[test]
fn reports_build_metadata() {
    assert_eq!(app_info().version, env!("CARGO_PKG_VERSION"));
    assert!(!app_info().platform.is_empty());
}

#[test]
fn only_an_explicit_live_dev_launch_gets_an_isolated_workspace() {
    for debug in [true, false] {
        assert_eq!(Profile::select(true, debug, false).namespace(), None);
        let live = Profile::select(true, debug, true);
        assert_eq!(live.namespace(), Some("app.middo.desktop.dev"));
        assert_eq!(serde_json::json!(live), "liveDev");
    }
    for live in [true, false] {
        assert_eq!(Profile::select(false, true, live).namespace(), None);
        let release = Profile::select(false, false, live);
        let config: serde_json::Value =
            serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        assert_eq!(release.namespace(), config["identifier"].as_str());
        assert_eq!(release.namespace(), Some("app.middo.desktop"));
    }
}
