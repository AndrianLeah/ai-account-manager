//! What more than one test needs.

use crate::app::App;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};

/// A folder of its own for each test, deleted at the end.
pub struct Folder(PathBuf);

impl Folder {
    pub fn new() -> Folder {
        static NEXT: AtomicU32 = AtomicU32::new(0);
        let name = format!("ai-account-manager-{}-{}", std::process::id(), NEXT.fetch_add(1, Ordering::Relaxed));
        let folder = std::env::temp_dir().join(name);
        std::fs::create_dir_all(&folder).unwrap();
        Folder(folder)
    }
    pub fn path(&self) -> &Path {
        &self.0
    }
    /// Leaves in it what the app leaves in an account's folder that it has used.
    pub fn used_by(&self, app: App) {
        use_as(app, &self.0);
    }
}

/// The same, for a folder somewhere else.
pub fn use_as(app: App, folder: &Path) {
    let window = app.window_folder(folder);
    std::fs::create_dir_all(&window).unwrap();
    std::fs::write(window.join("Local State"), "{}").unwrap();
}

impl Drop for Folder {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}
