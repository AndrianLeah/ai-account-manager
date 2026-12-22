//! What macOS and Linux have in common.

use crate::app::App;
use std::path::Path;

/// `SingletonLock` is a link to "computer-process id".
pub fn is_locked(folder: &Path) -> bool {
    let Ok(target) = std::fs::read_link(folder.join("SingletonLock")) else { return false };
    let process = target.to_str().and_then(|t| t.rsplit('-').next()).and_then(|p| p.parse::<i32>().ok());
    process.is_some_and(is_alive)
}

fn is_alive(process: i32) -> bool {
    // SAFETY: signal 0 sends nothing, it only asks whether the process exists.
    process > 0 && (unsafe { libc::kill(process, 0) } == 0 || std::io::Error::last_os_error().raw_os_error() == Some(libc::EPERM))
}

/// How each app calls the folder of its normal sign-in.
pub fn folder_name(app: App) -> &'static str {
    match app {
        App::VsCode => "Code",
        App::Claude | App::Codex => app.name(),
    }
}

pub fn not_found(app: App) -> String {
    let name = app.name();
    format!("{name} wasn't found. Install it, then open the account again. Its sign-in is still here.")
}
