use super::{client, github, gitlab, moves};
use crate::{connection::Access, domain::Issue};
use reqwest::{Client, Method, StatusCode};
use serde::Deserialize;
use serde_json::{json, Value};

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Details {
    pub title: String,
    pub body: String,
    pub labels: Vec<String>,
    pub assignees: Vec<String>,
}

fn same(left: &[String], right: &[String]) -> bool {
    let normalized = |values: &[String]| {
        let mut out: Vec<_> = values.iter().map(|s| s.to_lowercase()).collect();
        out.sort();
        out
    };
    normalized(left) == normalized(right)
}

impl Details {
    pub fn matches(&self, issue: &Issue) -> bool {
        self.title == issue.title
            && self.body == issue.body
            && same(
                &self.labels,
                &issue
                    .labels
                    .iter()
                    .map(|l| l.name.clone())
                    .collect::<Vec<_>>(),
            )
            && same(&self.assignees, &issue.assignees)
    }

    fn payload(&self, issue: &Issue, gitlab: bool) -> Result<Value, &'static str> {
        let mut data = json!({});
        if self.title != issue.title {
            if self.title.trim().is_empty() || self.title.contains(['\r', '\n']) {
                return Err("Enter a single-line title.");
            }
            data["title"] = json!(self.title);
        }
        if self.body != issue.body {
            data[if gitlab { "description" } else { "body" }] = json!(self.body);
        }
        if !same(
            &self.labels,
            &issue
                .labels
                .iter()
                .map(|l| l.name.clone())
                .collect::<Vec<_>>(),
        ) {
            if self.labels.iter().any(|s| {
                s.trim().is_empty() || s.contains(['\r', '\n']) || (gitlab && s.contains(','))
            }) {
                return Err("Check label names. GitLab labels cannot contain commas.");
            }
            data["labels"] = if gitlab {
                json!(self.labels.join(","))
            } else {
                json!(self.labels)
            };
        }
        if !same(&self.assignees, &issue.assignees) {
            if self.assignees.len() > 100
                || self.assignees.iter().any(|s| {
                    s.is_empty()
                        || !s
                            .bytes()
                            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.'))
                })
            {
                return Err("Enter valid assignee usernames.");
            }
            data["assignees"] = json!(self.assignees);
        }
        if data == json!({}) {
            return Err("No changes to save.");
        }
        Ok(data)
    }
}

const UNKNOWN: &str = "Could not confirm the change. Refresh before trying again.";
const PARTIAL: &str =
    "The provider did not confirm every field. Refresh and check your permissions.";

pub struct Repository<'a> {
    pub access: &'a Access,
    pub client: Client,
    pub remote: i64,
    pub name: &'a str,
}

