//! The program's only connections, all to GitHub: the number of the latest release and, when the
//! user asks for it, that release's installer. Nothing about the user or the accounts is sent.
//!
//! Every address is made here, from this program's own repository and three numbers. The
//! installer is opened only if it is the file GitHub published, and then asks the user itself.

use crate::system;
use ring::digest::{digest, SHA256};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::time::Duration;

const REPOSITORY: &str = env!("CARGO_PKG_REPOSITORY");
const CURRENT: &str = env!("CARGO_PKG_VERSION");

/// How the release workflow calls the installers: "AI-Account-Manager_1.2.3_x64-setup.exe".
const FILE: &str = "AI-Account-Manager";

#[derive(Debug, PartialEq, Serialize)]
#[serde(tag = "result", rename_all = "lowercase")]
pub enum Answer {
    Latest,
    /// `installs`: it can be installed from here. Otherwise its page is opened.
    Newer {
        version: String,
        installs: bool,
    },
}

#[derive(Deserialize)]
struct Release {
    tag_name: String,
    #[serde(default)]
    assets: Vec<Asset>,
}

#[derive(Deserialize)]
struct Asset {
    name: String,
    /// "sha256:…", which GitHub works out when a file is published.
    digest: Option<String>,
}

#[derive(Debug, PartialEq)]
struct Newer {
    version: String,
    installer: Option<Installer>,
}

#[derive(Debug, PartialEq)]
struct Installer {
    name: String,
    sha256: String,
}

pub fn check() -> Result<Answer, String> {
    Ok(match latest(published()?)? {
        Some(Newer { version, installer }) => Answer::Newer { version, installs: installer.is_some() },
        None => Answer::Latest,
    })
}

/// Downloads the latest version's installer and opens it. GitHub is asked again: nothing the
/// window says plays a part.
pub fn install() -> Result<(), String> {
    let repository = published()?;
    let Newer { version, installer } = latest(repository)?.ok_or("You have the latest version.")?;
    let Installer { name, sha256 } = installer.ok_or("This version has no installer for this computer.")?;
    let installer = download(&format!("https://github.com/{repository}/releases/download/v{version}/{name}"))?;
    if fingerprint(&installer) != sha256 {
        return Err("What was downloaded isn't the file GitHub published, so it wasn't opened. Try again.".into());
    }
    let file = save(&folder(), &name, &installer).map_err(|e| format!("The installer couldn't be saved: {e}"))?;
    system::start_installer(&file).map_err(|e| format!("The installer couldn't be opened: {e}"))
}

/// Where an installer waits to be opened. It has the folder to itself, so it finds nothing beside
/// it that someone else put there.
fn folder() -> PathBuf {
    std::env::temp_dir().join(concat!(env!("CARGO_PKG_NAME"), "-update"))
}

fn save(folder: &Path, name: &str, installer: &[u8]) -> std::io::Result<PathBuf> {
    let _ = std::fs::remove_dir_all(folder);
    std::fs::create_dir(folder)?;
    let file = folder.join(name);
    std::fs::write(&file, installer)?;
    Ok(file)
}

/// Removes the installer of an update that is done. One still open stays until the next time.
pub fn tidy() {
    let _ = std::fs::remove_dir_all(folder());
}

fn agent(whole: Duration) -> ureq::Agent {
    ureq::Agent::config_builder()
        .https_only(true)
        .max_redirects(0)
        .timeout_connect(Some(Duration::from_secs(10)))
        .timeout_global(Some(whole))
        .user_agent(env!("CARGO_PKG_NAME"))
        .build()
        .into()
}

fn latest(repository: &str) -> Result<Option<Newer>, String> {
    let answer = agent(Duration::from_secs(10)).get(format!("https://api.github.com/repos/{repository}/releases/latest")).call();
    let mut answer = answer.map_err(|e| match e {
        ureq::Error::StatusCode(404) => "No version has been published yet.".into(),
        e => explain(&e),
    })?;
    let text = answer.body_mut().with_config().limit(1 << 20).read_to_string().map_err(|e| explain(&e))?;
    understand(&text, CURRENT)
}

