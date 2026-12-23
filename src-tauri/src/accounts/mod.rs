//! The list of accounts: their names, their folders and how they look. Never a sign-in.

mod account;
mod file;
mod look;
mod view;

pub use account::{Account, Status};
pub use look::{Avatar, Colour, Look, AVATARS, COLOURS};
pub use view::View;

use crate::app::App;
use crate::system::{is_plain, real};
use file::Saved;
use serde::{de::DeserializeOwned, Deserialize, Deserializer};
use serde_json::Value;
use std::path::{Path, PathBuf};

pub const MAX_NAME: usize = 40;
/// How many of the user's own colours are kept to use again.
pub const MAX_RECENT: usize = 8;

/// Reads a value, or takes the usual one when it is odd: one odd value mustn't cost what is around it.
fn or_default<'de, D: Deserializer<'de>, T: DeserializeOwned + Default>(from: D) -> Result<T, D::Error> {
    Ok(serde_json::from_value(Value::deserialize(from)?).unwrap_or_default())
}

/// What is saved, and goes back to how it was when a change can't be.
#[derive(Clone, Default)]
struct Content {
    view: View,
    accounts: Vec<Account>,
    known: Vec<String>,
    recent: Vec<String>,
}

pub struct Accounts {
    root: PathBuf,
    content: Content,
    not_understood: Vec<Value>,
    notice: Option<String>,
    /// The last notice that was taken.
    told: Option<String>,
}

impl Accounts {
    /// Reads the list in `root`, repairing what can be.
    pub fn load(root: &Path) -> Accounts {
        let (saved, notice) = file::read(root);
        let mut recent = saved.recent;
        recent.retain(|c| look::is_colour(c));
        recent.truncate(MAX_RECENT);
        let content = Content { view: saved.view, accounts: vec![], known: saved.known, recent };
        let mut list = Accounts { root: root.to_path_buf(), content, not_understood: vec![], notice, told: None };
        for value in saved.accounts {
            match serde_json::from_value::<Account>(value.clone()) {
                Ok(account) if list.is_usable(&account) => list.content.accounts.push(account),
                _ => list.not_understood.push(value),
            }
        }
        list.replace_unknown_looks();
        list
    }

    /// An entry made by hand, or damaged, must not lead anywhere but to a folder of its own.
    fn is_usable(&self, account: &Account) -> bool {
        let folder_is_free = match &account.folder {
            Some(folder) => is_plain(folder) && !self.folders().any(|f| real(f) == real(folder)),
            None => !self.has_normal(account.app),
        };
        folder_is_free && !account.id.is_empty() && !account.name.trim().is_empty() && self.get(&account.id).is_none()
    }

    /// An account whose look this version doesn't have gets one that is free.
    fn replace_unknown_looks(&mut self) {
        for i in 0..self.content.accounts.len() {
            if self.content.accounts[i].look.check().is_err() {
                self.content.accounts[i].look = Look::free(self.looks().filter(|l| l.check().is_ok()));
            }
        }
    }

    pub fn all(&self) -> &[Account] {
        &self.content.accounts
    }
    pub fn view(&self) -> View {
        self.content.view
    }
    pub fn recent(&self) -> &[String] {
        &self.content.recent
    }
    /// Something to tell the user, once: what had to be repaired while loading, or a problem.
    pub fn take_notice(&mut self) -> Option<String> {
        let notice = self.notice.take()?;
        self.told = Some(notice.clone());
        Some(notice)
    }
    /// Leaves a problem for the next `take_notice`, unless it is the one the user has just heard.
    pub fn notice(&mut self, problem: String) {
        if self.told.as_ref() != Some(&problem) {
            self.notice.get_or_insert(problem);
        }
    }
    fn looks(&self) -> impl Iterator<Item = &Look> {
        self.all().iter().map(|a| &a.look)
    }
    fn folders(&self) -> impl Iterator<Item = &Path> {
        self.all().iter().filter_map(|a| a.folder.as_deref())
    }

    /// The look that a new account gets unless something else is chosen.
    pub fn free_look(&self) -> Look {
        Look::free(self.looks())
    }

    /// Whether the app's normal sign-in is on the list.
    pub fn has_normal(&self, app: App) -> bool {
        self.all().iter().any(|a| a.app == app && a.folder.is_none())
    }

    fn get(&self, id: &str) -> Option<&Account> {
        self.all().iter().find(|a| a.id == id)
    }

    fn find(&self, id: &str) -> Result<&Account, String> {
        self.get(id).ok_or_else(|| "This account isn't on the list any more.".into())
    }

    /// Puts the normal sign-in of each app that has one on the list, the first time it is seen.
    pub fn add_used(&mut self, used: &[App]) -> Result<(), String> {
        let new: Vec<App> = used.iter().copied().filter(|a| !self.content.known.iter().any(|id| id == a.id())).collect();
        if new.is_empty() {
            return Ok(());
        }
        self.change(|list| {
            for app in new {
                list.content.known.push(app.id().into());
                if !list.has_normal(app) {
                    list.insert(list.free_name(app.name()), app, true, list.free_look());
                }
            }
        })
    }