impl<'a> Repository<'a> {
    pub fn new(access: &'a Access, remote: i64, name: &'a str) -> Result<Self, &'static str> {
        Ok(Self {
            access,
            remote,
            name,
            client: client()?,
        })
    }

    fn project(&self) -> Option<i64> {
        matches!(self.access, Access::Gitlab(..)).then_some(self.remote)
    }

    pub async fn writable(&self) -> Result<(), &'static str> {
        if let Access::Gitlab(site, token) = self.access {
            let info = gitlab::get(&self.client, token, site.api("personal_access_tokens/self"))
                .await?
                .json()
                .await
                .map_err(|_| "Cannot verify GitLab access.")?;
            if !moves::gitlab_can_write(&info) {
                return Err("GitLab writes require a token with the api scope.");
            }
        }
        Ok(())
    }

    pub async fn get(&self, path: &str) -> Result<Value, &'static str> {
        let response = match self.access {
            Access::Github(token) => {
                github::get(&self.client, token, &format!("repos/{}/{path}", self.name)).await?
            }
            Access::Gitlab(site, token) => {
                gitlab::get(
                    &self.client,
                    token,
                    site.api(&format!("projects/{}/{path}", self.remote)),
                )
                .await?
            }
        };
        response
            .json()
            .await
            .map_err(|_| "Cannot verify current data. Refresh the project.")
    }

    pub async fn send(
        &self,
        method: Method,
        path: &str,
        data: &Value,
    ) -> Result<Value, &'static str> {
        let req = match self.access {
            Access::Github(token) => self
                .client
                .request(
                    method,
                    format!("https://api.github.com/repos/{}/{path}", self.name),
                )
                .bearer_auth(token),
            Access::Gitlab(site, token) => self
                .client
                .request(
                    method,
                    site.api(&format!("projects/{}/{path}", self.remote)),
                )
                .header("PRIVATE-TOKEN", gitlab::credential(token)?),
        };
        let response = req.json(data).send().await.map_err(|_| UNKNOWN)?;
        match response.status() {
            StatusCode::OK | StatusCode::CREATED => response.json().await.map_err(|_| UNKNOWN),
            StatusCode::FORBIDDEN | StatusCode::UNAUTHORIZED => {
                Err("Access denied. Check your account and write permissions.")
            }
            StatusCode::CONFLICT | StatusCode::NOT_FOUND => {
                Err("The item changed or is unavailable. Refresh the project.")
            }
            StatusCode::BAD_REQUEST | StatusCode::UNPROCESSABLE_ENTITY => {
                Err("The provider rejected these fields. Check the values and permissions.")
            }
            StatusCode::TOO_MANY_REQUESTS => Err("Rate limit reached. Try again later."),
            _ => Err(UNKNOWN),
        }
    }

    async fn resolve_assignees(
        &self,
        data: &mut Value,
        details: &Details,
    ) -> Result<(), &'static str> {
        if let Access::Gitlab(site, token) = self.access {
            if data.get("assignees").is_none() {
                return Ok(());
            }
            let mut ids = Vec::new();
            for login in &details.assignees {
                let users: Vec<Value> = gitlab::get(
                    &self.client,
                    token,
                    site.api(&format!("users?username={login}")),
                )
                .await?
                .json()
                .await
                .map_err(|_| "Cannot resolve GitLab assignees.")?;
                let id = users
                    .iter()
                    .find(|u| {
                        u["username"]
                            .as_str()
                            .is_some_and(|s| s.eq_ignore_ascii_case(login))
                    })
                    .and_then(|u| u["id"].as_i64())
                    .filter(|id| *id > 0)
                    .ok_or("GitLab username not found.")?;
                ids.push(id);
            }
            data.as_object_mut().unwrap().remove("assignees");
            data["assignee_ids"] = json!(ids);
        }
        Ok(())
    }

    pub async fn edit(&self, issue: &Issue, details: &Details) -> Result<(), &'static str> {
        let project = self.project();
        let mut data = details.payload(issue, project.is_some())?;
        self.writable().await?;
        self.resolve_assignees(&mut data, details).await?;
        let path = format!("issues/{}", issue.number);
        let before = self.get(&path).await?;
        moves::check_current(&before, issue, project)?;
        if project.is_some() && (data.get("title").is_some() || data.get("description").is_some()) {
            if let Some(version) = before["lock_version"].as_i64() {
                data["lock_version"] = json!(version);
            }
        }
        let value = self
            .send(
                if project.is_some() {
                    Method::PUT
                } else {
                    Method::PATCH
                },
                &path,
                &data,
            )
            .await?;
        if !moves::matches_issue(&value, issue, project, issue.milestone_id) {
            return Err(PARTIAL);
        }
        Ok(())
    }
}

#[test]
fn partial_edits_preserve_unspecified_fields_and_encode_removals() {
    let issue:Issue=serde_json::from_value(json!({"id":910,"number":7,"title":"Fix restore","body":"","author":"a","closed":false,"labels":[{"id":6,"name":"bug","color":"fff"}],"assignees":["casey"],"created":"a","updated":"b","url":"test"})).unwrap();
    let mut draft = Details {
        title: "Fix startup".into(),
        body: String::new(),
        labels: vec!["bug".into()],
        assignees: vec!["Casey".into()],
    };
    assert_eq!(
        draft.payload(&issue, false).unwrap(),
        json!({"title":"Fix startup"})
    );
    draft.title = issue.title.clone();
    draft.body = "Example".into();
    draft.labels.clear();
    draft.assignees.clear();
    assert_eq!(
        draft.payload(&issue, false).unwrap(),
        json!({"body":"Example","labels":[],"assignees":[]})
    );
    assert_eq!(
        draft.payload(&issue, true).unwrap(),
        json!({"description":"Example","labels":"","assignees":[]})
    );
    draft.assignees.push("other&admin=true".into());
    assert!(draft.payload(&issue, true).is_err());
}
