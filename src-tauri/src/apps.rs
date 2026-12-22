//! The apps the launcher can open, and how each one is told to use an account's own folder.
//!
//! The sign-ins live inside those folders (or in the system's keychain), written by the apps
//! themselves. Nothing here opens them.

use serde::{Deserialize, Serialize};
use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum App {
    Claude,
    Codex,
}

pub const ALL: [App; 2] = [App::Claude, App::Codex];

/// What to start, worked out before anything runs so that tests can read it.
#[derive(Debug, PartialEq)]
pub struct Launch {
    pub program: PathBuf,
    pub args: Vec<OsString>,
    pub env: Vec<(&'static str, PathBuf)>,
}

impl App {
    pub fn name(self) -> &'static str {
        match self {
            App::Claude => "Claude",
            App::Codex => "Codex",
        }
    }

    /// Where the app is installed, if it is.
    pub fn installed(self) -> Option<PathBuf> {
        self.places().into_iter().find(|p| p.symlink_metadata().is_ok())
    }

    #[cfg(windows)]
    fn places(self) -> Vec<PathBuf> {
        // Aliases of the Microsoft Store apps: no version in the path, so updates keep them.
        let alias = match self {
            App::Claude => "claude-desktop.exe",
            App::Codex => "chatgpt-desktop.exe",
        };
        local_data().map(|d| d.join(r"Microsoft\WindowsApps").join(alias)).into_iter().collect()
    }

    #[cfg(target_os = "macos")]
    fn places(self) -> Vec<PathBuf> {
        let names: &[&str] = match self {
            App::Claude => &["Claude.app"],
            App::Codex => &["Codex.app", "ChatGPT.app"],
        };
        let mut folders = vec![PathBuf::from("/Applications")];
        folders.extend(home().map(|h| h.join("Applications")));
        folders.iter().flat_map(|f| names.iter().map(move |n| f.join(n))).collect()
    }

    #[cfg(target_os = "linux")]
    fn places(self) -> Vec<PathBuf> {
        match self {
            App::Claude => vec!["/usr/bin/claude-desktop".into()],
            App::Codex => vec![], // there is no desktop app for Linux to open
        }
    }

    /// The folder the app uses when it is opened normally.
    pub fn main_folder(self) -> Option<PathBuf> {
        #[cfg(windows)]
        return match self {
            App::Claude => first_child(&local_data()?.join("Claude-Data"), "claude_"),
            App::Codex => {
                let package = first_child(&local_data()?.join("Packages"), "OpenAI.Codex_")?;
                Some(package.join(r"LocalCache\Roaming\Codex\web\Codex"))
            }
        };
        #[cfg(target_os = "macos")]
        return Some(home()?.join("Library/Application Support").join(self.name()));
        #[cfg(target_os = "linux")]
        return Some(std::env::var_os("XDG_CONFIG_HOME").map(PathBuf::from).or_else(|| Some(home()?.join(".config")))?.join(self.name()));
    }

    /// Whether this is the folder of the app's normal sign-in, or one around it.
    pub fn is_main(self, folder: &Path) -> bool {
        self.main_folder().is_some_and(|main| main.starts_with(folder))
    }

    /// The part of an account's folder that holds the app's window data (and its lock).
    fn window_folder(self, folder: &Path) -> PathBuf {
        match self {
            App::Claude => folder.to_path_buf(),
            App::Codex => folder.join("window"),
        }
    }

    /// `folder` is the account's own one; without it the app opens normally.
    pub fn launch(self, program: PathBuf, folder: Option<&Path>) -> Launch {
        let mut args: Vec<OsString> = vec![];
        let mut env = vec![];
        if let Some(folder) = folder {
            let window = self.window_folder(folder);
            let mut flag = OsString::from("--user-data-dir=");
            flag.push(&window);
            args.push(flag);
            if self == App::Codex {
                env.push(("CODEX_HOME", folder.join("home")));
                env.push(("CODEX_ELECTRON_USER_DATA_PATH", window));
            }
        }
        if cfg!(target_os = "macos") {
            return mac_open(program, args, env);
        }
        Launch { program, args, env }
    }

    /// Opens the app with an account, or brings its window forward when it is already open.
    pub fn open(self, folder: Option<&Path>) -> Result<(), String> {
        let program = self.installed().ok_or_else(|| self.missing())?;
        if let Some(folder) = folder {
            make_private(folder)?;
            make_private(&self.window_folder(folder))?;
            if self == App::Codex {
                let home = folder.join("home");
                make_private(&home)?;
                prefer_keychain(&home);
            }
        }
        let launch = self.launch(program, folder);
        let mut command = Command::new(&launch.program);
        command.args(&launch.args).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());
        for (name, value) in &launch.env {
            command.env(name, value);
        }
        let mut child = command.spawn().map_err(|e| format!("{} couldn't be opened: {e}", self.name()))?;
        std::thread::spawn(move || child.wait());
        Ok(())
    }

    fn missing(self) -> String {
        let name = self.name();
        if cfg!(windows) {
            format!(
                "{name} wasn't found. Install it from the Microsoft Store. If it is already installed, turn it on in \
                 Windows Settings: Apps, Advanced app settings, App execution aliases. The account's sign-in is still here."
            )
        } else {
            format!("{name} wasn't found. Install it, then open the account again. Its sign-in is still here.")
        }
    }

    pub fn is_running(self, folder: Option<&Path>) -> bool {
        match folder {
            Some(folder) => is_locked(&self.window_folder(folder)),
            None => self.main_folder().is_some_and(|f| is_locked(&f)),
        }
    }

    /// Whether the app has ever used this folder: every one it has used has this file.
    pub fn has_used(self, folder: &Path) -> bool {
        self.window_folder(folder).join("Local State").is_file()
    }
}

