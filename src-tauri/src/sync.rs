use crate::{
    connection,
    domain::CachedProject,
    providers::github,
    storage::{self, Project, DB},
};
use sqlx::SqlitePool;
use std::collections::HashMap;
use tauri::{Manager, State};
use tokio::sync::{Mutex, OnceCell, Semaphore};

#[derive(Default)]
pub struct Workspace {
    db: OnceCell<SqlitePool>,
    locks: Mutex<HashMap<i64, std::sync::Arc<Mutex<()>>>>,
}
static NETWORK: Semaphore = Semaphore::const_new(2);

impl Workspace {
    pub async fn pool(&self, app: &tauri::AppHandle) -> Result<&SqlitePool, &'static str> {
        self.db
            .get_or_try_init(|| async {
                let dir = app.path().app_data_dir().map_err(|_| DB)?;
                std::fs::create_dir_all(&dir).map_err(|_| DB)?;
                storage::open(&dir.join("middo.sqlite3")).await
            })
            .await
    }
}

#[tauri::command]
pub async fn list_projects(
    app: tauri::AppHandle,
    state: State<'_, Workspace>,
) -> Result<Vec<Project>, &'static str> {
    storage::projects(state.pool(&app).await?)
        .await
        .map_err(|_| DB)
}

#[tauri::command]
pub async fn add_project(
    app: tauri::AppHandle,
    state: State<'_, Workspace>,
    remote: i64,
) -> Result<i64, &'static str> {
    let _guard = connection::LOCK.read().await;
    let name = github::repository(&connection::token().await?, remote).await?;
    storage::add(state.pool(&app).await?, remote, &name)
        .await
        .map_err(|_| DB)
}

#[tauri::command]
pub async fn cached_project(
    app: tauri::AppHandle,
    state: State<'_, Workspace>,
    id: i64,
) -> Result<CachedProject, &'static str> {
    storage::cached(state.pool(&app).await?, id)
        .await
        .map_err(|_| DB)
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub enum SyncResult {
    Synced,
    Disconnected,
}

#[tauri::command]
pub async fn sync_project(
    app: tauri::AppHandle,
    state: State<'_, Workspace>,
    id: i64,
    manual: bool,
) -> Result<SyncResult, &'static str> {
    let lock = state.locks.lock().await.entry(id).or_default().clone();
    let _guard = lock
        .try_lock()
        .map_err(|_| "Refresh already in progress.")?;
    let _permit = NETWORK
        .acquire()
        .await
        .map_err(|_| "Refresh unavailable.")?;
    let pool = state.pool(&app).await?;
    let p = storage::sync_target(pool, id)
        .await
        .map_err(|_| DB)?
        .ok_or("Project not found.")?;
    let _credential = connection::LOCK.read().await;
    let Some(token) = connection::saved_token().await? else {
        return Ok(SyncResult::Disconnected);
    };
    let started = time::OffsetDateTime::now_utc().unix_timestamp();
    let full = manual
        || p.cursor.is_none()
        || p.full_at
            .is_none_or(|t| started - t >= 86400 || t > started);
    let name = github::repository(&token, p.remote_id).await?;
    let data = github::changes(&token, &name, if full { None } else { p.cursor }).await?;
    storage::save(pool, id, &name, &data, started, full, p.generation)
        .await
        .map_err(|_| DB)?;
    Ok(SyncResult::Synced)
}

#[tauri::command]
pub async fn set_issue_read(
    app: tauri::AppHandle,
    state: State<'_, Workspace>,
    project: i64,
    issue: i64,
    revision: String,
    read: bool,
) -> Result<(), &'static str> {
    if storage::set_read(state.pool(&app).await?, project, issue, &revision, read)
        .await
        .map_err(|_| DB)?
    {
        Ok(())
    } else {
        Err("The issue changed during refresh. Check the latest version and try again.")
    }
}
