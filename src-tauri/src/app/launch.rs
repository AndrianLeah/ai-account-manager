//! What to start, worked out before anything runs so that tests can read it.

use super::{codex, vscode, App};
use crate::system;
use std::ffi::{OsStr, OsString};
use std::io;
use std::path::{Path, PathBuf};
use std::process::Command;

/// What an app is told when it starts: its options, and the variables only it gets.
#[derive(Debug, Default, PartialEq)]
pub struct Told {
    pub args: Vec<OsString>,
    pub env: Vec<(&'static str, PathBuf)>,
}

#[derive(Debug, PartialEq)]
pub enum Launch {
    Program(PathBuf, Told),
    /// The system starts it by its id, as the Start menu does. It hears nothing from here.
    StoreApp(String),
}

/// `name=path`, as options and variables are written.
pub fn option(name: &str, path: &Path) -> OsString {
    let mut text = OsString::from(name);
    text.push("=");
    text.push(path);
    text
}

impl Launch {
    /// `folder` is the account's own one; without it the app opens normally.
    pub fn of(app: App, program: PathBuf, folder: Option<&Path>) -> Launch {
        let told = match (app, folder) {
            (App::Claude, Some(folder)) => Told { args: vec![option("--user-data-dir", &app.window_folder(folder))], env: vec![] },
            (App::Codex, Some(folder)) => codex::told(folder),
            (App::VsCode, Some(folder)) => vscode::told(folder),
            // On a Mac the normal one comes forward by itself.
            (App::VsCode, None) if !cfg!(target_os = "macos") => Told { args: vec![vscode::COME_FORWARD.into()], env: vec![] },
            (_, None) => match system::store_app(app) {
                Some(id) => return Launch::StoreApp(id),
                None => Told::default(),
            },
        };
        if cfg!(target_os = "macos") {
            Launch::through_open(program, told)
        } else {
            Launch::Program(program, told)
        }
    }

    /// On a Mac, apps are started through `open`: -n starts another copy.
    fn through_open(program: PathBuf, told: Told) -> Launch {
        let another = !told.args.is_empty();
        let mut args: Vec<OsString> = vec![];
        if another {
            args.push("-n".into());
        }
        for (name, value) in &told.env {
            args.extend(["--env".into(), option(name, value)]);
        }
        args.extend(["-a".into(), program.into_os_string()]);
        if another {
            args.push("--args".into());
            args.extend(told.args);
        }
        Launch::Program("/usr/bin/open".into(), Told { args, env: vec![] })
    }

    pub fn start(&self) -> io::Result<()> {
        let (program, told) = match self {
            Launch::StoreApp(id) => return system::start_store_app(id),
            Launch::Program(program, told) => (program, told),
        };
        let mut command = Command::new(program);
        for name in not_to_pass_on(std::env::vars_os().map(|(name, _)| name)) {
            command.env_remove(name);
        }
        for name in [codex::HOME, vscode::CLAUDE] {
            if std::env::var_os(name).is_some_and(|folder| is_an_accounts(name, &folder)) {
                command.env_remove(name);
            }
        }
        command.args(&told.args).envs(told.env.iter().map(|(name, value)| (name, value)));
        system::start(&mut command)
    }
}

/// Whether this variable leads into an account's folder: this program was then started from a
/// terminal in there, and what it opens is for another account. One set by the user doesn't.
fn is_an_accounts(name: &str, value: &OsStr) -> bool {
    let value = Path::new(value);
    value.parent().is_some_and(|folder| {
        let told = [(App::Codex, codex::told(folder)), (App::VsCode, vscode::told(folder))];
        told.iter().any(|(app, told)| told.env.iter().any(|(n, v)| *n == name && v == value) && app.has_used(folder))
    })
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

    /// All that the app hears, options and variables: on a Mac both are options of `open`.
    fn heard(launch: &Launch) -> Vec<String> {
        let Launch::Program(_, Told { args, env }) = launch else { return vec![] };
        let env = env.iter().map(|(name, value)| option(name, value));
        args.iter().cloned().chain(env).map(|text| text.to_string_lossy().into_owned()).collect()
    }

    fn told(name: &str, path: PathBuf) -> String {
        option(name, &path).into_string().unwrap()
    }

    #[test]
    fn main_account_opens_the_app_untouched() {
        for app in App::ALL {
            let heard = heard(&Launch::of(app, "program".into(), None));
            assert!(!heard.iter().any(|text| text.contains('=')), "{heard:?}");
        }
    }

    #[test]
    fn each_account_gets_its_own_folder() {
        let folder = Path::new("one");
        for app in App::ALL {
            let heard = heard(&Launch::of(app, "program".into(), Some(folder)));
            assert!(heard.contains(&told("--user-data-dir", app.window_folder(folder))), "{heard:?}");
        }
        let codex = heard(&Launch::of(App::Codex, "program".into(), Some(folder)));
        assert!(codex.contains(&told("CODEX_HOME", folder.join("home"))), "Codex would use the main sign-in: {codex:?}");
        assert!(codex.contains(&told("CODEX_ELECTRON_USER_DATA_PATH", folder.join("window"))), "{codex:?}");
    }

    #[test]
    fn a_vs_code_account_shares_no_sign_in_with_the_others() {
        let folder = Path::new("three");
        let code = heard(&Launch::of(App::VsCode, "program".into(), Some(folder)));
        assert!(code.contains(&told("--shared-data-dir", folder.join("shared"))), "{code:?}");
        assert!(code.contains(&told("CLAUDE_CONFIG_DIR", folder.join("claude"))), "the Claude extension would use the normal account: {code:?}");
        assert!(code.contains(&"--reuse-window".to_string()));
    }

    #[test]
    fn an_accounts_folder_goes_no_further() {
        for (app, name, inside) in [(App::VsCode, vscode::CLAUDE, "claude"), (App::Codex, codex::HOME, "home")] {
            let root = crate::testing::Folder::new();
            let own = root.path().join(inside);
            assert!(!is_an_accounts(name, own.as_os_str()), "a folder that the user chose");
            root.used_by(app);
            assert!(is_an_accounts(name, own.as_os_str()));
            assert!(!is_an_accounts(name, root.path().join("other").as_os_str()));
            assert!(!is_an_accounts("ANOTHER", own.as_os_str()));
        }
    }

    #[test]
    fn mac_starts_another_copy_only_for_an_account_with_a_folder() {
        let heard = |args, env| heard(&Launch::through_open("/Applications/X.app".into(), Told { args, env }));
        let one = heard(vec!["--flag".into()], vec![("A", "/b".into())]);
        assert_eq!(one, ["-n", "--env", "A=/b", "-a", "/Applications/X.app", "--args", "--flag"]);
        assert_eq!(heard(vec![], vec![]), ["-a", "/Applications/X.app"]);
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
