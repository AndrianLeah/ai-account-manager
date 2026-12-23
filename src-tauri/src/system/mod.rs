//! What each system does its own way, behind the same names: where the apps and their data are,
//! how to tell that one is running, the bin, the browser and this program's installer.

#[cfg_attr(windows, path = "windows.rs")]
#[cfg_attr(target_os = "macos", path = "macos.rs")]
#[cfg_attr(target_os = "linux", path = "linux.rs")]
mod this;
#[cfg(unix)]
mod unix;

pub use this::{is_locked, main_folder, open_page, places, program_of, start_installer, start_store_app, store_app, BIN, INSTALLER};

use crate::app::App;
use std::path::{Component, Path, PathBuf};
use std::process::{Command, Stdio};

pub fn home() -> Option<PathBuf> {
    std::env::var_os(if cfg!(windows) { "USERPROFILE" } else { "HOME" }).map(PathBuf::from)
}

/// Moves an account's folder to the bin. It is all there or not at all.
pub fn discard(folder: &Path) -> Result<(), String> {
    this::discard(folder).map_err(|why| format!("The account's folder couldn't be moved to the {BIN}, so nothing was removed. {why}"))
}

pub fn not_found(app: App) -> String {
    format!("{} wasn't found. {} The account's sign-in is still here.", app.name(), this::how_to_install(app))
}

/// Makes a folder that only this user can open. On Windows the user's folder already is.
pub fn make_private(folder: &Path) -> Result<(), String> {
    let mut builder = std::fs::DirBuilder::new();
    builder.recursive(true);
    #[cfg(unix)]
    std::os::unix::fs::DirBuilderExt::mode(&mut builder, 0o700);
    builder.create(folder).map_err(|e| format!("This folder can't be used: {} ({e})", folder.display()))
}

/// A whole path without `..`, which could lead somewhere else than it seems to.
pub fn is_plain(path: &Path) -> bool {
    path.is_absolute() && !path.components().any(|c| c == Component::ParentDir)
}

/// The path as the system writes it: one folder can be written in many ways (capital letters on
/// Windows, links). What doesn't exist stays as it is.
pub fn real(path: &Path) -> PathBuf {
    path.canonicalize().unwrap_or_else(|_| path.to_path_buf())
}

/// Starts a program and lets it go, whatever becomes of it.
pub fn start(command: &mut Command) -> std::io::Result<()> {
    let mut child = command.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).spawn()?;
    std::thread::spawn(move || child.wait());
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_path_with_a_way_back_isnt_plain() {
        let folder = std::env::temp_dir();
        assert!(is_plain(&folder) && is_plain(&folder.join("one").join("two")));
        for path in [folder.join("..").join("two"), folder.join("one").join(".."), "one".into(), "".into()] {
            assert!(!is_plain(&path), "{}", path.display());
        }
    }

    #[test]
    fn one_folder_written_in_two_ways_is_the_same() {
        let folder = std::env::temp_dir();
        assert_eq!(real(&folder.join(".").join("")), real(&folder));
        #[cfg(windows)]
        assert_eq!(real(Path::new(&folder.to_string_lossy().to_uppercase())), real(&folder));
        let gone = folder.join("ai-account-manager-was-never-here");
        assert_eq!(real(&gone), gone);
    }
}
