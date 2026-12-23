//! Takes the place of Claude, Codex and VS Code in tests/window/run.ts. It does what the test looks
//! at: notes what it was told, leaves the file every app leaves in a folder it uses, and holds the
//! lock until a file called `quit` appears there.

use std::path::PathBuf;
use std::{env, fs, thread, time::Duration};

fn main() {
    let told = env::args().find_map(|a| a.strip_prefix("--user-data-dir=").map(PathBuf::from));
    // Without a folder it is the normal sign-in, which the test never opens this way.
    let Some(folder) = told else { return fs::write(env::current_exe().unwrap().with_extension("alone"), "").unwrap() };
    let names = ["CODEX_HOME", "CODEX_ELECTRON_USER_DATA_PATH"];
    let heard = env::vars().filter(|(name, value)| names.contains(&name.as_str()) || name.starts_with("CLAUDE") || value.contains("secret"));
    let mut heard: Vec<String> = heard.map(|(name, value)| format!("{name}={value}")).collect();
    heard.extend(env::args().skip(1).filter(|a| !a.starts_with("--user-data-dir=")));
    fs::write(folder.join("heard.txt"), heard.join("\n")).unwrap();
    fs::write(folder.join("Local State"), "{}").unwrap();

    let mut options = fs::OpenOptions::new();
    options.write(true).create(true).truncate(true);
    #[cfg(windows)]
    std::os::windows::fs::OpenOptionsExt::share_mode(&mut options, 1);
    // VS Code has a way of its own to say that it is running: the number of its process.
    let is_code = env::current_exe().unwrap().ends_with("Code.exe");
    let lock = folder.join(if is_code { "code.lock" } else { "lockfile" });
    let _held = if is_code { fs::write(&lock, std::process::id().to_string()).map(|()| None) } else { options.open(&lock).map(Some) }.unwrap();
    for _ in 0..600 {
        if folder.join("quit").exists() {
            return;
        }
        thread::sleep(Duration::from_millis(100));
    }
}
