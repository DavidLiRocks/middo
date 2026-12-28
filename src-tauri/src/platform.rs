use crate::{providers::github, storage::DB, sync::Workspace};
use std::{path::Path, process::Command, sync::Mutex};
use tauri::State;

#[derive(serde::Serialize)]
pub struct Remote {
    name: String,
    matches: bool,
}
#[derive(serde::Serialize)]
pub struct Candidate {
    path: String,
    remotes: Vec<Remote>,
}

struct Selection {
    id: i64,
    generation: i64,
    path: String,
}
#[derive(Default)]
pub struct Picker(Mutex<Option<Selection>>);

const INVALID: &str = "Choose the root folder of an accessible, non-bare Git checkout.";
const MISSING: &str = "The project or folder link is unavailable.";
const CHANGED: &str = "The checkout or remote changed. Choose the folder again.";

fn inspect(path: &Path, name: &str) -> Result<Candidate, &'static str> {
    let root = path.canonicalize().map_err(|_| INVALID)?;
    let repo = git2::Repository::open(&root).map_err(|_| INVALID)?;
    if repo
        .workdir()
        .ok_or(INVALID)?
        .canonicalize()
        .map_err(|_| INVALID)?
        != root
    {
        return Err(INVALID);
    }
    let mut remotes = vec![];
    for remote in repo.remotes().map_err(|_| INVALID)?.iter().flatten() {
        let matches = repo
            .find_remote(remote)
            .ok()
            .and_then(|r| r.url().map(|url| github::remote_matches(url, name)))
            .unwrap_or(false);
        remotes.push(Remote {
            name: remote.to_owned(),
            matches,
        });
    }
    if remotes.is_empty() {
        return Err("This checkout has no Git remotes. Choose a repository with a GitHub remote.");
    }
    Ok(Candidate {
        path: root
            .to_str()
            .ok_or("This folder path cannot be displayed.")?
            .to_owned(),
        remotes,
    })
}

#[tauri::command]
pub async fn choose_directory(
    app: tauri::AppHandle,
    window: tauri::WebviewWindow,
    state: State<'_, Workspace>,
    picker: State<'_, Picker>,
    id: i64,
) -> Result<Option<Candidate>, &'static str> {
    *picker.0.lock().map_err(|_| INVALID)? = None;
    let (name, generation): (String, i64) =
        sqlx::query_as("SELECT name,generation FROM projects WHERE id=? AND host='github.com' AND position IS NOT NULL")
            .bind(id)
            .fetch_optional(state.pool(&app).await?)
            .await
            .map_err(|_| DB)?
            .ok_or(MISSING)?;
    let Some(file) = rfd::AsyncFileDialog::new()
        .set_parent(&window)
        .set_can_create_directories(false)
        .set_title("Choose a local Git checkout")
        .pick_folder()
        .await
    else {
        return Ok(None);
    };
    let candidate = tauri::async_runtime::spawn_blocking(move || inspect(file.path(), &name))
        .await
        .map_err(|_| INVALID)??;
    *picker.0.lock().map_err(|_| INVALID)? = Some(Selection {
        id,
        generation,
        path: candidate.path.clone(),
    });
    Ok(Some(candidate))
}

fn validate(path: &str, remote: &str, name: &str) -> Result<(), &'static str> {
    let candidate = inspect(Path::new(path), name)?;
    if candidate.path != path
        || !candidate
            .remotes
            .iter()
            .any(|r| r.name == remote && r.matches)
    {
        return Err(CHANGED);
    }
    Ok(())
}

#[tauri::command]
pub async fn link_directory(
    app: tauri::AppHandle,
    state: State<'_, Workspace>,
    picker: State<'_, Picker>,
    id: i64,
    remote: String,
) -> Result<(), &'static str> {
    let selection = picker
        .0
        .lock()
        .map_err(|_| INVALID)?
        .take()
        .filter(|s| s.id == id)
        .ok_or(CHANGED)?;
    let pool = state.pool(&app).await?;
    store_link(pool, selection, remote).await
}

async fn store_link(
    pool: &sqlx::SqlitePool,
    selection: Selection,
    remote: String,
) -> Result<(), &'static str> {
    let id = selection.id;
    let name: String = sqlx::query_scalar(
        "SELECT name FROM projects WHERE id=? AND host='github.com' AND position IS NOT NULL AND generation=?",
    )
    .bind(id)
    .bind(selection.generation)
    .fetch_optional(pool)
    .await
    .map_err(|_| DB)?
    .ok_or(MISSING)?;
    let (selection, remote, name) = tauri::async_runtime::spawn_blocking(move || {
        validate(&selection.path, &remote, &name)?;
        Ok::<_, &'static str>((selection, remote, name))
    })
    .await
    .map_err(|_| INVALID)??;
    let saved = sqlx::query(
        "INSERT OR REPLACE INTO directory_links SELECT id,?,? FROM projects
 WHERE id=? AND position IS NOT NULL AND generation=? AND name=?",
    )
    .bind(selection.path)
    .bind(remote)
    .bind(id)
    .bind(selection.generation)
    .bind(name)
    .execute(pool)
    .await
    .map_err(|_| DB)?;
    if saved.rows_affected() != 1 {
        return Err(CHANGED);
    }
    Ok(())
}

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum LocalAction {
    Reveal,
    Terminal,
    Editor,
}

