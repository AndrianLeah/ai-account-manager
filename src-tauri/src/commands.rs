//! All that the window can ask for. Each command is also listed in `build.rs` and in
//! `capabilities/default.json`: one that isn't in all three is refused.

use crate::accounts::{Account, Accounts, Avatar, Colour, Look, Status, View, AVATARS, COLOURS, MAX_NAME, MAX_RECENT};
use crate::app::App;
use crate::{system, update};
use serde::Serialize;
use std::sync::{Mutex, MutexGuard};
use tauri::{AppHandle, State};

type Shared<'a> = State<'a, Mutex<Accounts>>;

/// A panic in one command must not lock the others out.
fn lock<'a>(accounts: &'a Shared) -> MutexGuard<'a, Accounts> {
    accounts.lock().unwrap_or_else(|e| e.into_inner())
}

/// What the window is told about an account. Its folder stays out of it.
#[derive(Serialize)]
struct ShownAccount {
    id: String,
    name: String,
    app: App,
    #[serde(flatten)]
    look: Look,
    normal: bool,
    status: Status,
}

impl ShownAccount {
    fn of(account: &Account, installed: &[App]) -> ShownAccount {
        let Account { id, name, app, folder, look, .. } = account.clone();
        ShownAccount { id, name, app, look, normal: folder.is_none(), status: account.status(installed) }
    }
}

#[derive(Serialize)]
struct ShownApp {
    id: App,
    name: &'static str,
    installed: bool,
    normal_free: bool,
}

#[derive(Serialize)]
pub struct Everything {
    accounts: Vec<ShownAccount>,
    apps: Vec<ShownApp>,
    avatars: &'static [Avatar],
    free_look: Look,
    colours: &'static [Colour],
    recent: Vec<String>,
    max_recent: usize,
    max_name: usize,
    view: View,
    version: &'static str,
    system: &'static str,
    bin: &'static str,
    notice: Option<String>,
}

impl Everything {
    fn of(list: &mut Accounts, installed: &[App], used: &[App]) -> Everything {
        if let Err(problem) = list.add_used(used) {
            list.notice(problem);
        }
        let app = |a: App| ShownApp { id: a, name: a.name(), installed: installed.contains(&a), normal_free: used.contains(&a) && !list.has_normal(a) };
        Everything {
            accounts: list.all().iter().map(|a| ShownAccount::of(a, installed)).collect(),
            apps: App::ALL.into_iter().map(app).collect(),
            avatars: &AVATARS,
            free_look: list.free_look(),
            colours: &COLOURS,
            recent: list.recent().to_vec(),
            max_recent: MAX_RECENT,
            max_name: MAX_NAME,
            view: list.view(),
            version: env!("CARGO_PKG_VERSION"),
            system: std::env::consts::OS,
            bin: system::BIN,
            notice: list.take_notice(),
        }
    }
}

#[tauri::command(async)]
pub fn state(accounts: Shared) -> Everything {
    Everything::of(&mut lock(&accounts), &App::installed(), &App::used())
}

#[tauri::command(async)]
pub fn open(accounts: Shared, id: String) -> Result<(), String> {
    lock(&accounts).open(&id)
}

#[tauri::command(async)]
pub fn add(accounts: Shared, name: String, app: App, normal: bool, look: Look) -> Result<String, String> {
    lock(&accounts).add(&name, app, normal, look)
}

#[tauri::command(async)]
pub fn edit(accounts: Shared, id: String, name: String, look: Look) -> Result<(), String> {
    lock(&accounts).edit(&id, &name, look)
}

#[tauri::command(async)]
pub fn remove(accounts: Shared, id: String) -> Result<(), String> {
    lock(&accounts).remove(&id, system::discard)
}

#[tauri::command(async)]
pub fn set_view(accounts: Shared, view: View) -> Result<(), String> {
    lock(&accounts).set_view(view)
}

#[tauri::command(async)]
pub fn check_update() -> Result<update::Answer, String> {
    update::check()
}

#[tauri::command(async)]
pub fn show_update() -> Result<(), String> {
    update::show()
}