/// GitHub answers with the address of its storage: that one step is taken, and no other.
fn download(address: &str) -> Result<Vec<u8>, String> {
    let agent = agent(Duration::from_secs(600));
    let answer = agent.get(address).call().map_err(|e| explain(&e))?;
    let storage = answer.headers().get("location").and_then(|l| l.to_str().ok()).filter(|l| is_storage(l)).ok_or_else(unclear)?;
    let mut file = agent.get(storage).call().map_err(|e| explain(&e))?;
    file.body_mut().with_config().limit(200 << 20).read_to_vec().map_err(|e| explain(&e))
}

fn is_storage(address: &str) -> bool {
    let host = address.strip_prefix("https://").and_then(|rest| rest.split(['/', '?', '#']).next());
    host.and_then(|h| h.strip_suffix(".githubusercontent.com")).is_some_and(|h| h.chars().all(|c| c.is_ascii_alphanumeric() || c == '-'))
}

fn fingerprint(file: &[u8]) -> String {
    digest(&SHA256, file).as_ref().iter().map(|byte| format!("{byte:02x}")).collect()
}

fn explain(error: &ureq::Error) -> String {
    match error {
        ureq::Error::StatusCode(403 | 429) => "GitHub is getting too many requests from here. Try again in an hour.".into(),
        ureq::Error::StatusCode(_) => "GitHub isn't answering properly. Try again later.".into(),
        _ => "GitHub can't be reached. Check your connection and try again.".into(),
    }
}

fn unclear() -> String {
    "GitHub's answer wasn't understood. Try again later.".into()
}

fn understand(text: &str, current: &str) -> Result<Option<Newer>, String> {
    let release: Release = serde_json::from_str(text).map_err(|_| unclear())?;
    let latest = numbers(&release.tag_name).ok_or_else(unclear)?;
    if Some(latest) <= numbers(current) {
        return Ok(None);
    }
    let version = latest.map(|n| n.to_string()).join(".");
    let installer = system::INSTALLER.and_then(|ending| {
        let name = format!("{FILE}_{version}_{ending}");
        let sha256 = release.assets.into_iter().find(|a| a.name == name)?.digest?.strip_prefix("sha256:")?.to_string();
        Some(Installer { name, sha256 })
    });
    Ok(Some(Newer { version, installer }))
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

fn published() -> Result<&'static str, String> {
    repository(REPOSITORY).ok_or_else(|| "Updates aren't set up yet: this program hasn't been published.".into())
}

