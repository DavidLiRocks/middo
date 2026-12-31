use reqwest::Client;
use serde::{Deserialize, Serialize};
use std::time::Duration;

pub mod activity;
pub mod github;
pub mod gitlab;
pub mod issues;
pub mod milestones;
pub mod moves;

#[derive(Deserialize, Serialize)]
struct Account {
    id: u64,
    login: String,
}

#[derive(Deserialize, Serialize)]
struct Repository {
    id: u64,
    full_name: String,
    #[serde(skip_deserializing, skip_serializing_if = "Option::is_none")]
    display_name: Option<String>,
    private: bool,
    archived: bool,
    description: Option<String>,
}

#[derive(Serialize)]
pub struct Discovery {
    #[serde(skip_serializing_if = "Option::is_none")]
    site: Option<String>,
    account: Account,
    repositories: Vec<Repository>,
}

impl Discovery {
    pub fn account_id(&self) -> u64 {
        self.account.id
    }

    fn new(account: Account, mut repositories: Vec<Repository>) -> Self {
        repositories.sort_by_key(|r| r.id);
        repositories.dedup_by_key(|r| r.id);
        repositories.sort_by_cached_key(|r| r.full_name.to_lowercase());
        Self {
            site: None,
            account,
            repositories,
        }
    }
}

fn client() -> Result<Client, &'static str> {
    Client::builder()
        .user_agent(concat!(env!("APP_NAME"), "/", env!("CARGO_PKG_VERSION")))
        .redirect(reqwest::redirect::Policy::none())
        .timeout(Duration::from_secs(20))
        .build()
        .map_err(|_| "Cannot initialize HTTPS.")
}
