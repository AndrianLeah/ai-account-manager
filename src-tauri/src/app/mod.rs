//! The apps that can be opened, and how each one is told to use an account's own folder.
//!
//! The sign-ins live inside those folders (or in the system's keychain), written by the apps
//! themselves. Nothing here opens them.

mod launch;
mod vscode;

use crate::system::{self, make_private, real};
use launch::Launch;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum App {
    Claude,
    Codex,
    VsCode,
}

impl App {
    pub const ALL: [App; 3] = [App::Claude, App::Codex, App::VsCode];

    pub fn name(self) -> &'static str {
        match self {
            App::Claude => "Claude",
            App::Codex => "Codex",
            App::VsCode => "VS Code",
        }
    }

    /// How the saved list and the accounts' folders call it.
    pub fn id(self) -> &'static str {
        match self {
            App::Claude => "claude",
            App::Codex => "codex",
            App::VsCode => "vscode",
        }
    }

    /// Where the app is installed, if it is.
    fn program(self) -> Option<PathBuf> {
        system::places(self).into_iter().find(|p| p.symlink_metadata().is_ok())
    }

    pub fn installed() -> Vec<App> {
        App::ALL.into_iter().filter(|a| a.program().is_some()).collect()
    }

    /// The installed apps that have been used the normal way. The others have no normal sign-in yet.
    pub fn used() -> Vec<App> {
        let main_is_used = |app: &App| system::main_folder(*app).is_some_and(|main| is_used(&main));
        App::installed().into_iter().filter(main_is_used).collect()
    }

    /// Whether this is the folder of the app's normal sign-in, or one around it.
    pub fn is_main(self, folder: &Path) -> bool {
        system::main_folder(self).is_some_and(|main| main.starts_with(folder) || real(&main).starts_with(real(folder)))
    }

    /// The part of an account's folder that holds the app's window data (and its lock).
    pub fn window_folder(self, folder: &Path) -> PathBuf {
        match self {
            App::Claude => folder.to_path_buf(),
            App::Codex | App::VsCode => folder.join("window"),
        }
    }

    /// Whether the app runs with this account. Without a folder it is the normal sign-in.
    pub fn is_running(self, folder: Option<&Path>) -> bool {
        let window = folder.map(|f| self.window_folder(f)).or_else(|| system::main_folder(self));
        window.is_some_and(|w| match self {
            App::Claude | App::Codex => system::is_locked(&w),
            App::VsCode => vscode::is_running(&w),
        })
    }

    /// Whether the app has ever used this account's folder.
    pub fn has_used(self, folder: &Path) -> bool {
        is_used(&self.window_folder(folder))
    }

    /// Opens the app with an account, or brings its window forward when it is already open.
    pub fn open(self, folder: Option<&Path>) -> Result<(), String> {
        let program = self.program().ok_or_else(|| system::not_found(self))?;
        if let Some(folder) = folder {
            self.prepare(folder)?;
        }
        Launch::of(self, program, folder).start().map_err(|e| format!("{} couldn't be opened: {e}", self.name()))
    }

    fn prepare(self, folder: &Path) -> Result<(), String> {
        make_private(folder)?;
        make_private(&self.window_folder(folder))?;
        match self {
            App::Claude => Ok(()),
            App::Codex => {
                let home = launch::codex_home(folder);
                make_private(&home)?;
                prefer_keychain(&home);
                Ok(())
            }
            App::VsCode => vscode::prepare(folder),
        }
    }
}

/// Every folder that an app has used for its window has this file.
fn is_used(window: &Path) -> bool {
    window.join("Local State").is_file()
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
    fn codex_settings_already_there_are_kept() {
        let folder = Folder::new();
        App::Codex.prepare(folder.path()).unwrap();
        let file = launch::codex_home(folder.path()).join("config.toml");
        assert!(std::fs::read_to_string(&file).unwrap().contains("\"auto\""));
        std::fs::write(&file, "mine").unwrap();
        App::Codex.prepare(folder.path()).unwrap();
        assert_eq!(std::fs::read_to_string(&file).unwrap(), "mine");
    }

    #[test]
    #[cfg(unix)]
    fn only_this_user_can_open_an_accounts_folder() {
        use std::os::unix::fs::PermissionsExt;
        let folder = Folder::new();
        let account = folder.path().join("accounts").join("codex-1");
        App::Codex.prepare(&account).unwrap();
        for made in [&account, &account.join("window"), &account.join("home")] {
            assert_eq!(std::fs::metadata(made).unwrap().permissions().mode() & 0o777, 0o700, "{}", made.display());
        }
    }

    #[test]
    fn the_id_is_the_one_in_the_saved_list() {
        for app in App::ALL {
            assert_eq!(serde_json::to_value(app).unwrap(), app.id());
        }
    }

    #[test]
    fn the_normal_sign_in_is_recognised_however_its_folder_is_written() {
        for app in App::ALL {
            let Some(main) = system::main_folder(app) else { continue };
            for folder in [main.as_path(), main.parent().unwrap()] {
                assert!(app.is_main(folder), "{}", folder.display());
            }
            #[cfg(windows)]
            if main.exists() {
                assert!(app.is_main(Path::new(&main.to_string_lossy().to_uppercase())));
            }
            assert!(!app.is_main(&main.join("inside")));
            assert!(!app.is_main(&std::env::temp_dir().join("another")));
        }
    }
}