#[tauri::command]
pub async fn open_directory(
    app: tauri::AppHandle,
    state: State<'_, Workspace>,
    id: i64,
    action: LocalAction,
) -> Result<(), &'static str> {
    let (path,remote,name):(String,String,String)=sqlx::query_as(
 "SELECT path,remote,name FROM directory_links JOIN projects ON project=id WHERE id=? AND host='github.com' AND position IS NOT NULL",
 )
 .bind(id).fetch_optional(state.pool(&app).await?).await.map_err(|_|DB)?.ok_or(MISSING)?;
    tauri::async_runtime::spawn_blocking(move || {
        validate(&path, &remote, &name)?;
        launch(action, &path)
    })
    .await
    .map_err(|_| INVALID)?
}

fn launch(action: LocalAction, path: &str) -> Result<(), &'static str> {
    #[cfg(target_os = "macos")]
    let mut cmd = {
        let mut cmd = Command::new("/usr/bin/open");
        let app = match action {
            LocalAction::Reveal => "Finder",
            LocalAction::Terminal => "Terminal",
            LocalAction::Editor => "Visual Studio Code",
        };
        cmd.args(["-a", app, path]);
        cmd
    };
    #[cfg(target_os = "linux")]
    let mut cmd = match action {
        LocalAction::Reveal => {
            let mut c = Command::new("xdg-open");
            c.arg(path);
            c
        }
        LocalAction::Terminal => {
            let mut c = Command::new("x-terminal-emulator");
            c.current_dir(path);
            c
        }
        LocalAction::Editor => {
            let mut c = Command::new("code");
            c.arg(path);
            c
        }
    };
    #[cfg(target_os = "windows")]
    let mut cmd = match action {
        LocalAction::Reveal => {
            let mut c = Command::new("explorer.exe");
            c.arg(path);
            c
        }
        LocalAction::Terminal => {
            let mut c = Command::new("wt.exe");
            c.args(["-d", path]);
            c
        }
        LocalAction::Editor => {
            let mut c = Command::new("Code.exe");
            c.arg(path);
            c
        }
    };
    let error = "Could not open the folder. Check that the requested application is installed.";
    let mut child = cmd.spawn().map_err(|_| error)?;
    #[cfg(target_os = "macos")]
    if !child.wait().map_err(|_| error)?.success() {
        return Err(error);
    }
    #[cfg(not(target_os = "macos"))]
    std::thread::spawn(move || {
        let _ = child.wait();
    });
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{
        projects::{change, Change},
        storage,
    };

    #[test]
    fn checkout_validation_and_persistence() {
        tauri::async_runtime::block_on(async {
            let temp = tempfile::tempdir().unwrap();
            let root = temp.path().join("local project");
            std::fs::create_dir(&root).unwrap();
            let name = "northstar/tools";
            assert!(inspect(&root, name).is_err());
            {
                let repo = git2::Repository::init(&root).unwrap();
                assert!(inspect(&root, name).is_err());
                repo.remote("fork", "https://github.com/other/tools.git")
                    .unwrap();
                repo.remote("upstream", "git@github.com:Northstar/tools.git")
                    .unwrap();
            }
            let folder = inspect(&root, name).unwrap();
            assert_eq!(folder.remotes.len(), 2);
            assert!(validate(&folder.path, "fork", name).is_err());
            assert!(validate(&folder.path, "upstream", name).is_ok());
            let path = temp.path().join("settings.sqlite");
            let db = storage::open(&path).await.unwrap();
            let id = storage::add(&db, "github.com", 42, name).await.unwrap();
            let selection = || Selection {
                id,
                generation: 0,
                path: folder.path.clone(),
            };
            assert!(store_link(&db, selection(), "fork".into()).await.is_err());
            store_link(&db, selection(), "upstream".into())
                .await
                .unwrap();
            db.close().await;
            let db = storage::open(&path).await.unwrap();
            let saved = storage::projects(&db).await.unwrap().remove(0);
            assert_eq!(saved.remote.as_deref(), Some("upstream"));
            assert_eq!(saved.directory.as_ref(), Some(&folder.path));
            git2::Repository::open(&root)
                .unwrap()
                .remote_set_url("upstream", "https://github.com/other/tools")
                .unwrap();
            assert_eq!(validate(&folder.path, "upstream", name), Err(CHANGED));
            change(&db, id, Change::Unlink).await.unwrap();
            assert!(root.join(".git").exists());
            assert!(storage::projects(&db).await.unwrap()[0].directory.is_none());
            db.close().await;
        });
    }

    #[test]
    fn accepts_github_remotes_only() {
        for url in [
            "https://github.com/Org/Repo.git",
            "ssh://git@github.com/org/repo",
            "git@github.com:org/repo.git",
            "ssh://git@ssh.github.com:443/org/repo.git",
        ] {
            assert!(github::remote_matches(url, "org/repo"));
        }
        for url in [
            "https://github.com.example.org/org/repo",
            "https://github.com@other.invalid/org/repo.git",
            "file:///org/repo",
            "https://github.com/org/different",
        ] {
            assert!(!github::remote_matches(url, "org/repo"));
        }
    }
}