/// The installer replaces this program, so this program closes.
#[tauri::command(async)]
pub fn install_update(program: AppHandle) -> Result<(), String> {
    update::install()?;
    program.exit(0);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::Folder;
    use serde_json::Value;

    /// The window's own tests run on this file instead of on the real program, so it has to be
    /// just what the real one says. After a change: `UPDATE_FIXTURE=1 cargo test`.
    #[test]
    fn the_windows_tests_use_what_is_really_said() {
        let folder = Folder::new();
        let mut list = Accounts::load(folder.path());
        for (name, app, avatar, colour) in [("Work", App::Claude, "fox", None), ("Side projects", App::Codex, "initials", Some("#12ab9f"))] {
            list.add(name, app, false, Look { avatar: avatar.into(), colour: colour.map(String::from) }).unwrap();
        }
        let mut said = serde_json::to_value(Everything::of(&mut list, &App::ALL, &App::ALL)).unwrap();
        // What depends on the moment, the computer and the version.
        for (i, account) in said["accounts"].as_array_mut().unwrap().iter_mut().enumerate() {
            account["id"] = format!("id-{}", i + 1).into();
            account["status"] = "closed".into();
        }
        said["system"] = "windows".into();
        said["bin"] = "Recycle Bin".into();
        said["version"] = "1.2.3".into();

        let file = concat!(env!("CARGO_MANIFEST_DIR"), "/../tests/ui/state.json");
        if std::env::var_os("UPDATE_FIXTURE").is_some() {
            std::fs::write(file, serde_json::to_string_pretty(&said).unwrap() + "\n").unwrap();
        }
        let used: Value = serde_json::from_str(&std::fs::read_to_string(file).unwrap()).unwrap();
        assert_eq!(said, used, "run `UPDATE_FIXTURE=1 cargo test`, then the window's tests");
        let text = said.to_string();
        assert!(!text.contains("folder") && !text.contains(".ai-account-manager"), "where the accounts are is nobody's business");
    }

    #[test]
    fn a_normal_sign_in_is_offered_only_when_there_is_one_off_the_list() {
        let folder = Folder::new();
        let mut list = Accounts::load(folder.path());
        list.add_used(&[App::Claude, App::Codex]).unwrap();
        let codex = list.all()[1].id.clone();
        list.remove(&codex, |_| Ok(())).unwrap();
        let shown = Everything::of(&mut list, &App::ALL, &[App::Claude, App::Codex]);
        let offered: Vec<App> = shown.apps.iter().filter(|a| a.normal_free).map(|a| a.id).collect();
        assert_eq!(offered, [App::Codex], "Claude is on the list, and VS Code has never been used");
        assert!(shown.apps.iter().all(|a| a.installed));
    }

    /// The window asks how things are every moment: a notice that came back each time couldn't be dismissed.
    #[test]
    fn a_problem_that_stays_is_said_once() {
        let folder = Folder::new();
        let mut list = Accounts::load(folder.path());
        std::fs::remove_dir_all(folder.path()).unwrap();
        std::fs::write(folder.path(), "in the way").unwrap();
        let mut said = || Everything::of(&mut list, &App::ALL, &[App::Claude]).notice;
        assert!(said().is_some_and(|text| text.contains("couldn't be saved")));
        assert_eq!(said(), None);
        std::fs::remove_file(folder.path()).unwrap();
    }

    #[test]
    fn every_command_is_allowed_and_nothing_else_is() {
        let commands: Vec<&str> =
            include_str!("commands.rs").split("#[tauri::command(async)]\npub fn ").skip(1).map(|c| c.split('(').next().unwrap()).collect();
        assert_eq!(commands.len(), 9);
        let capability: Value = serde_json::from_str(include_str!("../capabilities/default.json")).unwrap();
        let allowed = capability["permissions"].as_array().unwrap().iter().filter_map(Value::as_str);
        let allowed: Vec<&str> = allowed.filter(|p| !p.starts_with("core:window:allow-")).collect();
        let expected: Vec<String> = commands.iter().map(|c| format!("allow-{}", c.replace('_', "-"))).collect();
        assert_eq!(allowed, expected);
        for command in commands {
            assert!(include_str!("../build.rs").contains(&format!("\"{command}\"")), "{command} in build.rs");
        }
    }
}
