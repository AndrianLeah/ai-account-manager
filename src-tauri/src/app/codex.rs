//! What is particular to Codex. One account needs two folders: `window` for the window's data, and
//! `home` for the sign-in and the settings.

use super::launch::{option, Told};
use super::App;
use crate::system::make_private;
use std::path::{Path, PathBuf};

/// Tells Codex and its tools where the sign-in and the settings are.
pub const HOME: &str = "CODEX_HOME";

pub fn home(folder: &Path) -> PathBuf {
    folder.join("home")
}

/// The window's folder is told twice: the option is for the browser engine inside Codex, and the
/// variable for what Codex itself keeps there.
pub fn told(folder: &Path) -> Told {
    let window = App::Codex.window_folder(folder);
    Told { args: vec![option("--user-data-dir", &window)], env: vec![(HOME, home(folder)), ("CODEX_ELECTRON_USER_DATA_PATH", window)] }
}

pub fn prepare(folder: &Path) -> Result<(), String> {
    let home = home(folder);
    make_private(&home)?;
    prefer_keychain(&home);
    Ok(())
}

/// Codex can keep its sign-in in a plain text file. A new account is told to use the system's
/// credential store instead, when there is one. A file that is already there is left alone.
fn prefer_keychain(home: &Path) {
    use std::io::Write;
    let file = std::fs::OpenOptions::new().write(true).create_new(true).open(home.join("config.toml"));
    if let Ok(mut file) = file {
        let _ = file.write_all(b"cli_auth_credentials_store = \"auto\"\n");
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::Folder;

    #[test]
    fn settings_already_there_are_kept() {
        let folder = Folder::new();
        prepare(folder.path()).unwrap();
        let file = home(folder.path()).join("config.toml");
        assert!(std::fs::read_to_string(&file).unwrap().contains("\"auto\""));
        std::fs::write(&file, "mine").unwrap();
        prepare(folder.path()).unwrap();
        assert_eq!(std::fs::read_to_string(&file).unwrap(), "mine");
    }
}