/// On a Mac, apps are started through `open`: -n starts another copy.
fn mac_open(program: PathBuf, app_args: Vec<OsString>, env: Vec<(&'static str, PathBuf)>) -> Launch {
    let mut args: Vec<OsString> = vec![];
    if !app_args.is_empty() {
        args.push("-n".into());
    }
    for (name, value) in env {
        let mut pair = OsString::from(format!("{name}="));
        pair.push(value);
        args.extend(["--env".into(), pair]);
    }
    args.extend(["-a".into(), program.into_os_string()]);
    if !app_args.is_empty() {
        args.push("--args".into());
        args.extend(app_args);
    }
    Launch { program: "/usr/bin/open".into(), args, env: vec![] }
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

/// Makes a folder that only this user can open. On Windows the user's folder already is.
pub fn make_private(folder: &Path) -> Result<(), String> {
    let mut builder = std::fs::DirBuilder::new();
    builder.recursive(true);
    #[cfg(unix)]
    std::os::unix::fs::DirBuilderExt::mode(&mut builder, 0o700);
    builder.create(folder).map_err(|e| format!("This folder can't be used: {} ({e})", folder.display()))
}

/// Windows: the app holds `lockfile` open for writing for as long as it runs.
#[cfg(windows)]
pub fn is_locked(folder: &Path) -> bool {
    use std::io::ErrorKind;
    let file = folder.join("lockfile");
    match std::fs::OpenOptions::new().read(true).write(true).open(file) {
        Ok(_) => false,
        Err(e) => e.kind() != ErrorKind::NotFound,
    }
}

/// Mac and Linux: `SingletonLock` is a link to "computer-process id".
#[cfg(unix)]
pub fn is_locked(folder: &Path) -> bool {
    let Ok(target) = std::fs::read_link(folder.join("SingletonLock")) else { return false };
    let Some(pid) = target.to_str().and_then(|t| t.rsplit('-').next()).and_then(|p| p.parse::<i32>().ok()) else {
        return false;
    };
    // SAFETY: signal 0 sends nothing, it only asks whether the process exists.
    pid > 0 && (unsafe { libc::kill(pid, 0) } == 0 || std::io::Error::last_os_error().raw_os_error() == Some(libc::EPERM))
}

#[cfg(windows)]
fn first_child(folder: &Path, prefix: &str) -> Option<PathBuf> {
    std::fs::read_dir(folder).ok()?.flatten().map(|e| e.path()).find(|p| p.file_name().and_then(|n| n.to_str()).is_some_and(|n| n.starts_with(prefix)))
}

#[cfg(windows)]
fn local_data() -> Option<PathBuf> {
    std::env::var_os("LOCALAPPDATA").map(PathBuf::from)
}

pub fn home() -> Option<PathBuf> {
    std::env::var_os(if cfg!(windows) { "USERPROFILE" } else { "HOME" }).map(PathBuf::from)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn text(launch: &Launch) -> Vec<String> {
        launch.args.iter().map(|a| a.to_string_lossy().into_owned()).collect()
    }

    #[test]
    fn main_account_opens_the_app_untouched() {
        for app in ALL {
            let launch = app.launch("program".into(), None);
            assert!(launch.env.is_empty());
            assert!(!text(&launch).iter().any(|a| a.contains("user-data-dir")));
        }
    }

    #[test]
    fn each_account_gets_its_own_folder() {
        let claude = App::Claude.launch("program".into(), Some(Path::new("one")));
        assert!(text(&claude).contains(&"--user-data-dir=one".to_string()));
        let codex = App::Codex.launch("program".into(), Some(Path::new("two")));
        let window = Path::new("two").join("window");
        assert!(text(&codex).contains(&format!("--user-data-dir={}", window.display())));
        let home = format!("{}", Path::new("two").join("home").display());
        let told = codex.env.iter().any(|(n, v)| *n == "CODEX_HOME" && v.display().to_string() == home) || text(&codex).contains(&format!("CODEX_HOME={home}"));
        assert!(told, "Codex must be told where its sign-in goes, or it would use the main one");
    }

    #[test]
    fn codex_settings_already_there_are_kept() {
        let home = std::env::temp_dir().join(format!("launcher-codex-{}", std::process::id()));
        std::fs::create_dir_all(&home).unwrap();
        prefer_keychain(&home);
        let file = home.join("config.toml");
        assert!(std::fs::read_to_string(&file).unwrap().contains("\"auto\""));
        std::fs::write(&file, "mine").unwrap();
        prefer_keychain(&home);
        assert_eq!(std::fs::read_to_string(&file).unwrap(), "mine");
        std::fs::remove_dir_all(&home).unwrap();
    }

    #[test]
    fn mac_starts_another_copy_only_for_an_account_with_a_folder() {
        let one = mac_open("/Applications/X.app".into(), vec!["--flag".into()], vec![("A", "/b".into())]);
        assert_eq!(text(&one), ["-n", "--env", "A=/b", "-a", "/Applications/X.app", "--args", "--flag"]);
        let main = mac_open("/Applications/X.app".into(), vec![], vec![]);
        assert_eq!(text(&main), ["-a", "/Applications/X.app"]);
    }
}
