mod apps;
mod bin_folder;
mod store;
mod update;

use apps::App;
use serde::Serialize;
use std::sync::Mutex;
use store::{Avatar, Look, Status, Store, View};
use tauri::{Manager, State, Url, WebviewUrl, WebviewWindowBuilder};

type Accounts<'a> = State<'a, Mutex<Store>>;

/// What the window is told about an account. The folder stays out of it.
#[derive(Serialize)]
struct Shown {
    id: String,
    name: String,
    app: App,
    #[serde(flatten)]
    look: Look,
    normal: bool,
    status: Status,
}

#[derive(Serialize)]
struct ShownApp {
    id: App,
    name: &'static str,
    installed: bool,
    normal_listed: bool,
}

#[derive(Serialize)]
struct ShownColour {
    name: &'static str,
    value: &'static str,
}

#[derive(Serialize)]
struct Everything {
    accounts: Vec<Shown>,
    apps: Vec<ShownApp>,
    avatars: &'static [Avatar],
    /// What a new account gets unless something else is chosen.
    free_look: Look,
    colours: Vec<ShownColour>,
    recent: Vec<String>,
    view: View,
    version: &'static str,
    system: &'static str,
    notice: Option<String>,
}

/// A panic in one command must not lock the others out.
fn lock<'a>(accounts: &'a Accounts) -> std::sync::MutexGuard<'a, Store> {
    accounts.lock().unwrap_or_else(|e| e.into_inner())
}

#[tauri::command(async)]
fn state(accounts: Accounts) -> Everything {
    let mut store = lock(&accounts);
    let installed: Vec<App> = apps::ALL.into_iter().filter(|a| a.installed().is_some()).collect();
    let problem = store.add_installed(&installed).err();
    let notice = store.notice.take().or(problem);
    Everything {
        accounts: store
            .accounts
            .iter()
            .map(|a| Shown { id: a.id.clone(), name: a.name.clone(), app: a.app, look: a.look.clone(), normal: a.folder.is_none(), status: store.status(a) })
            .collect(),
        apps: apps::ALL.into_iter().map(|a| ShownApp { id: a, name: a.name(), installed: installed.contains(&a), normal_listed: store.has_main(a) }).collect(),
        avatars: store::avatars(),
        free_look: store.free_look(),
        colours: store::COLOURS.into_iter().map(|(name, value)| ShownColour { name, value }).collect(),
        recent: store.recent.clone(),
        view: store.view.clone(),
        version: env!("CARGO_PKG_VERSION"),
        system: std::env::consts::OS,
        notice,
    }
}

#[tauri::command(async)]
fn open(accounts: Accounts, id: String) -> Result<(), String> {
    lock(&accounts).open(&id)
}

#[tauri::command(async)]
fn add(accounts: Accounts, name: String, app: App, normal: bool, look: Look) -> Result<String, String> {
    lock(&accounts).add(&name, app, normal, look)
}

#[tauri::command(async)]
fn edit(accounts: Accounts, id: String, name: String, look: Look) -> Result<(), String> {
    lock(&accounts).edit(&id, &name, look)
}

#[tauri::command(async)]
fn remove(accounts: Accounts, id: String) -> Result<(), String> {
    lock(&accounts).remove(&id, bin_folder::discard)
}

#[tauri::command(async)]
fn set_view(accounts: Accounts, view: View) -> Result<(), String> {
    lock(&accounts).set_view(view)
}

#[tauri::command(async)]
fn check_update() -> Result<update::Answer, String> {
    update::check()
}

#[tauri::command(async)]
fn show_update() -> Result<(), String> {
    update::show()
}

/// The window only ever shows the launcher's own files.
fn is_own_page(url: &Url) -> bool {
    match url.scheme() {
        "tauri" => url.host_str() == Some("localhost"),
        "http" | "https" => url.host_str() == Some("tauri.localhost"),
        _ => false,
    }
}

/// Windows' browser engine can make requests of its own (safe-browsing lists, component updates).
/// They are turned off, and every address is made unreachable: the launcher's own files don't
/// come from the network.
#[cfg(windows)]
const ENGINE: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection \
    --disable-background-networking --disable-component-update --disable-sync --disable-domain-reliability \
    --no-pings --host-resolver-rules=\"MAP * ~NOTFOUND\"";

pub fn run() {
    let root = std::env::var_os("ACCOUNT_LAUNCHER_FOLDER").map(Into::into).or_else(|| Some(apps::home()?.join(".account-launcher")));
    let Some(root) = root else {
        eprintln!("Your home folder wasn't found.");
        std::process::exit(1);
    };
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }
        }))
        .manage(Mutex::new(Store::load(&root)))
        .invoke_handler(tauri::generate_handler![state, open, add, edit, remove, set_view, check_update, show_update])
        .setup(|app| {
            let window = WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("Account Launcher")
                .inner_size(1000.0, 700.0)
                .min_inner_size(560.0, 440.0)
                .center()
                .visible(false)
                .incognito(true)
                .on_navigation(is_own_page)
                .on_page_load(|window, _| {
                    let _ = window.show();
                });
            #[cfg(target_os = "macos")]
            let window = window.title_bar_style(tauri::TitleBarStyle::Overlay).hidden_title(true);
            #[cfg(not(target_os = "macos"))]
            let window = window.decorations(false);
            #[cfg(windows)]
            let window = window.additional_browser_args(ENGINE);
            window.build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("the launcher couldn't start");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_window_cant_leave_the_launcher() {
        for own in ["tauri://localhost/index.html", "http://tauri.localhost/", "https://tauri.localhost/index.html"] {
            assert!(is_own_page(&own.parse().unwrap()), "{own}");
        }
        for other in ["https://example.com", "http://localhost", "file:///c:/x", "https://tauri.localhost.example.com", "data:text/html,x"] {
            assert!(!is_own_page(&other.parse().unwrap()), "{other}");
        }
    }

    #[test]
    fn the_page_may_load_nothing_from_outside() {
        let config: serde_json::Value = serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        let policy = config["app"]["security"]["csp"].as_str().unwrap();
        assert!(policy.starts_with("default-src 'none'"));
        for part in policy.split([';', ' ']).filter(|p| p.contains("http") || p.contains('*')) {
            assert_eq!(part, "http://ipc.localhost");
        }
        for file in [include_str!("../../ui/index.html"), include_str!("../../ui/app.js"), include_str!("../../ui/style.css")] {
            let outside = file.replace("http://www.w3.org/2000/svg", "");
            assert!(!outside.contains("http:") && !outside.contains("https:") && !outside.contains("//cdn"));
        }
    }
}
