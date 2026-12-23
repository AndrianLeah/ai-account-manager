use super::home;
use super::unix::folder_name;
pub use super::unix::{how_to_install, is_locked, start_store_app, store_app};
use crate::app::App;
use std::path::{Path, PathBuf};
use std::process::Command;

pub fn places(app: App) -> Vec<PathBuf> {
    let names: &[&str] = match app {
        App::Claude => &["Claude.app"],
        App::Codex => &["Codex.app", "ChatGPT.app"],
        App::VsCode => &["Visual Studio Code.app"],
    };
    let folders = [Some(PathBuf::from("/")), home()].into_iter().flatten().map(|f| f.join("Applications"));
    folders.flat_map(|f| names.iter().map(move |n| f.join(n))).collect()
}

pub fn main_folder(app: App) -> Option<PathBuf> {
    Some(home()?.join("Library/Application Support").join(folder_name(app)))
}

/// The program that a process runs, if there is such a process.
pub fn program_of(process: u32) -> Option<PathBuf> {
    let mut path = [0u8; libc::PROC_PIDPATHINFO_MAXSIZE as usize];
    // SAFETY: the size given is the one of `path`.
    let length = unsafe { libc::proc_pidpath(process.try_into().ok()?, path.as_mut_ptr().cast(), path.len() as u32) };
    (length > 0).then(|| String::from_utf8_lossy(&path[..length as usize]).into_owned().into())
}

/// How this system calls the bin.
pub const BIN: &str = "Bin";

pub fn discard(folder: &Path) -> Result<(), String> {
    let name = folder.file_name().ok_or("This folder has no name.")?.to_string_lossy().into_owned();
    let bin = home().ok_or("Your home folder wasn't found.")?.join(".Trash");
    let free = std::iter::once(name.clone()).chain((2..).map(|n| format!("{name} {n}"))).map(|n| bin.join(n)).find(|p| !p.exists());
    std::fs::rename(folder, free.ok_or("There is no free name for it there.")?).map_err(|e| e.to_string())
}

pub fn open_page(address: &str) -> bool {
    super::start(Command::new("/usr/bin/open").arg(address)).is_ok()
}

/// How the name of this program's installer ends.
pub const INSTALLER: Option<&str> = Some("universal.dmg");

/// Shows the disk with the new version, to drag into Applications.
pub fn start_installer(file: &Path) -> std::io::Result<()> {
    super::start(Command::new("/usr/bin/open").arg(file))
}
