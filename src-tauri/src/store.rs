//! The list of accounts, kept in `accounts.json` in the launcher's own folder. It holds names,
//! folders and how the window looks: never a sign-in.
//!
//! The list survives what usually goes wrong. Every save keeps the previous copy; a damaged list
//! is set aside, never overwritten; and when no copy is left, the list is made again from the
//! accounts' folders.

use crate::apps::{self, App};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;
use std::time::{SystemTime, UNIX_EPOCH};

pub const MAX_NAME: usize = 40;
/// The colours always on offer. The first eight are the avatars' own.
pub const COLOURS: [(&str, &str); 12] = [
    ("Terracotta", "#e08d6f"),
    ("Sky", "#7fadd9"),
    ("Sage", "#93ab74"),
    ("Mauve", "#c792b2"),
    ("Sand", "#ddb26a"),
    ("Teal", "#6fb5ae"),
    ("Lilac", "#a59ddb"),
    ("Coral", "#db8279"),
    ("Yellow", "#efc94f"),
    ("Forest", "#3f7a54"),
    ("Cobalt", "#4468b8"),
    ("Graphite", "#555a68"),
];
/// How many of the user's own colours are kept to use again.
const MAX_RECENT: usize = 8;

/// Six digits and nothing else: it ends up in the window's styles.
fn is_colour(text: &str) -> bool {
    text.len() == 7 && text.starts_with('#') && text[1..].bytes().all(|b| matches!(b, b'0'..=b'9' | b'a'..=b'f'))
}

/// The first version saved a number: the avatar brings its own colour now.
fn read_colour<'de, D: serde::Deserializer<'de>>(from: D) -> Result<Option<String>, D::Error> {
    Ok(serde_json::Value::deserialize(from)?.as_str().map(String::from))
}

/// The avatar of an account that shows the first letters of its name instead of a picture.
const INITIALS: &str = "initials";

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    Character,
    Abstract,
}

/// A picture in `ui/avatars`, with the colour it comes with.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Avatar {
    pub id: String,
    pub kind: Kind,
    pub colour: String,
}

pub fn avatars() -> &'static [Avatar] {
    static ALL: OnceLock<Vec<Avatar>> = OnceLock::new();
    ALL.get_or_init(|| serde_json::from_str(include_str!("../../ui/avatars.json")).unwrap_or_default())
}

/// How an account looks on the screen.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Look {
    /// One of the avatars, or the initials.
    pub avatar: String,
    /// As `#rrggbb`, in small letters. None: the one the avatar comes with.
    #[serde(deserialize_with = "read_colour")]
    pub colour: Option<String>,
}

impl Look {
    fn check(&self) -> Result<(), String> {
        if self.avatar != INITIALS && !avatars().iter().any(|a| a.id == self.avatar) {
            Err("This avatar isn't in the launcher any more. Choose another.".into())
        } else if self.colour.as_deref().map_or(self.avatar == INITIALS, |c| !is_colour(c)) {
            Err("Write the colour as six digits, for example #7fadd9.".into())
        } else {
            Ok(())
        }
    }

    fn shown_colour(&self) -> Option<&str> {
        self.colour.as_deref().or_else(|| avatars().iter().find(|a| a.id == self.avatar).map(|a| a.colour.as_str()))
    }

