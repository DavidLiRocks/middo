use crate::providers::github::{discover, Discovery};
use keyring::{Entry, Error};
use tokio::sync::RwLock;

pub static LOCK: RwLock<()> = RwLock::const_new(());
const STORAGE: &str = "OS credential storage unavailable. Unlock your keyring and retry.";

async fn keyring<T: Send + 'static>(
    action: impl FnOnce(Entry) -> keyring::Result<T> + Send + 'static,
) -> Result<T, &'static str> {
    tauri::async_runtime::spawn_blocking(move || {
        let entry = Entry::new("app.middo.desktop", "github.com")?;
        action(entry)
    })
    .await
    .map_err(|_| STORAGE)?
    .map_err(|_| STORAGE)
}

fn optional<T>(result: keyring::Result<T>) -> keyring::Result<Option<T>> {
    match result {
        Err(Error::NoEntry) => Ok(None),
        other => other.map(Some),
    }
}

pub async fn saved_token() -> Result<Option<String>, &'static str> {
    keyring(|e| optional(e.get_password())).await
}

pub async fn token() -> Result<String, &'static str> {
    saved_token()
        .await?
        .ok_or("Connect GitHub to refresh this project.")
}

#[tauri::command]
pub async fn github_discover() -> Result<Option<Discovery>, &'static str> {
    let _guard = LOCK.write().await;
    match saved_token().await? {
        Some(token) => discover(&token).await.map(Some),
        None => Ok(None),
    }
}

#[tauri::command]
pub async fn github_connect(token: String) -> Result<Discovery, &'static str> {
    let _guard = LOCK.write().await;
    if token.trim().is_empty()
        || token.len() > 1024
        || !token.trim().bytes().all(|b| b.is_ascii_graphic())
    {
        return Err("Enter a GitHub personal access token.");
    }
    let result = discover(token.trim()).await?;
    keyring(move |e| e.set_password(token.trim())).await?;
    Ok(result)
}

#[tauri::command]
pub async fn github_disconnect() -> Result<(), &'static str> {
    let _guard = LOCK.write().await;
    keyring(|e| optional(e.delete_credential())).await?;
    Ok(())
}

#[test]
fn missing_credential_is_distinct_from_unavailable_storage() {
    assert!(optional::<String>(Err(Error::NoEntry)).unwrap().is_none());
    assert!(optional::<String>(Err(Error::BadEncoding(vec![]))).is_err());
}

#[test]
#[ignore = "requires an unlocked OS keyring"]
fn native_round_trip() {
    let name = format!(
        "smoke-{}-{:?}",
        std::process::id(),
        std::time::SystemTime::now()
    );
    let entry = Entry::new("app.middo.desktop.tests", &name).unwrap();
    assert!(matches!(entry.get_password(), Err(Error::NoEntry)));
    entry.set_password("non-sensitive smoke check").unwrap();
    let read = entry.get_password();
    entry.delete_credential().unwrap();
    assert_eq!(read.unwrap(), "non-sensitive smoke check");
    assert!(matches!(entry.get_password(), Err(Error::NoEntry)));
}
