use super::Look;
use crate::app::App;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Account {
    pub id: String,
    pub name: String,
    pub app: App,
    /// The account's own folder. None: the app's normal sign-in.
    pub folder: Option<PathBuf>,
    #[serde(flatten)]
    pub look: Look,
    /// Its app was started at least once, so its folder should be there.
    #[serde(default)]
    pub opened: bool,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Status {
    Running,
    Closed,
    /// The app has never used its folder: it will ask to sign in.
    New,
    /// Its folder was deleted or can't be reached: the sign-in is gone with it.
    Missing,
    /// The app isn't installed.
    Unavailable,
}

impl Account {
    /// `installed` are the apps found on this computer.
    pub fn status(&self, installed: &[App]) -> Status {
        let folder = self.folder.as_deref();
        if self.app.is_running(folder) {
            Status::Running
        } else if !installed.contains(&self.app) {
            Status::Unavailable
        } else if folder.is_none_or(|f| self.app.has_used(f)) {
            Status::Closed
        } else if self.opened && folder.is_some_and(|f| !f.is_dir()) {
            Status::Missing
        } else {
            Status::New
        }
    }
}

/// The name of an account's own folder. The app is in it, so that a lost list can be made again.
pub fn folder_name(app: App, id: &str) -> String {
    format!("{}-{id}", app.id())
}

/// The app and the id that a folder's name tells.
pub fn from_folder_name(folder: &Path) -> Option<(App, &str)> {
    let name = folder.file_name()?.to_str()?;
    let read = |app: App| name.strip_prefix(&folder_name(app, "")).filter(|id| !id.is_empty()).map(|id| (app, id));
    App::ALL.into_iter().find_map(read)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_folder_tells_its_app_and_id() {
        for app in App::ALL {
            let folder = Path::new("accounts").join(folder_name(app, "5f-1"));
            assert_eq!(from_folder_name(&folder), Some((app, "5f-1")));
        }
        for other in ["claude-", "claude", "other-5f1", "", "Claude-5f1"] {
            assert_eq!(from_folder_name(Path::new(other)), None, "{other}");
        }
    }
}
