//! What to start, worked out before anything runs so that tests can read it.

use super::{vscode, App};
use crate::system;
use std::ffi::OsString;
use std::io;
use std::path::{Path, PathBuf};
use std::process::Command;

#[derive(Debug, PartialEq)]
pub struct Launch {
    program: PathBuf,
    args: Vec<OsString>,
    env: Vec<(&'static str, PathBuf)>,
}

/// Tells the Claude extension of VS Code where to keep everything, the sign-in too.
const CLAUDE_FOLDER: &str = "CLAUDE_CONFIG_DIR";

/// Where Codex keeps an account's sign-in and settings.
pub fn codex_home(folder: &Path) -> PathBuf {
    folder.join("home")
}

fn join(start: &str, path: &Path) -> OsString {
    let mut text = OsString::from(start);
    text.push(path);
    text
}

impl Launch {
    /// `folder` is the account's own one; without it the app opens normally.
    pub fn of(app: App, program: PathBuf, folder: Option<&Path>) -> Launch {
        let mut launch = Launch { program, args: vec![], env: vec![] };
        if let Some(folder) = folder {
            let window = app.window_folder(folder);
            launch.args.push(join("--user-data-dir=", &window));
            match app {
                App::Claude => {}
                App::Codex => launch.env = vec![("CODEX_HOME", codex_home(folder)), ("CODEX_ELECTRON_USER_DATA_PATH", window)],
                App::VsCode => {
                    launch.args.push(join("--shared-data-dir=", &vscode::shared(folder)));
                    launch.env = vec![(CLAUDE_FOLDER, vscode::claude(folder))];
                }
            }
        }
        // An open VS Code would add an empty window instead of coming forward. On a Mac the normal
        // one comes forward by itself.
        if app == App::VsCode && (folder.is_some() || !cfg!(target_os = "macos")) {
            launch.args.push("--reuse-window".into());
        }
        if cfg!(target_os = "macos") {
            launch.through_open()
        } else {
            launch
        }
    }

    /// On a Mac, apps are started through `open`: -n starts another copy.
    fn through_open(self) -> Launch {
        let another = !self.args.is_empty();
        let mut args: Vec<OsString> = vec![];
        if another {
            args.push("-n".into());
        }
        for (name, value) in &self.env {
            args.extend(["--env".into(), join(&format!("{name}="), value)]);
        }
        args.extend(["-a".into(), self.program.into_os_string()]);
        if another {
            args.push("--args".into());
            args.extend(self.args);
        }
        Launch { program: "/usr/bin/open".into(), args, env: vec![] }
    }

