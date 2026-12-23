//! `accounts.json` on the disk. The list survives what usually goes wrong: every save keeps the
//! previous copy; a damaged list is set aside, never overwritten; and when no copy is left, the
//! list is made again from the accounts' folders.

use super::account::from_folder_name;
use super::{or_default, Account, Look, View};
use crate::system::make_private;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use std::{fs, io};

/// Only the accounts have to be there. The rest is worth less than their names, so what can't be
/// read of it, such as a choice that only a newer version has, starts again.
#[derive(Default, Serialize, Deserialize)]
pub struct Saved {
    #[serde(default, deserialize_with = "or_default")]
    pub view: View,
    /// Ids of the apps whose normal sign-in was already put on the list, so taking it off lasts.
    /// Text, to keep the ones of a newer version too.
    #[serde(default, deserialize_with = "or_default")]
    pub known: Vec<String>,
    /// Colours of the user's own, the last one first.
    #[serde(default, deserialize_with = "or_default")]
    pub recent: Vec<String>,
    /// Read one by one: an entry this version doesn't understand is kept as it is.
    pub accounts: Vec<Value>,
}

pub fn list(root: &Path) -> PathBuf {
    root.join("accounts.json")
}

pub fn previous(root: &Path) -> PathBuf {
    root.join("accounts.previous.json")
}

/// Where the accounts' own folders go.
pub fn folders(root: &Path) -> PathBuf {
    root.join("accounts")
}

pub fn now() -> std::time::Duration {
    SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default()
}

/// Writes a new file and swaps it in, so that a crash or a full disk never leaves half a list.
pub fn write(root: &Path, saved: &Saved) -> Result<(), String> {
    let write = || -> io::Result<()> {
        make_private(root).map_err(io::Error::other)?;
        let new = root.join("accounts.new.json");
        let mut options = fs::OpenOptions::new();
        options.write(true).create(true).truncate(true);
        #[cfg(unix)]
        std::os::unix::fs::OpenOptionsExt::mode(&mut options, 0o600);
        let mut file = options.open(&new)?;
        serde_json::to_writer_pretty(&mut file, saved)?;
        file.sync_all()?;
        drop(file);
        if list(root).is_file() {
            fs::copy(list(root), previous(root))?;
        }
        fs::rename(new, list(root))
    };
    write().map_err(|e| format!("The list of accounts couldn't be saved: {e}"))
}

/// The list, and what had to be repaired to get it, in words for the user.
pub fn read(root: &Path) -> (Saved, Option<String>) {
    if let Some(saved) = parse(&list(root)) {
        return (saved, None);
    }
    let damaged = list(root).exists();
    if damaged {
        let _ = fs::rename(list(root), root.join(format!("accounts.damaged-{}.json", now().as_secs())));
    }
    if let Some(saved) = parse(&previous(root)) {
        let text = "The list of accounts was damaged or missing, so the last good copy was restored. Check that nothing recent is missing.";
        return (saved, Some(text.into()));
    }
    let accounts = from_folders(root);
    let notice = match (accounts.len(), damaged) {
        (0, false) => None,
        (0, true) => Some("The list of accounts was damaged, so a new one was started. The damaged file was kept.".into()),
        (1, _) => Some("The list of accounts was damaged or missing. One account was found again from its folder: you can rename it.".into()),
        (n, _) => {
            Some(format!("The list of accounts was damaged or missing. {n} accounts were found again from their folders: rename them to tell them apart."))
        }
    };
    (Saved { accounts, ..Saved::default() }, notice)
}

fn parse(file: &Path) -> Option<Saved> {
    let value: Value = serde_json::from_str(&fs::read_to_string(file).ok()?).ok()?;
    // Without its accounts it isn't a list, even if the rest can be read.
    value.get("accounts")?.as_array()?;
    serde_json::from_value(value).ok()
}

fn from_folders(root: &Path) -> Vec<Value> {
    let mut found: Vec<Account> = vec![];
    for folder in fs::read_dir(folders(root)).into_iter().flatten().flatten().map(|e| e.path()) {
        let Some((app, id)) = from_folder_name(&folder).filter(|(app, _)| app.has_used(&folder)) else { continue };
        let number = found.iter().filter(|a| a.app == app).count() + 1;
        let name = format!("{} account {number}", app.name());
        let id = id.to_string();
        found.push(Account { id, name, app, folder: Some(folder), look: Look::default(), opened: true });
    }
    found.iter().filter_map(|a| serde_json::to_value(a).ok()).collect()
}
