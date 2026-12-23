//! What is particular to VS Code. One account needs three folders:
//!
//! - `window`: the settings and the other sign-ins;
//! - `shared`: the GitHub sign-in. Left to itself, every copy of VS Code keeps it in the same place
//!   but locks it with a key of its own, and deletes the one it can't unlock: two copies would sign
//!   each other out again and again;
//! - `claude`: the sign-in, history and rules of the Claude extension. Sharing them, one copy would
//!   show the account of the other.

use super::launch::{option, Told};
use super::App;
use crate::system::{self, make_private};
use std::fs;
use std::path::{Path, PathBuf};

/// Tells the Claude extension where to keep everything, the sign-in too.
pub const CLAUDE: &str = "CLAUDE_CONFIG_DIR";
/// Set by the extension's own settings, these would choose another account than this one.
const CHOOSES_AN_ACCOUNT: [&str; 3] = ["claudeCode.environmentVariables", CLAUDE, "ANTHROPIC_"];
/// An open VS Code would add an empty window instead of coming forward.
pub const COME_FORWARD: &str = "--reuse-window";

pub fn shared(folder: &Path) -> PathBuf {
    folder.join("shared")
}

pub fn claude(folder: &Path) -> PathBuf {
    folder.join("claude")
}

pub fn told(folder: &Path) -> Told {
    let window = App::VsCode.window_folder(folder);
    let args = vec![option("--user-data-dir", &window), option("--shared-data-dir", &shared(folder)), COME_FORWARD.into()];
    Told { args, env: vec![(CLAUDE, claude(folder))] }
}

/// VS Code writes the number of its process in `code.lock`. After a crash the file stays, and the
/// number may by then be another program's.
pub fn is_running(window: &Path) -> bool {
    let process = fs::read_to_string(window.join("code.lock")).ok().and_then(|text| text.trim().parse().ok());
    process.and_then(system::program_of).is_some_and(|program| is_vs_code(&program))
}

/// On a Mac the program inside the app has another name.
fn is_vs_code(program: &Path) -> bool {
    let name = program.file_name().map(|name| name.to_string_lossy().to_lowercase());
    name.is_some_and(|name| name == "code" || name == "code.exe") || program.components().any(|part| part.as_os_str() == "Visual Studio Code.app")
}

pub fn prepare(folder: &Path) -> Result<(), String> {
    make_private(&shared(folder))?;
    make_private(&claude(folder))?;
    if !App::VsCode.has_used(folder) {
        let settings = system::main_folder(App::VsCode).map(|main| main.join("User"));
        start_like(folder, settings.as_deref(), system::home().map(|home| home.join(".claude")).as_deref());
    }
    Ok(())
}

/// A new account starts with a copy of what the user is used to: VS Code's settings, shortcuts and
/// snippets, and the rules for Claude. Never a file where either keeps sign-ins, nor settings that
/// choose an account or can't be read to find out. Whatever isn't copied is only a default to set
/// again, so it stops nothing.
fn start_like(folder: &Path, settings: Option<&Path>, rules: Option<&Path>) {
    let to = App::VsCode.window_folder(folder).join("User");
    if let Some(from) = settings {
        let harmless = fs::read_to_string(from.join("settings.json")).is_ok_and(|text| !CHOOSES_AN_ACCOUNT.iter().any(|c| text.contains(c)));
        if harmless {
            copy_new(&from.join("settings.json"), &to);
        }
        copy_new(&from.join("keybindings.json"), &to);
        for snippet in fs::read_dir(from.join("snippets")).into_iter().flatten().flatten() {
            copy_new(&snippet.path(), &to.join("snippets"));
        }
    }
    if let Some(from) = rules {
        copy_new(&from.join("CLAUDE.md"), &claude(folder));
    }
}

fn copy_new(file: &Path, to: &Path) {
    let Some(copy) = file.file_name().map(|name| to.join(name)) else { return };
    if file.is_file() && !copy.exists() && make_private(to).is_ok() {
        let _ = fs::copy(file, copy);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::Folder;

    fn write(file: PathBuf, text: &str) {
        fs::create_dir_all(file.parent().unwrap()).unwrap();
        fs::write(file, text).unwrap();
    }

    #[test]
    fn a_new_account_starts_like_the_normal_one_without_its_sign_ins() {
        let root = Folder::new();
        let (user, rules, account) = (root.path().join("User"), root.path().join(".claude"), root.path().join("account"));
        for name in ["settings.json", "keybindings.json", "snippets/rust.json", "mcp.json", "globalStorage/state.vscdb"] {
            write(user.join(name), "mine");
        }
        for name in ["CLAUDE.md", ".credentials.json", "settings.json"] {
            write(rules.join(name), "mine");
        }
        start_like(&account, Some(&user), Some(&rules));
        let new = account.join("window").join("User");
        for copied in ["settings.json", "keybindings.json", "snippets/rust.json"] {
            assert_eq!(fs::read_to_string(new.join(copied)).unwrap(), "mine", "{copied}");
        }
        assert!(claude(&account).join("CLAUDE.md").is_file());
        for left in [new.join("mcp.json"), new.join("globalStorage"), claude(&account).join(".credentials.json"), claude(&account).join("settings.json")] {
            assert!(!left.exists(), "{} isn't to be copied", left.display());
        }
        write(new.join("settings.json"), "changed since");
        start_like(&account, Some(&user), Some(&rules));
        assert_eq!(fs::read_to_string(new.join("settings.json")).unwrap(), "changed since");
    }

    #[test]
    fn settings_that_choose_an_account_arent_copied() {
        for setting in CHOOSES_AN_ACCOUNT {
            let root = Folder::new();
            write(root.path().join("User").join("settings.json"), &format!("{{ \"{setting}\": 1 }}"));
            start_like(&root.path().join("account"), Some(&root.path().join("User")), None);
            assert!(!root.path().join("account/window/User/settings.json").exists(), "{setting}");
        }
    }

    #[test]
    fn settings_that_cant_be_read_arent_copied() {
        let root = Folder::new();
        let user = root.path().join("User");
        fs::create_dir_all(&user).unwrap();
        let in_two_bytes: Vec<u8> = "{ \"claudeCode.environmentVariables\": [\"é\"] }".encode_utf16().flat_map(u16::to_le_bytes).collect();
        fs::write(user.join("settings.json"), in_two_bytes).unwrap();
        start_like(&root.path().join("account"), Some(&user), None);
        assert!(!root.path().join("account/window/User/settings.json").exists(), "nobody knows which account they choose");
    }

    #[test]
    fn it_runs_only_while_the_process_in_its_lock_is_vs_code() {
        let root = Folder::new();
        assert!(!is_running(root.path()));
        for left_by_a_crash in ["", "not a number", "4294967294", &std::process::id().to_string()] {
            fs::write(root.path().join("code.lock"), left_by_a_crash).unwrap();
            assert!(!is_running(root.path()), "{left_by_a_crash:?}");
        }
        for program in ["/usr/share/code/code", "/Applications/Visual Studio Code.app/Contents/MacOS/Electron"] {
            assert!(is_vs_code(Path::new(program)), "{program}");
        }
        assert!(!is_vs_code(Path::new("/home/me/code/other")));
    }
}
