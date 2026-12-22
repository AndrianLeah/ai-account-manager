//! Takes the place of Claude and Codex in tests/window/run.mjs. It does what the test looks at:
//! notes what it was told, leaves the file every app leaves in a folder it uses, and holds the
//! lock until a file called `quit` appears there.

use std::path::PathBuf;
use std::{env, fs, thread, time::Duration};

fn main() {
    let told = env::args().find_map(|a| a.strip_prefix("--user-data-dir=").map(PathBuf::from));
    // Without a folder it would be the normal sign-in, which the test never opens.
    let Some(folder) = told else { return };
    let names = ["CODEX_HOME", "CODEX_ELECTRON_USER_DATA_PATH"];
    let heard = env::vars().filter(|(name, value)| names.contains(&name.as_str()) || name.starts_with("CLAUDE") || value.contains("secret"));
    let heard: Vec<String> = heard.map(|(name, value)| format!("{name}={value}")).collect();
    fs::write(folder.join("heard.txt"), heard.join("\n")).unwrap();
    fs::write(folder.join("Local State"), "{}").unwrap();

    let mut options = fs::OpenOptions::new();
    options.write(true).create(true).truncate(true);
    #[cfg(windows)]
    std::os::windows::fs::OpenOptionsExt::share_mode(&mut options, 1);
    let _lock = options.open(folder.join("lockfile")).unwrap();
    for _ in 0..600 {
        if folder.join("quit").exists() {
            return;
        }
        thread::sleep(Duration::from_millis(100));
    }
}