    /// `normal` is for the sign-in the app already has, instead of a folder of the account's own.
    pub fn add(&mut self, name: &str, app: App, normal: bool, look: Look) -> Result<String, String> {
        let name = self.check_name(name, None)?;
        look.check()?;
        if normal && self.has_normal(app) {
            return Err(format!("{}'s normal sign-in is already on the list.", app.name()));
        }
        self.change(|list| {
            list.remember(&look);
            list.insert(name, app, normal, look)
        })
    }

    pub fn edit(&mut self, id: &str, name: &str, look: Look) -> Result<(), String> {
        self.find(id)?;
        let name = self.check_name(name, Some(id))?;
        look.check()?;
        self.change(|list| {
            list.remember(&look);
            list.update(id, |account| (account.name, account.look) = (name, look));
        })
    }

    pub fn open(&mut self, id: &str) -> Result<(), String> {
        let account = self.find(id)?;
        account.app.open(account.folder.as_deref())?;
        if account.opened || account.folder.is_none() {
            return Ok(());
        }
        self.change(|list| list.update(id, |account| account.opened = true))
    }

    /// Takes an account off the list. Its own folder goes through `discard` (the bin); the app's
    /// normal sign-in is never touched.
    pub fn remove(&mut self, id: &str, discard: impl Fn(&Path) -> Result<(), String>) -> Result<(), String> {
        let account = self.find(id)?;
        if let Some(folder) = &account.folder {
            if account.app.is_running(Some(folder)) {
                return Err(format!("Quit {} for this account first, then remove it.", account.app.name()));
            }
            if self.may_discard(account.app, folder) {
                discard(folder)?;
            }
        }
        self.change(|list| list.content.accounts.retain(|a| a.id != id))
    }

    /// Only a folder made here or that the app has used: never anything else, whatever the list
    /// says.
    fn may_discard(&self, app: App, folder: &Path) -> bool {
        let made_here = folder.parent().is_some_and(|parent| real(parent) == real(&file::folders(&self.root)));
        let precious = App::ALL.iter().any(|a| a.is_main(folder)) || real(&self.root).starts_with(real(folder));
        is_plain(folder) && folder.is_dir() && (made_here || app.has_used(folder)) && !precious
    }

    pub fn set_view(&mut self, view: View) -> Result<(), String> {
        self.change(|list| list.content.view = view)
    }

    /// The name as it is saved, if no other account than `renaming` has it.
    fn check_name(&self, name: &str, renaming: Option<&str>) -> Result<String, String> {
        let name = name.split_whitespace().collect::<Vec<_>>().join(" ");
        if name.is_empty() {
            return Err("Type a name.".into());
        }
        if name.chars().count() > MAX_NAME {
            return Err(format!("Use at most {MAX_NAME} characters."));
        }
        let is_taken = |a: &Account| Some(a.id.as_str()) != renaming && a.name.to_lowercase() == name.to_lowercase();
        if self.all().iter().any(is_taken) {
            return Err("There is already an account with this name.".into());
        }
        Ok(name)
    }

    fn free_name(&self, wanted: &str) -> String {
        let numbered = (2..).map(|n| format!("{wanted} {n}"));
        std::iter::once(wanted.to_string()).chain(numbered).find(|n| self.check_name(n, None).is_ok()).unwrap_or_default()
    }

    fn free_id(&self) -> String {
        (file::now().as_micros()..).map(|n| format!("{n:x}")).find(|id| self.get(id).is_none()).unwrap_or_default()
    }

    /// Keeps a colour of the user's own, to use it again on other accounts.
    fn remember(&mut self, look: &Look) {
        let Some(colour) = look.colour.as_ref().filter(|c| COLOURS.iter().all(|on_offer| on_offer.value != **c)) else { return };
        let recent = &mut self.content.recent;
        recent.retain(|c| c != colour);
        recent.insert(0, colour.clone());
        recent.truncate(MAX_RECENT);
    }

    fn insert(&mut self, name: String, app: App, normal: bool, look: Look) -> String {
        let id = self.free_id();
        let folder = (!normal).then(|| file::folders(&self.root).join(account::folder_name(app, &id)));
        self.content.accounts.push(Account { id: id.clone(), name, app, folder, look, opened: false });
        id
    }

    fn update(&mut self, id: &str, change: impl FnOnce(&mut Account)) {
        if let Some(account) = self.content.accounts.iter_mut().find(|a| a.id == id) {
            change(account);
        }
    }

    /// Makes a change and saves it. If it can't be saved, the list goes back to how it was.
    fn change<T>(&mut self, change: impl FnOnce(&mut Accounts) -> T) -> Result<T, String> {
        let before = self.content.clone();
        let value = change(self);
        match self.save() {
            Ok(()) => Ok(value),
            Err(problem) => {
                self.content = before;
                Err(problem)
            }
        }
    }

    fn save(&self) -> Result<(), String> {
        let Content { view, accounts, known, recent } = self.content.clone();
        let accounts = accounts.iter().map(serde_json::to_value).collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?;
        let accounts = accounts.into_iter().chain(self.not_understood.iter().cloned()).collect();
        file::write(&self.root, &Saved { view, known, recent, accounts })
    }
}

#[cfg(test)]
mod tests;
