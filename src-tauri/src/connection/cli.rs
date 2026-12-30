use super::{gitlab::Site, valid_token};
use std::{
    path::PathBuf,
    process::{Command, Stdio},
};

const UNAVAILABLE: &str =
    "No CLI login available for this site. Check your CLI installation and login, or enter a token.";
const ROOT_ONLY: &str =
    "GitLab CLI requires an HTTPS hostname without a port or installation path. Use a token for this site.";

fn gitlab_host(site: &Site) -> Result<&str, &'static str> {
    let host = site.as_str().strip_prefix("https://").ok_or(ROOT_ONLY)?;
    if host.starts_with('-')
        || !host
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'-'))
    {
        return Err(ROOT_ONLY);
    }
    Ok(host)
}

fn credential(success: bool, stdout: Vec<u8>) -> Result<String, &'static str> {
    let token = String::from_utf8(stdout).map_err(|_| UNAVAILABLE)?;
    if !success || !valid_token(token.trim_end_matches(['\r', '\n'])) {
        return Err(UNAVAILABLE);
    }
    Ok(token)
}

pub async fn token(site: Option<&Site>) -> Result<String, &'static str> {
    let host = site.map(gitlab_host).transpose()?.map(str::to_owned);
    tauri::async_runtime::spawn_blocking(move || {
        let (tool, args) = match host.as_deref() {
            Some(host) => ("glab", ["config", "get", "token", "--host", host]),
            None => (
                "gh",
                ["auth", "token", "--hostname", "github.com", "--no-refresh"],
            ),
        };
        let home = std::env::home_dir().ok_or(UNAVAILABLE)?;
        let executable = [
            PathBuf::from("/opt/homebrew/bin"),
            PathBuf::from("/usr/local/bin"),
            home.join(".local/bin"),
        ]
        .into_iter()
        .map(|dir| dir.join(tool))
        .find(|path| path.is_file())
        .ok_or(UNAVAILABLE)?;
        // Ignore ambient tokens, repository configuration and shell PATH overrides.
        let output = Command::new(executable)
            .args(args)
            .current_dir(&home)
            .env_clear()
            .env("HOME", &home)
            .env("PATH", "/usr/bin:/bin")
            .env("GH_NO_UPDATE_NOTIFIER", "1")
            .stdin(Stdio::null())
            .stderr(Stdio::null())
            .output()
            .map_err(|_| UNAVAILABLE)?;
        credential(output.status.success(), output.stdout)
    })
    .await
    .map_err(|_| UNAVAILABLE)?
}

#[test]
fn cli_login_is_bound_to_one_canonical_https_host() {
    let site = Site::parse("https://Code.Example.test:443/").unwrap();
    assert_eq!(gitlab_host(&site), Ok("code.example.test"));
    for raw in [
        "https://code.test/group",
        "https://code.test:8443",
        "https://-flag.test",
    ] {
        assert_eq!(gitlab_host(&Site::parse(raw).unwrap()), Err(ROOT_ONLY));
    }
}

#[test]
fn cli_failures_and_diagnostic_output_never_become_credentials_or_errors() {
    assert!(credential(true, b"example\n".to_vec()).is_ok());
    for (ok, data) in [
        (true, ""),
        (true, "error: private"),
        (true, "one\ntwo"),
        (false, "private"),
    ] {
        assert_eq!(
            credential(ok, data.as_bytes().to_vec()).err(),
            Some(UNAVAILABLE)
        );
    }
}
