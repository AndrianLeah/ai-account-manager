use super::home;
pub use super::unix::{is_locked, not_found};
use crate::app::App;
use std::path::{Path, PathBuf};
use std::process::Command;

pub fn places(app: App) -> Vec<PathBuf> {
    match app {
        App::Claude => vec!["/usr/bin/claude-desktop".into()],
        App::Codex => vec![], // there is no desktop app for Linux to open
    }
}

pub fn main_folder(app: App) -> Option<PathBuf> {
    let settings = std::env::var_os("XDG_CONFIG_HOME").map(PathBuf::from).or_else(|| Some(home()?.join(".config")))?;
    Some(settings.join(app.name()))
}

pub fn discard(folder: &Path) -> Result<(), String> {
    let moved = Command::new("gio").args(["trash", "--"]).arg(folder).status().is_ok_and(|s| s.success());
    moved.then_some(()).ok_or_else(|| "The account's folder couldn't be moved to the trash, so nothing was removed.".into())
}

pub fn open_page(address: &str) -> bool {
    super::start(Command::new("xdg-open").arg(address)).is_ok()
}

/// Packages belong to each system's own tools: a new version is taken from its page.
pub const INSTALLER: Option<&str> = None;

pub fn start_installer(_: &Path) -> std::io::Result<()> {
    Err(std::io::ErrorKind::Unsupported.into())
}
