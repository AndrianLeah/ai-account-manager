//! The launcher's only connection: one request to GitHub for the number of the latest release.
//! It sends nothing about the user or the accounts, and downloads nothing: a newer version is
//! only announced, with its page to open in the browser.

use serde::{Deserialize, Serialize};
use std::time::Duration;

const REPOSITORY: &str = env!("CARGO_PKG_REPOSITORY");
const CURRENT: &str = env!("CARGO_PKG_VERSION");

#[derive(Debug, PartialEq, Serialize)]
#[serde(tag = "result", content = "version", rename_all = "lowercase")]
pub enum Answer {
    Latest,
    Newer(String),
}

#[derive(Deserialize)]
struct Release {
    tag_name: String,
}

pub fn check() -> Result<Answer, String> {
    latest(repository(REPOSITORY).ok_or("Updates aren't set up yet: the launcher hasn't been published.")?)
}

fn latest(name: &str) -> Result<Answer, String> {
    let agent: ureq::Agent = ureq::Agent::config_builder()
        .https_only(true)
        .max_redirects(0)
        .timeout_global(Some(Duration::from_secs(10)))
        .user_agent("account-launcher")
        .build()
        .into();
    let answer = agent.get(format!("https://api.github.com/repos/{name}/releases/latest")).call();
    let mut answer = answer.map_err(|e| explain(&e))?;
    let text = answer.body_mut().with_config().limit(1 << 20).read_to_string().map_err(|e| explain(&e))?;
    understand(&text, CURRENT)
}

fn explain(error: &ureq::Error) -> String {
    match error {
        ureq::Error::StatusCode(404) => "No version has been published yet.".into(),
        ureq::Error::StatusCode(403 | 429) => "GitHub is getting too many requests from here. Try again in an hour.".into(),
        ureq::Error::StatusCode(_) => "GitHub isn't answering properly. Try again later.".into(),
        _ => "GitHub can't be reached. Check your connection and try again.".into(),
    }
}

fn understand(text: &str, current: &str) -> Result<Answer, String> {
    let unclear = || "GitHub's answer wasn't understood. Try again later.".to_string();
    let release: Release = serde_json::from_str(text).map_err(|_| unclear())?;
    let latest = numbers(&release.tag_name).ok_or_else(unclear)?;
    let [a, b, c] = latest;
    Ok(if Some(latest) > numbers(current) { Answer::Newer(format!("{a}.{b}.{c}")) } else { Answer::Latest })
}

fn numbers(version: &str) -> Option<[u32; 3]> {
    let parts: Vec<u32> = version.strip_prefix('v').unwrap_or(version).split('.').map(|p| p.parse().ok()).collect::<Option<_>>()?;
    parts.try_into().ok()
}

/// "owner/name", only for a plain GitHub address.
fn repository(address: &str) -> Option<&str> {
    let name = address.strip_prefix("https://github.com/")?;
    let plain = |p: &str| !p.is_empty() && p.chars().all(|c| c.is_ascii_alphanumeric() || "-_.".contains(c));
    let (owner, repo) = name.split_once('/')?;
    (plain(owner) && plain(repo)).then_some(name)
}

/// Opens the page of the latest release in the browser. The address is fixed: nothing in it
/// comes from the answer or from the window.
pub fn show() -> Result<(), String> {
    repository(REPOSITORY).ok_or("The launcher hasn't been published yet.")?;
    let page = format!("{REPOSITORY}/releases/latest");
    let (program, first): (&str, &[&str]) = if cfg!(windows) {
        ("rundll32.exe", &["url.dll,FileProtocolHandler"])
    } else if cfg!(target_os = "macos") {
        ("/usr/bin/open", &[])
    } else {
        ("xdg-open", &[])
    };
    let started = std::process::Command::new(program).args(first).arg(&page).spawn();
    started.map(|_| ()).map_err(|_| format!("The browser couldn't be opened. The page is {page}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn versions_are_compared_as_numbers() {
        let answer = |tag: &str| understand(&format!("{{\"tag_name\":\"{tag}\"}}"), "1.9.0");
        assert_eq!(answer("v1.10.0"), Ok(Answer::Newer("1.10.0".into())));
        assert_eq!(answer("v1.9.0"), Ok(Answer::Latest));
        assert_eq!(answer("1.8.9"), Ok(Answer::Latest));
    }

    #[test]
    fn a_strange_answer_is_an_error_not_an_update() {
        for text in ["", "<html>", "{}", "{\"tag_name\":\"<b>9</b>\"}", "{\"tag_name\":\"v9\"}", "{\"tag_name\":9}"] {
            assert!(understand(text, "1.0.0").is_err(), "{text}");
        }
    }

    /// Asks the real GitHub, so it only runs when asked for: `cargo test -- --ignored`.
    #[test]
    #[ignore]
    fn github_answers() {
        assert!(matches!(latest("BurntSushi/ripgrep"), Ok(Answer::Newer(_))));
        assert_eq!(latest("BurntSushi/no-such-repository").unwrap_err(), "No version has been published yet.");
    }

    #[test]
    fn only_a_github_repository_is_asked() {
        assert_eq!(repository("https://github.com/someone/some-app"), Some("someone/some-app"));
        for bad in
            ["", "http://github.com/a/b", "https://github.com.evil.com/a/b", "https://github.com/a/b/../c", "https://github.com/a/b?x", "https://github.com/a"]
        {
            assert_eq!(repository(bad), None, "{bad}");
        }
    }
}
