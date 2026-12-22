use super::*;
use std::cell::Cell;
use std::sync::atomic::{AtomicU32, Ordering};

/// A folder of its own for each test, deleted at the end.
struct Root(PathBuf);

impl Root {
    fn new() -> Root {
        static NEXT: AtomicU32 = AtomicU32::new(0);
        let n = NEXT.fetch_add(1, Ordering::Relaxed);
        let root = std::env::temp_dir().join(format!("launcher-store-{}-{n}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        Root(root)
    }
    fn load(&self) -> Store {
        Store::load(&self.0)
    }
}

impl Drop for Root {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

fn use_folder(store: &mut Store, id: &str) -> PathBuf {
    let account = store.accounts.iter_mut().find(|a| a.id == id).unwrap();
    account.opened = true;
    let folder = account.folder.clone().unwrap();
    let window = if account.app == App::Codex { folder.join("window") } else { folder.clone() };
    fs::create_dir_all(&window).unwrap();
    fs::write(window.join("Local State"), "{}").unwrap();
    store.save().unwrap();
    folder
}

fn delete(folder: &Path) -> Result<(), String> {
    fs::remove_dir_all(folder).map_err(|e| e.to_string())
}

#[test]
fn many_accounts_survive_a_restart() {
    let root = Root::new();
    let mut store = root.load();
    assert!(store.notice.is_none(), "a first start is not a problem to report");
    store.add_installed(&apps::ALL).unwrap();
    for n in 0..20 {
        store.add(&format!("Account \"{n}\" è"), if n % 2 == 0 { App::Claude } else { App::Codex }, false).unwrap();
    }
    let again = root.load();
    assert_eq!(again.accounts, store.accounts);
    assert_eq!(again.accounts.len(), 22);
    let folders: std::collections::HashSet<_> = again.accounts.iter().filter_map(|a| a.folder.clone()).collect();
    assert_eq!(folders.len(), 20, "every account has a folder of its own");
}

#[test]
fn names_are_checked() {
    let root = Root::new();
    let mut store = root.load();
    let id = store.add("  Work   one ", App::Claude, false).unwrap();
    assert_eq!(store.get(&id).unwrap().name, "Work one");
    assert!(store.add(" ", App::Claude, false).is_err());
    assert!(store.add("WORK ONE", App::Codex, false).is_err());
    assert!(store.add(&"x".repeat(MAX_NAME + 1), App::Claude, false).is_err());
    assert!(store.rename(&id, "work one").is_ok(), "its own name in another case");
    assert!(store.rename("gone", "New").is_err());
}

#[test]
fn a_normal_sign_in_taken_off_the_list_stays_off_and_is_never_deleted() {
    let root = Root::new();
    let mut store = root.load();
    store.add_installed(&[App::Claude]).unwrap();
    let id = store.accounts[0].id.clone();
    store.remove(&id, |_| panic!("the normal sign-in must not be touched")).unwrap();
    let mut store = root.load();
    store.add_installed(&[App::Claude]).unwrap();
    assert!(store.accounts.is_empty());
    store.add("Back", App::Claude, true).unwrap();
    assert!(store.add("Twice", App::Claude, true).is_err());
}

#[test]
fn a_deleted_folder_is_noticed_and_can_be_removed() {
    let root = Root::new();
    let mut store = root.load();
    let id = store.add("Work", App::Claude, false).unwrap();
    let folder = use_folder(&mut store, &id);
    assert!(store.get(&id).unwrap().app.has_used(&folder));
    delete(&folder).unwrap();
    let account = store.get(&id).unwrap().clone();
    if account.app.installed().is_some() {
        assert_eq!(store.status(&account), Status::Missing);
    }
    store.remove(&id, |_| panic!("there is nothing left to delete")).unwrap();
    assert!(root.load().accounts.is_empty());
}

#[test]
fn removing_deletes_only_the_accounts_folder() {
    let root = Root::new();
    let mut store = root.load();
    let id = store.add("Work", App::Codex, false).unwrap();
    let other = store.add("Other", App::Codex, false).unwrap();
    let folder = use_folder(&mut store, &id);
    let kept = use_folder(&mut store, &other);
    store.remove(&id, delete).unwrap();
    assert!(!folder.exists() && kept.exists());

    // A list edited by hand that points somewhere else must not delete it.
    let precious = root.0.join("precious");
    fs::create_dir_all(&precious).unwrap();
    store.accounts[0].folder = Some(precious.clone());
    store.remove(&other, |_| panic!("not a folder of ours")).unwrap();
    assert!(precious.exists());
}

#[test]
fn when_the_folder_cant_be_deleted_the_account_stays() {
    let root = Root::new();
    let mut store = root.load();
    let id = store.add("Work", App::Claude, false).unwrap();
    use_folder(&mut store, &id);
    assert!(store.remove(&id, |_| Err("in use".into())).is_err());
    assert_eq!(root.load().accounts.len(), 1);
}

#[test]
fn a_damaged_list_is_restored_from_the_previous_copy() {
    for damage in ["", "{ half a li", "[]", "{}", "null", "{\"accounts\": 3}", "\0\0\0"] {
        let root = Root::new();
        let mut store = root.load();
        store.add("Work", App::Claude, false).unwrap();
        store.add("Personal", App::Claude, false).unwrap();
        fs::write(list(&root.0), damage).unwrap();
        let store = root.load();
        assert!(store.notice.is_some(), "{damage:?} is reported");
        assert_eq!(store.accounts[0].name, "Work");
        let kept = fs::read_dir(&root.0).unwrap().flatten().any(|e| e.file_name().to_string_lossy().contains("damaged"));
        assert!(kept, "the damaged file is set aside, not lost");
    }
}

#[test]
fn a_lost_list_is_made_again_from_the_folders() {
    let root = Root::new();
    let mut store = root.load();
    let claude = store.add("Work", App::Claude, false).unwrap();
    let codex = store.add("Personal", App::Codex, false).unwrap();
    use_folder(&mut store, &claude);
    use_folder(&mut store, &codex);
    fs::remove_file(list(&root.0)).unwrap();
    fs::remove_file(previous(&root.0)).unwrap();
    let mut again = root.load();
    assert!(again.notice.is_some());
    let mut folders: Vec<_> = again.accounts.iter().map(|a| (a.app, a.id.clone())).collect();
    folders.sort_by_key(|(_, id)| id.clone());
    assert_eq!(folders, [(App::Claude, claude.clone()), (App::Codex, codex)]);
    again.rename(&claude, "Work").unwrap();
    assert!(root.load().notice.is_none(), "reported once");
}

#[test]
fn entries_from_a_newer_version_are_kept() {
    let root = Root::new();
    let mut store = root.load();
    store.add("Work", App::Claude, false).unwrap();
    let text = fs::read_to_string(list(&root.0)).unwrap();
    let text = text.replacen("\"accounts\": [", "\"accounts\": [{\"id\":\"z\",\"name\":\"Later\",\"app\":\"another\",\"folder\":null},", 1);
    fs::write(list(&root.0), text).unwrap();
    let mut store = root.load();
    assert_eq!(store.accounts.len(), 1);
    store.set_view(View { size: Size::Large, ..View::default() }).unwrap();
    assert!(fs::read_to_string(list(&root.0)).unwrap().contains("Later"));
    assert_eq!(root.load().view.size, Size::Large);
}

#[test]
fn nothing_changes_when_the_list_cant_be_saved() {
    let root = Root::new();
    let mut store = root.load();
    store.add("Work", App::Claude, false).unwrap();
    // A file where the launcher's folder should be: nothing can be written there.
    fs::remove_dir_all(&root.0).unwrap();
    fs::write(&root.0, "in the way").unwrap();
    assert!(store.add("Personal", App::Claude, false).is_err());
    assert_eq!(store.accounts.len(), 1);
    fs::remove_file(&root.0).unwrap();
}

#[test]
fn an_open_account_cant_be_removed() {
    let root = Root::new();
    let mut store = root.load();
    let id = store.add("Work", App::Claude, false).unwrap();
    let folder = use_folder(&mut store, &id);
    #[cfg(windows)]
    let _held = {
        use std::os::windows::fs::OpenOptionsExt;
        fs::OpenOptions::new().write(true).create(true).truncate(true).share_mode(1).open(folder.join("lockfile")).unwrap()
    };
    #[cfg(unix)]
    std::os::unix::fs::symlink(format!("my-pc-{}", std::process::id()), folder.join("SingletonLock")).unwrap();
    let calls = Cell::new(0);
    let answer = store.remove(&id, |_| {
        calls.set(calls.get() + 1);
        Ok(())
    });
    assert!(answer.unwrap_err().contains("Quit Claude"));
    assert_eq!(calls.get(), 0);
    assert_eq!(store.status(store.get(&id).unwrap()), Status::Running);
}

#[test]
fn a_lock_left_by_a_crash_doesnt_count() {
    let root = Root::new();
    let mut store = root.load();
    let id = store.add("Work", App::Claude, false).unwrap();
    let folder = use_folder(&mut store, &id);
    #[cfg(windows)]
    fs::write(folder.join("lockfile"), "").unwrap();
    #[cfg(unix)]
    std::os::unix::fs::symlink("my-pc-2147483600", folder.join("SingletonLock")).unwrap();
    assert!(!App::Claude.is_running(Some(&folder)));
}

#[test]
fn an_apps_normal_folder_is_never_deleted() {
    // A list edited by hand that calls the normal sign-in an extra account.
    for app in apps::ALL {
        let Some(main) = app.main_folder() else { continue };
        for folder in [main.clone(), main.parent().unwrap().to_path_buf()] {
            assert!(app.is_main(&folder), "{}", folder.display());
        }
        assert!(!app.is_main(&main.join("inside")));
        assert!(!app.is_main(&std::env::temp_dir().join("another")));
    }
}