    /// The character that the fewest accounts have, in the colour that the fewest have.
    fn free(accounts: &[Account]) -> Look {
        let same = |a: &Avatar| accounts.iter().filter(|o| o.look.avatar == a.id).count();
        let same_colour = |a: &Avatar| accounts.iter().filter(|o| o.look.shown_colour() == Some(&a.colour)).count();
        let characters = avatars().iter().filter(|a| a.kind == Kind::Character);
        let free = characters.min_by_key(|a| (same(a), same_colour(a)));
        free.map(|a| Look { avatar: a.id.clone(), colour: None }).unwrap_or_default()
    }
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Account {
    pub id: String,
    pub name: String,
    pub app: App,
    /// The account's own folder. None: the app's normal sign-in.
    pub folder: Option<PathBuf>,
    #[serde(flatten)]
    pub look: Look,
    /// Opened at least once, so its folder should be there.
    #[serde(default)]
    pub opened: bool,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Layout {
    List,
    #[default]
    Grid,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Size {
    Small,
    #[default]
    Medium,
    Large,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct View {
    pub layout: Layout,
    pub centred: bool,
    pub size: Size,
    pub sidebar: bool,
    pub check_at_start: bool,
}

impl Default for View {
    fn default() -> Self {
        View { layout: Layout::Grid, centred: true, size: Size::Medium, sidebar: true, check_at_start: true }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Status {
    Running,
    Closed,
    /// Never opened: the app will ask to sign in.
    New,
    /// Its folder was deleted or can't be reached: the sign-in is gone with it.
    Missing,
    /// The app isn't installed.
    Unavailable,
}

#[derive(Default, Serialize, Deserialize)]
struct Saved {
    #[serde(default)]
    view: View,
    /// Apps whose normal sign-in was already put on the list, so taking it off lasts.
    #[serde(default)]
    known: Vec<App>,
    /// Colours of the user's own, the last one first.
    #[serde(default)]
    recent: Vec<String>,
    /// Read one by one: an entry this version doesn't understand is kept as it is.
    accounts: Vec<serde_json::Value>,
}

pub struct Store {
    root: PathBuf,
    pub view: View,
    pub accounts: Vec<Account>,
    known: Vec<App>,
    pub recent: Vec<String>,
    not_understood: Vec<serde_json::Value>,
    /// What had to be repaired while loading, to tell the user once.
    pub notice: Option<String>,
}

impl Store {
    pub fn load(root: &Path) -> Store {
        let (saved, notice) = read(root);
        let mut store =
            Store { root: root.to_path_buf(), view: saved.view, accounts: vec![], known: saved.known, recent: saved.recent, not_understood: vec![], notice };
        store.recent.retain(|c| is_colour(c));
        store.recent.truncate(MAX_RECENT);
        for value in saved.accounts {
            match serde_json::from_value::<Account>(value.clone()) {
                Ok(account) if store.is_usable(&account) => store.accounts.push(account),
                _ => store.not_understood.push(value),
            }
        }
        // Lists from before the avatars, and avatars this version doesn't have.
        for i in 0..store.accounts.len() {
            if store.accounts[i].look.check().is_err() {
                let others: Vec<Account> = store.accounts.iter().filter(|a| a.look.check().is_ok()).cloned().collect();
                store.accounts[i].look = Look::free(&others);
            }
        }
        store
    }

    pub fn free_look(&self) -> Look {
        Look::free(&self.accounts)
    }

    fn is_usable(&self, account: &Account) -> bool {
        !account.id.is_empty()
            && !account.name.trim().is_empty()
            && self.get(&account.id).is_none()
            && match &account.folder {
                Some(folder) => folder.is_absolute() && !self.accounts.iter().any(|a| a.folder.as_ref() == Some(folder)),
                None => !self.has_main(account.app),
            }
    }

    /// Puts the normal sign-in of each installed app on the list, the first time it is seen.
    pub fn add_installed(&mut self, installed: &[App]) -> Result<(), String> {
        let new: Vec<App> = installed.iter().copied().filter(|a| !self.known.contains(a)).collect();
        if new.is_empty() {
            return Ok(());
        }
        self.change(|store| {
            for app in new {
                store.known.push(app);
                if !store.has_main(app) {
                    let name = store.free_name(app.name());
                    store.insert(name, app, None, store.free_look());
                }
            }
            Ok(())
        })
    }

    pub fn has_main(&self, app: App) -> bool {
        self.accounts.iter().any(|a| a.app == app && a.folder.is_none())
    }

    pub fn get(&self, id: &str) -> Option<&Account> {
        self.accounts.iter().find(|a| a.id == id)
    }

    fn find(&self, id: &str) -> Result<&Account, String> {
        self.get(id).ok_or_else(|| "This account isn't on the list any more.".to_string())
    }

    pub fn status(&self, account: &Account) -> Status {
        let folder = account.folder.as_deref();
        if account.app.is_running(folder) {
            Status::Running
        } else if account.app.installed().is_none() {
            Status::Unavailable
        } else {
            match folder {
                Some(f) if !account.app.has_used(f) => {
                    if account.opened {
                        Status::Missing
                    } else {
                        Status::New
                    }
                }
                _ => Status::Closed,
            }
        }
    }

    pub fn add(&mut self, name: &str, app: App, normal_sign_in: bool, look: Look) -> Result<String, String> {
        let name = self.check_name(name, None)?;
        look.check()?;
        if normal_sign_in && self.has_main(app) {
            return Err(format!("{}'s normal sign-in is already on the list.", app.name()));
        }
        self.change(|store| {
            store.remember(look.colour.as_deref());
            let folder = (!normal_sign_in).then(|| store.root.join("accounts"));
            Ok(store.insert(name, app, folder, look))
        })
    }

    pub fn edit(&mut self, id: &str, name: &str, look: Look) -> Result<(), String> {
        self.find(id)?;
        let name = self.check_name(name, Some(id))?;
        look.check()?;
        self.change(|store| {
            if let Some(account) = store.accounts.iter_mut().find(|a| a.id == id) {
                account.name = name;
                account.look = look.clone();
            }
            store.remember(look.colour.as_deref());
            Ok(())
        })
    }

    pub fn open(&mut self, id: &str) -> Result<(), String> {
        let account = self.find(id)?.clone();
        account.app.open(account.folder.as_deref())?;
        if account.opened || account.folder.is_none() {
            return Ok(());
        }
        self.change(|store| {
            store.accounts.iter_mut().filter(|a| a.id == id).for_each(|a| a.opened = true);
            Ok(())
        })
    }

    /// Takes an account off the list. Its own folder goes through `discard` (the bin); the app's
    /// normal sign-in is never touched.
    pub fn remove(&mut self, id: &str, discard: impl Fn(&Path) -> Result<(), String>) -> Result<(), String> {
        let account = self.find(id)?.clone();
        if let Some(folder) = &account.folder {
            if account.app.is_running(Some(folder)) {
                return Err(format!("Quit {} for this account first, then remove it.", account.app.name()));
            }
            // Only a folder this launcher made or the app has used: never anything else.
            let ours = folder.parent() == Some(self.root.join("accounts").as_path());
            if folder.is_dir() && (ours || account.app.has_used(folder)) && !account.app.is_main(folder) {
                discard(folder)?;
            }
        }
        self.change(|store| {
            store.accounts.retain(|a| a.id != id);
            Ok(())
        })
    }

    pub fn set_view(&mut self, view: View) -> Result<(), String> {
        self.change(|store| {
            store.view = view;
            Ok(())
        })
    }

    pub fn check_name(&self, name: &str, renaming: Option<&str>) -> Result<String, String> {
        let name = name.split_whitespace().collect::<Vec<_>>().join(" ");
        if name.is_empty() {
            return Err("Type a name.".into());
        }
        if name.chars().count() > MAX_NAME {
            return Err(format!("Use at most {MAX_NAME} characters."));
        }
        let taken = |a: &&Account| Some(a.id.as_str()) != renaming && a.name.to_lowercase() == name.to_lowercase();
        if self.accounts.iter().find(taken).is_some() {
            return Err("There is already an account with this name.".into());
        }
        Ok(name)
    }

    /// Keeps a colour of the user's own, to use it again on other accounts.
    fn remember(&mut self, colour: Option<&str>) {
        let Some(colour) = colour else { return };
        if COLOURS.iter().all(|(_, c)| *c != colour) {
            self.recent.retain(|c| c != colour);
            self.recent.insert(0, colour.to_string());
            self.recent.truncate(MAX_RECENT);
        }
    }

    fn free_name(&self, wanted: &str) -> String {
        std::iter::once(wanted.to_string())
            .chain((2..).map(|n| format!("{wanted} {n}")))
            .find(|n| self.check_name(n, None).is_ok())
            .unwrap_or_else(|| wanted.to_string())
    }

    /// `parent` is where the account's own folder goes; without it, it is the normal sign-in.
    fn insert(&mut self, name: String, app: App, parent: Option<PathBuf>, look: Look) -> String {
        let id = self.free_id();
        // The app's name is in the folder's, so that a lost list can be made again.
        let folder = parent.map(|p| p.join(folder_name(app, &id)));
        self.accounts.push(Account { id: id.clone(), name, app, folder, look, opened: false });
        id
    }

    fn free_id(&self) -> String {
        let now = SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_micros() as u64);
        (now..).map(|n| format!("{n:x}")).find(|id| self.get(id).is_none()).unwrap_or_default()
    }

    /// Makes a change and saves it. If it can't be saved, the list goes back to how it was.
    fn change<T>(&mut self, change: impl FnOnce(&mut Store) -> Result<T, String>) -> Result<T, String> {
        let before = (self.view.clone(), self.accounts.clone(), self.known.clone(), self.recent.clone());
        let result = change(self).and_then(|value| self.save().map(|()| value));
        if result.is_err() {
            (self.view, self.accounts, self.known, self.recent) = before;
        }
        result
    }

    fn save(&self) -> Result<(), String> {
        let mut accounts = vec![];
        for account in &self.accounts {
            accounts.push(serde_json::to_value(account).map_err(|e| e.to_string())?);
        }
        accounts.extend(self.not_understood.iter().cloned());
        let saved = Saved { view: self.view.clone(), known: self.known.clone(), recent: self.recent.clone(), accounts };
        let text = serde_json::to_string_pretty(&saved).map_err(|e| e.to_string())?;
        write(&self.root, &text).map_err(|e| format!("The list of accounts couldn't be saved: {e}"))
    }
}

fn list(root: &Path) -> PathBuf {
    root.join("accounts.json")
}

fn previous(root: &Path) -> PathBuf {
    root.join("accounts.previous.json")
}

/// Writes a new file and swaps it in, so that a crash or a full disk never leaves half a list.
fn write(root: &Path, text: &str) -> std::io::Result<()> {
    use std::io::Write;
    apps::make_private(root).map_err(std::io::Error::other)?;
    let new = root.join("accounts.new.json");
    let mut options = fs::OpenOptions::new();
    options.write(true).create(true).truncate(true);
    #[cfg(unix)]
    std::os::unix::fs::OpenOptionsExt::mode(&mut options, 0o600);
    let mut file = options.open(&new)?;
    file.write_all(text.as_bytes())?;
    file.sync_all()?;
    drop(file);
    if list(root).is_file() {
        fs::copy(list(root), previous(root))?;
    }
    fs::rename(new, list(root))
}

fn read(root: &Path) -> (Saved, Option<String>) {
    let parse = |file: &Path| {
        let value: serde_json::Value = serde_json::from_str(&fs::read_to_string(file).ok()?).ok()?;
        // Without its accounts it isn't a list, even if the rest can be read.
        value.get("accounts")?.as_array()?;
        serde_json::from_value::<Saved>(value).ok()
    };
    if let Some(saved) = parse(&list(root)) {
        return (saved, None);
    }
    let damaged = list(root).exists();
    if damaged {
        let seconds = SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_secs());
        let _ = fs::rename(list(root), root.join(format!("accounts.damaged-{seconds}.json")));
    }
    if let Some(saved) = parse(&previous(root)) {
        let text = "The list of accounts was damaged or missing, so the last good copy was restored. Check that nothing recent is missing.";
        return (saved, Some(text.into()));
    }
    let accounts = from_folders(root);
    let notice = match (accounts.len(), damaged) {
        (0, false) => None,
        (0, true) => Some("The list of accounts was damaged, so the launcher started a new one. The damaged file was kept.".into()),
        (1, _) => Some("The list of accounts was damaged or missing. One account was found again from its folder: you can rename it.".into()),
        (n, _) => {
            Some(format!("The list of accounts was damaged or missing. {n} accounts were found again from their folders: rename them to tell them apart."))
        }
    };
    (Saved { accounts, ..Saved::default() }, notice)
}

fn folder_name(app: App, id: &str) -> String {
    format!("{}-{id}", app.name().to_lowercase())
}

fn from_folders(root: &Path) -> Vec<serde_json::Value> {
    let Ok(folders) = fs::read_dir(root.join("accounts")) else { return vec![] };
    let mut found: Vec<Account> = vec![];
    for folder in folders.flatten().map(|e| e.path()) {
        let Some(name) = folder.file_name().and_then(|n| n.to_str()) else { continue };
        for app in apps::ALL {
            let Some(id) = name.strip_prefix(&folder_name(app, "")) else { continue };
            if app.has_used(&folder) {
                let number = found.iter().filter(|a| a.app == app).count() + 1;
                found.push(Account {
                    id: id.to_string(),
                    name: format!("{} account {number}", app.name()),
                    app,
                    folder: Some(folder.clone()),
                    look: Look::default(),
                    opened: true,
                });
            }
        }
    }
    found.iter().filter_map(|a| serde_json::to_value(a).ok()).collect()
}

#[cfg(test)]
#[path = "store_tests.rs"]
mod tests;
