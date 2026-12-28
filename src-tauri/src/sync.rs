use crate::{
    connection::{Access, Provider},
    domain::CachedProject,
    providers::{github, gitlab},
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

impl Access {
    async fn repository(&self, remote: i64) -> Result<String, &'static str> {
        match self {
            Self::Github(token) => github::repository(token, remote).await,
            Self::Gitlab(site, token) => gitlab::repository(site, token, remote).await,
        }
    }
}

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
    host: String,
    remote: i64,
) -> Result<i64, &'static str> {
    if remote <= 0 {
        return Err("Invalid project. Refresh the project list.");
    }
    let _permit = NETWORK
        .acquire()
        .await
        .map_err(|_| "Refresh unavailable.")?;
    let session = Provider::for_host(&host).lock().read().await;
    let access = session
        .project_access(&host)
        .await?
        .ok_or("Connection changed. Reconnect to the original site and retry.")?;
    let name = access.repository(remote).await?;
    storage::add(state.pool(&app).await?, &host, remote, &name)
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
    CredentialsUnavailable,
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
    let session = Provider::for_host(&p.host).lock().read().await;
    let access = match session.project_access(&p.host).await {
        Ok(Some(access)) => access,
        Ok(None) => return Ok(SyncResult::Disconnected),
        Err(_) => return Ok(SyncResult::CredentialsUnavailable),
    };
    let started = time::OffsetDateTime::now_utc().unix_timestamp();
    let full = manual
        || p.cursor.is_none()
        || p.full_at
            .is_none_or(|t| started - t >= 86400 || t > started);
    let name = access.repository(p.remote_id).await?;
    let cursor = if full { None } else { p.cursor };
    let data = match access {
        Access::Github(token) => github::changes(token, &name, cursor).await?,
        Access::Gitlab(site, token) => gitlab::changes(site, token, p.remote_id, cursor).await?,
    };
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