/// Opens the page of the latest release in the browser. The address is fixed: nothing in it
/// comes from the answer or from the window.
pub fn show() -> Result<(), String> {
    let page = format!("https://github.com/{}/releases/latest", published()?);
    system::open_page(&page).then_some(()).ok_or_else(|| format!("The browser couldn't be opened. The page is {page}"))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::Folder;

    fn answer(tag: &str) -> Result<Option<String>, String> {
        understand(&format!("{{\"tag_name\":\"{tag}\"}}"), "1.9.0").map(|newer| newer.map(|n| n.version))
    }

    #[test]
    fn versions_are_compared_as_numbers() {
        assert_eq!(answer("v1.10.0"), Ok(Some("1.10.0".into())));
        assert_eq!(answer("v1.9.0"), Ok(None));
        assert_eq!(answer("1.8.9"), Ok(None));
    }

    #[test]
    fn a_strange_answer_is_an_error_not_an_update() {
        for text in ["", "<html>", "{}", "{\"tag_name\":\"<b>9</b>\"}", "{\"tag_name\":\"v9\"}", "{\"tag_name\":9}"] {
            assert!(understand(text, "1.0.0").is_err(), "{text}");
        }
        assert!(answer("v2.0.0/../evil").is_err());
    }

    #[test]
    fn the_window_is_told_in_these_words() {
        let said = |answer| serde_json::to_string(&answer).unwrap();
        assert_eq!(said(Answer::Latest), r#"{"result":"latest"}"#);
        assert_eq!(said(Answer::Newer { version: "2.0.0".into(), installs: true }), r#"{"result":"newer","version":"2.0.0","installs":true}"#);
    }

    /// Without a file for this system, or without its fingerprint, there is only the page to open.
    #[test]
    fn an_installer_is_offered_only_if_it_can_be_checked() {
        let offered = |name: &str, digest: &str| {
            let text = format!(r#"{{"tag_name":"v2.0.0","assets":[{{"name":"notes.txt","digest":null}},{{"name":"{name}","digest":{digest}}}]}}"#);
            understand(&text, "1.0.0").unwrap().unwrap().installer
        };
        let Some(ending) = system::INSTALLER else {
            return assert_eq!(offered("AI-Account-Manager_2.0.0_amd64.deb", r#""sha256:ab""#), None);
        };
        let name = format!("AI-Account-Manager_2.0.0_{ending}");
        assert_eq!(offered(&name, r#""sha256:ab""#), Some(Installer { name: name.clone(), sha256: "ab".into() }));
        assert_eq!(offered(&name, "null"), None);
        assert_eq!(offered(&name, r#""md5:ab""#), None);
        assert_eq!(offered(&format!("AI-Account-Manager_3.0.0_{ending}"), r#""sha256:ab""#), None);
    }

    /// The name is made by Tauri from the product's, and the release workflow turns spaces to dashes.
    #[test]
    fn the_installers_name_is_what_the_release_workflow_gives() {
        let config: serde_json::Value = serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        assert_eq!(config["productName"].as_str().unwrap().replace(' ', "-"), FILE);
        assert!(include_str!("../../.github/workflows/release.yml").contains(r#"mv "$file" "${file// /-}""#));
    }

    #[test]
    fn a_file_is_known_by_its_fingerprint() {
        assert_eq!(fingerprint(b"abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    }

    #[test]
    fn only_githubs_storage_is_followed() {
        assert!(is_storage("https://release-assets.githubusercontent.com/github-production-release-asset/1?sig=a%2Fb"));
        for bad in [
            "http://release-assets.githubusercontent.com/a",
            "https://githubusercontent.com.evil.com/a",
            "https://evil.com/a.githubusercontent.com",
            "https://evil.com?.githubusercontent.com",
            "https://evil.com#.githubusercontent.com",
            "https://me@evil.com:1/.githubusercontent.com",
            "https://evilgithubusercontent.com/a",
            "/a",
        ] {
            assert!(!is_storage(bad), "{bad}");
        }
    }

    #[test]
    fn an_installer_has_its_folder_to_itself() {
        let root = Folder::new();
        let folder = root.path().join("update");
        std::fs::create_dir(&folder).unwrap();
        std::fs::write(folder.join("planted.dll"), "x").unwrap();
        let file = save(&folder, "setup.exe", b"abc").unwrap();
        assert_eq!(std::fs::read(&file).unwrap(), b"abc");
        assert_eq!(std::fs::read_dir(&folder).unwrap().count(), 1);
    }

    /// Asks the real GitHub, so it only runs when asked for: `cargo test -- --ignored github`.
    #[test]
    #[ignore]
    fn github_answers() {
        assert!(latest("BurntSushi/ripgrep").unwrap().is_some());
        assert_eq!(latest("BurntSushi/no-such-repository").unwrap_err(), "No version has been published yet.");
        let release = "https://github.com/BurntSushi/ripgrep/releases/download/16.0.0";
        let file = download(&format!("{release}/ripgrep-16.0.0-aarch64-apple-darwin.tar.gz.sha256")).unwrap();
        assert_eq!(fingerprint(&file), "608bc0984b8eccd5093eebaf38ca3407a3447d829f19e0278141bc9b51c13e27");
        assert!(download(&format!("{release}/no-such-file")).is_err());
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