    pub fn start(&self) -> io::Result<()> {
        let mut command = Command::new(&self.program);
        for name in not_to_pass_on(std::env::vars_os().map(|(name, _)| name)) {
            command.env_remove(name);
        }
        if std::env::var_os(CLAUDE_FOLDER).is_some_and(|folder| is_an_accounts(Path::new(&folder))) {
            command.env_remove(CLAUDE_FOLDER);
        }
        command.args(&self.args).envs(self.env.iter().map(|(name, value)| (name, value)));
        system::start(&mut command)
    }
}

/// Whether this Claude folder is the one of a VS Code account: this program was then started from
/// a terminal in there, and what it opens is for another account. One set by the user isn't.
fn is_an_accounts(claude: &Path) -> bool {
    claude.parent().is_some_and(|folder| vscode::claude(folder) == claude && App::VsCode.has_used(folder))
}

/// Started from a terminal inside Claude, Codex or VS Code, this program is given what they tell their own
/// tools: whose session it is, tokens to reach it, the folder in use. An app opened with another
/// account must not hear any of it. What the user set for every program stays.
fn not_to_pass_on(names: impl Iterator<Item = OsString>) -> Vec<OsString> {
    /// What only a program started by the app has, and how the names of the rest begin.
    const TOLD_BY_AN_APP: [(&str, &str); 5] = [
        ("CLAUDECODE", "CLAUDE"),
        ("CLAUDE_CODE_SESSION_ID", "CLAUDE"),
        ("CODEX_ELECTRON_USER_DATA_PATH", "CODEX_"),
        ("VSCODE_PID", "VSCODE_"),
        ("VSCODE_GIT_IPC_HANDLE", "VSCODE_"),
    ];
    let names: Vec<OsString> = names.collect();
    let told: Vec<&str> = TOLD_BY_AN_APP.into_iter().filter(|(sign, _)| names.iter().any(|n| n == sign)).map(|(_, start)| start).collect();
    // The last one would turn the app into a plain Node, without a window.
    let private = |name: &str| told.iter().any(|start| name.starts_with(start)) || name == "ELECTRON_RUN_AS_NODE";
    names.into_iter().filter(|n| n.to_str().is_some_and(private)).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn text(launch: &Launch) -> Vec<String> {
        launch.args.iter().map(|a| a.to_string_lossy().into_owned()).collect()
    }

    #[test]
    fn main_account_opens_the_app_untouched() {
        for app in App::ALL {
            let launch = Launch::of(app, "program".into(), None);
            assert!(launch.env.is_empty());
            assert!(!text(&launch).iter().any(|a| a.contains("user-data-dir")));
        }
    }

    #[test]
    fn each_account_gets_its_own_folder() {
        let claude = Launch::of(App::Claude, "program".into(), Some(Path::new("one")));
        assert!(text(&claude).contains(&"--user-data-dir=one".to_string()));
        let codex = Launch::of(App::Codex, "program".into(), Some(Path::new("two")));
        let window = Path::new("two").join("window");
        assert!(text(&codex).contains(&format!("--user-data-dir={}", window.display())));
        let home = Path::new("two").join("home");
        let told = codex.env.contains(&("CODEX_HOME", home.clone())) || text(&codex).contains(&format!("CODEX_HOME={}", home.display()));
        assert!(told, "Codex must be told where its sign-in goes, or it would use the main one");
    }

    #[test]
    fn a_vs_code_account_shares_no_sign_in_with_the_others() {
        let folder = Path::new("three");
        let code = Launch::of(App::VsCode, "program".into(), Some(folder));
        for (option, own) in [("--user-data-dir", "window"), ("--shared-data-dir", "shared")] {
            assert!(text(&code).contains(&format!("{option}={}", folder.join(own).display())), "{option}");
        }
        let claude = folder.join("claude");
        let told = code.env.contains(&("CLAUDE_CONFIG_DIR", claude.clone())) || text(&code).contains(&format!("CLAUDE_CONFIG_DIR={}", claude.display()));
        assert!(told, "the Claude extension would use the normal account");
        assert!(text(&code).contains(&"--reuse-window".to_string()));
    }

    #[test]
    fn a_vs_code_accounts_claude_folder_goes_no_further() {
        let root = crate::testing::Folder::new();
        let claude = vscode::claude(root.path());
        assert!(!is_an_accounts(&claude), "a folder that the user chose");
        std::fs::create_dir_all(root.path().join("window")).unwrap();
        std::fs::write(root.path().join("window").join("Local State"), "{}").unwrap();
        assert!(is_an_accounts(&claude));
        assert!(!is_an_accounts(&root.path().join("other")));
    }

    #[test]
    fn mac_starts_another_copy_only_for_an_account_with_a_folder() {
        let launch = |args: Vec<OsString>, env| Launch { program: "/Applications/X.app".into(), args, env }.through_open();
        let one = launch(vec!["--flag".into()], vec![("A", "/b".into())]);
        assert_eq!(text(&one), ["-n", "--env", "A=/b", "-a", "/Applications/X.app", "--args", "--flag"]);
        assert_eq!(text(&launch(vec![], vec![])), ["-a", "/Applications/X.app"]);
    }

    #[test]
    fn what_an_app_told_its_own_tools_stays_with_it() {
        let left_out = |names: &[&str]| not_to_pass_on(names.iter().map(OsString::from)).into_iter().map(|n| n.into_string().unwrap()).collect::<Vec<_>>();
        let inside_claude = ["PATH", "CLAUDECODE", "CLAUDE_CODE_MESSAGING_TOKEN", "CLAUDE_CODE_USER_EMAIL", "CODEX_HOME"];
        assert_eq!(left_out(&inside_claude), &inside_claude[1..4]);
        let inside_codex = ["CODEX_HOME", "CODEX_ELECTRON_USER_DATA_PATH", "PATH", "CLAUDE_CODE_GIT_BASH_PATH"];
        assert_eq!(left_out(&inside_codex), &inside_codex[..2]);
        let inside_vs_code = ["VSCODE_GIT_IPC_HANDLE", "VSCODE_IPC_HOOK", "PATH"];
        assert_eq!(left_out(&inside_vs_code), &inside_vs_code[..2]);
        let set_by_the_user = ["PATH", "CLAUDE_CODE_GIT_BASH_PATH", "CODEX_HOME", "ANTHROPIC_API_KEY", "CLAUDE_CONFIG_DIR", "VSCODE_PORTABLE"];
        assert!(left_out(&set_by_the_user).is_empty());
        assert_eq!(left_out(&["ELECTRON_RUN_AS_NODE"]), ["ELECTRON_RUN_AS_NODE"]);
    }
}
