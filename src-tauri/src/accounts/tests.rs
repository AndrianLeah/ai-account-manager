use super::*;
use crate::testing::{use_as, Folder};
use std::collections::HashSet;
use std::fs;
use view::Size;

fn look(avatar: &str) -> Look {
    Look { avatar: avatar.into(), colour: Some(COLOURS[1].value.clone()) }
}

/// A list with the accounts named, and their ids.
fn list_of<const N: usize>(root: &Folder, accounts: [(&str, App); N]) -> (Accounts, [String; N]) {
    let mut list = Accounts::load(root.path());
    let ids = accounts.map(|(name, app)| list.add(name, app, false, look("cat")).unwrap());
    (list, ids)
}

/// Makes the account's folder as its app would, and says where it is.
fn use_folder(list: &mut Accounts, id: &str) -> PathBuf {
    let account = list.find(id).unwrap().clone();
    let folder = account.folder.unwrap();
    use_as(account.app, &folder);
    list.change(|list| list.update(id, |a| a.opened = true)).unwrap();
    folder
}

fn delete(folder: &Path) -> Result<(), String> {
    fs::remove_dir_all(folder).map_err(|e| e.to_string())
}

/// Changes the saved list as text, as if by hand.
fn by_hand(root: &Folder, change: impl FnOnce(String) -> String) {
    let file = file::list(root.path());
    fs::write(&file, change(fs::read_to_string(&file).unwrap())).unwrap();
}

#[test]
fn many_accounts_survive_a_restart() {
    let root = Folder::new();
    let mut list = Accounts::load(root.path());
    assert!(list.take_notice().is_none(), "a first start is not a problem to report");
    list.add_used(&App::ALL).unwrap();
    for n in 0..20 {
        list.add(&format!("Account \"{n}\" è"), App::ALL[n % App::ALL.len()], false, look("cat")).unwrap();
    }
    let again = Accounts::load(root.path());
    assert_eq!(again.all(), list.all());
    assert_eq!(again.all().len(), 20 + App::ALL.len());
    assert_eq!(again.folders().collect::<HashSet<_>>().len(), 20, "every account has a folder of its own");
}

#[test]
fn names_are_checked() {
    let root = Folder::new();
    let (mut list, [id]) = list_of(&root, [("  Work   one ", App::Claude)]);
    assert_eq!(list.find(&id).unwrap().name, "Work one");
    for wrong in [" ", "WORK ONE", &"x".repeat(MAX_NAME + 1)] {
        assert!(list.add(wrong, App::Codex, false, look("cat")).is_err(), "{wrong}");
    }
    assert!(list.edit(&id, "work one", look("fox")).is_ok(), "its own name in another case");
    assert!(list.edit("gone", "New", look("fox")).is_err());
}

#[test]
fn a_normal_sign_in_taken_off_the_list_stays_off_and_is_never_deleted() {
    let root = Folder::new();
    let mut list = Accounts::load(root.path());
    list.add_used(&[App::Claude]).unwrap();
    let id = list.all()[0].id.clone();
    list.remove(&id, |_| panic!("the normal sign-in must not be touched")).unwrap();
    let mut list = Accounts::load(root.path());
    list.add_used(&[App::Claude]).unwrap();
    assert!(list.all().is_empty());
    list.add("Back", App::Claude, true, look("cat")).unwrap();
    assert!(list.add("Twice", App::Claude, true, look("cat")).is_err());
}

#[test]
fn an_app_is_on_the_list_once_it_has_been_used() {
    let root = Folder::new();
    let mut list = Accounts::load(root.path());
    list.add_used(&[]).unwrap();
    assert!(list.all().is_empty());
    list.add_used(&[App::Claude]).unwrap();
    let mut list = Accounts::load(root.path());
    list.add_used(&[App::Claude, App::Codex]).unwrap();
    assert_eq!(list.all().iter().map(|a| a.app).collect::<Vec<_>>(), [App::Claude, App::Codex]);
}

#[test]
fn the_status_tells_what_happened_to_the_folder() {
    let root = Folder::new();
    let (mut list, [id]) = list_of(&root, [("Work", App::Claude)]);
    let status = |list: &Accounts| list.find(&id).unwrap().status(&App::ALL);
    assert_eq!(status(&list), Status::New);
    let folder = use_folder(&mut list, &id);
    assert_eq!(status(&list), Status::Closed);
    assert_eq!(list.find(&id).unwrap().status(&[App::Codex]), Status::Unavailable);
    fs::remove_file(folder.join("Local State")).unwrap();
    assert_eq!(status(&list), Status::New, "its folder is there, but the app never got as far as using it");
    delete(&folder).unwrap();
    assert_eq!(status(&list), Status::Missing);
    list.remove(&id, |_| panic!("there is nothing left to delete")).unwrap();
    assert!(Accounts::load(root.path()).all().is_empty());
}

#[test]
fn removing_deletes_only_the_accounts_folder() {
    let root = Folder::new();
    let (mut list, [one, other]) = list_of(&root, [("Work", App::Codex), ("Other", App::Codex)]);
    let (folder, kept) = (use_folder(&mut list, &one), use_folder(&mut list, &other));
    list.remove(&one, delete).unwrap();
    assert!(!folder.exists() && kept.exists());
}

#[test]
fn a_list_that_points_somewhere_else_deletes_nothing() {
    let root = Folder::new();
    let (mut list, [id]) = list_of(&root, [("Work", App::Claude)]);
    let own = use_folder(&mut list, &id);
    let precious = root.path().join("precious");
    fs::create_dir_all(&precious).unwrap();
    // The last two hold an app's data, as an account's folder would, and more than that.
    fs::write(root.path().join("Local State"), "{}").unwrap();
    let mut wrong = vec![precious, own.join("..").join("..").join("precious"), own.join(".."), root.path().to_path_buf(), own.join("..").join("..")];
    wrong.extend(App::ALL.into_iter().filter_map(crate::system::main_folder));
    for folder in wrong {
        assert!(!list.may_discard(App::Claude, &folder), "{}", folder.display());
        list.update(&id, |a| a.folder = Some(folder.clone()));
        if !App::Claude.is_running(Some(&folder)) {
            list.remove(&id, |_| panic!("{} isn't ours", folder.display())).unwrap();
            list = list_of(&root, [("Work", App::Claude)]).0;
            let new = list.all()[0].id.clone();
            list.update(&new, |a| a.id = id.clone());
        }
    }
    assert!(list.may_discard(App::Claude, &own));
}

#[test]
fn entries_that_lead_elsewhere_or_to_the_same_folder_are_not_used() {
    let root = Folder::new();
    let (mut list, [id]) = list_of(&root, [("Work", App::Claude)]);
    let folder = use_folder(&mut list, &id);
    let entry =
        |id: &str, folder: &Path| Account { id: id.into(), name: id.into(), app: App::Claude, folder: Some(folder.into()), look: look("cat"), opened: true };
    assert!(list.is_usable(&entry("another", &folder.join("inside"))));
    let mut wrong =
        vec![entry("back", &folder.join("..").join("x")), entry("relative", Path::new("x")), entry("twice", &folder), entry("", &root.path().join("x"))];
    wrong.push(Account { id: id.clone(), ..entry("same id", &root.path().join("x")) });
    wrong.push(Account { name: " ".into(), ..entry("no name", &root.path().join("x")) });
    #[cfg(windows)]
    wrong.push(entry("capitals", Path::new(&folder.to_string_lossy().to_uppercase())));
    for entry in wrong {
        assert!(!list.is_usable(&entry), "{entry:?}");
    }
}

#[test]
fn when_the_folder_cant_be_deleted_the_account_stays() {
    let root = Folder::new();
    let (mut list, [id]) = list_of(&root, [("Work", App::Claude)]);
    use_folder(&mut list, &id);
    assert!(list.remove(&id, |_| Err("in use".into())).is_err());
    assert_eq!(Accounts::load(root.path()).all().len(), 1);
}

#[test]
fn a_damaged_list_is_restored_from_the_previous_copy() {
    for damage in ["", "{ half a li", "[]", "{}", "null", "{\"accounts\": 3}", "\0\0\0"] {
        let root = Folder::new();
        list_of(&root, [("Work", App::Claude), ("Personal", App::Claude)]);
        by_hand(&root, |_| damage.into());
        let mut list = Accounts::load(root.path());
        assert!(list.take_notice().is_some(), "{damage:?} is reported");
        assert_eq!(list.all()[0].name, "Work");
        let kept = fs::read_dir(root.path()).unwrap().flatten().any(|e| e.file_name().to_string_lossy().contains("damaged"));
        assert!(kept, "the damaged file is set aside, not lost");
    }
}

#[test]
fn a_lost_list_is_made_again_from_the_folders() {
    let root = Folder::new();
    let (mut list, ids) = list_of(&root, [("Work", App::Claude), ("Personal", App::Codex)]);
    ids.iter().for_each(|id| drop(use_folder(&mut list, id)));
    fs::remove_file(file::list(root.path())).unwrap();
    fs::remove_file(file::previous(root.path())).unwrap();
    let mut again = Accounts::load(root.path());
    assert!(again.take_notice().is_some());
    assert_eq!(again.find(&ids[0]).unwrap().app, App::Claude);
    assert_eq!(again.find(&ids[1]).unwrap().app, App::Codex);
    assert_eq!(again.all().len(), 2);
    again.edit(&ids[0], "Work", look("fox")).unwrap();
    assert!(Accounts::load(root.path()).take_notice().is_none(), "reported once");
}

#[test]
fn entries_from_a_newer_version_are_kept() {
    let root = Folder::new();
    list_of(&root, [("Work", App::Claude)]);
    by_hand(&root, |text| text.replacen("\"accounts\": [", "\"accounts\": [{\"id\":\"z\",\"name\":\"Later\",\"app\":\"another\",\"folder\":null},", 1));
    let mut list = Accounts::load(root.path());
    assert_eq!(list.all().len(), 1);
    list.set_view(View { size: Size::Large, ..View::default() }).unwrap();
    assert!(fs::read_to_string(file::list(root.path())).unwrap().contains("Later"));
    assert_eq!(Accounts::load(root.path()).view().size, Size::Large);
}

/// A newer version may know one more app or layout. Going back from it must not cost the names.
#[test]
fn one_odd_value_doesnt_make_a_damaged_list() {
    let odd = [
        ("\"grid\"", "\"circle\""),
        ("\"size\": \"medium\"", "\"size\": 3"),
        ("\"known\": [", "\"known\": [\"another\","),
        ("\"recent\": [", "\"recent\": [7,"),
    ];
    for (usual, odd) in odd {
        let root = Folder::new();
        let (mut list, _) = list_of(&root, [("Work", App::Claude)]);
        list.add_used(&[App::Claude]).unwrap();
        list.set_view(View { check_at_start: false, ..list.view() }).unwrap();
        list.edit(&list.all()[0].id.clone(), "Work", Look { avatar: "cat".into(), colour: Some("#123456".into()) }).unwrap();
        by_hand(&root, |text| {
            assert!(text.contains(usual), "{usual} in {text}");
            text.replacen(usual, odd, 1).replace(",\n  ]", "\n  ]")
        });
        let mut again = Accounts::load(root.path());
        assert_eq!(again.take_notice(), None, "{odd}");
        assert_eq!(again.all(), list.all(), "{odd}");
        assert!(!again.view().check_at_start, "{odd}: a connection the user turned off");
        again.set_view(again.view()).unwrap();
        let saved = fs::read_to_string(file::list(root.path())).unwrap();
        assert!(!odd.contains("another") || saved.contains("another"), "the newer version finds what it knew");
    }
}

#[test]
fn nothing_changes_when_the_list_cant_be_saved() {
    let root = Folder::new();
    let (mut list, _) = list_of(&root, [("Work", App::Claude)]);
    // A file where the folder should be: nothing can be written there.
    fs::remove_dir_all(root.path()).unwrap();
    fs::write(root.path(), "in the way").unwrap();
    assert!(list.add("Personal", App::Claude, false, look("cat")).is_err());
    assert_eq!(list.all().len(), 1);
    fs::remove_file(root.path()).unwrap();
}

#[test]
fn an_open_account_cant_be_removed() {
    let root = Folder::new();
    let (mut list, [id]) = list_of(&root, [("Work", App::Claude)]);
    let folder = use_folder(&mut list, &id);
    #[cfg(windows)]
    let _held = {
        use std::os::windows::fs::OpenOptionsExt;
        fs::OpenOptions::new().write(true).create(true).truncate(true).share_mode(1).open(folder.join("lockfile")).unwrap()
    };
    #[cfg(unix)]
    std::os::unix::fs::symlink(format!("my-pc-{}", std::process::id()), folder.join("SingletonLock")).unwrap();
    let answer = list.remove(&id, |_| panic!("it is in use"));
    assert!(answer.unwrap_err().contains("Quit Claude"));
    assert_eq!(list.find(&id).unwrap().status(&App::ALL), Status::Running);
}

#[test]
fn a_lock_left_by_a_crash_doesnt_count() {
    let root = Folder::new();
    let (mut list, [id]) = list_of(&root, [("Work", App::Claude)]);
    let folder = use_folder(&mut list, &id);
    #[cfg(windows)]
    fs::write(folder.join("lockfile"), "").unwrap();
    #[cfg(unix)]
    std::os::unix::fs::symlink("my-pc-2147483600", folder.join("SingletonLock")).unwrap();
    assert!(!App::Claude.is_running(Some(&folder)));
}

#[test]
fn a_look_that_isnt_there_is_refused_and_a_good_one_saved() {
    let root = Folder::new();
    let (mut list, [id]) = list_of(&root, [("Work", App::Claude)]);
    let orbit = Look { avatar: "orbit".into(), colour: None };
    list.edit(&id, "Work", orbit.clone()).unwrap();
    assert_eq!(Accounts::load(root.path()).find(&id).unwrap().look, orbit);
    let gone = look("gone");
    assert!(list.edit(&id, "Work", gone.clone()).is_err() && list.add("Other", App::Claude, false, gone).is_err());
}

#[test]
fn own_colours_are_kept_the_last_one_first() {
    let root = Folder::new();
    let (mut list, [id]) = list_of(&root, [("Work", App::Claude)]);
    assert!(list.recent().is_empty(), "a colour on offer isn't one of the user's own");
    let mut choose = |n: u32| list.edit(&id, "Work", Look { avatar: "cat".into(), colour: Some(format!("#0000{n:02x}")) }).unwrap();
    [1, 2, 3, 1].into_iter().for_each(&mut choose);
    assert_eq!(Accounts::load(root.path()).recent(), ["#000001", "#000003", "#000002"]);
    (10..30).for_each(choose);
    assert_eq!((list.recent().len(), list.recent()[0].as_str()), (MAX_RECENT, "#00001d"));
    by_hand(&root, |text| text.replacen("#00001d", "url(x)", 1));
    assert_eq!(Accounts::load(root.path()).recent().len(), MAX_RECENT - 1, "anything else is left out");
}

#[test]
fn accounts_with_a_look_from_another_version_get_a_free_one() {
    let root = Folder::new();
    let mut list = Accounts::load(root.path());
    for (name, avatar) in [("Work", "cat"), ("Personal", "fox"), ("Kept", "wolf")] {
        list.add(name, App::Claude, false, look(avatar)).unwrap();
    }
    by_hand(&root, |text| {
        assert!(text.contains("\"avatar\": \"cat\",") && text.contains("\"fox\"") && text.contains("\"#7fadd9\""));
        text.replace("\"avatar\": \"cat\",", "").replacen("\"#7fadd9\"", "3", 1).replace("\"fox\"", "\"gone\"")
    });
    let mut list = Accounts::load(root.path());
    assert!(list.take_notice().is_none());
    assert_eq!(list.looks().map(|l| l.avatar.as_str()).collect::<HashSet<_>>().len(), 3);
    assert_eq!(list.all()[2].look, look("wolf"), "a look that is fine stays");
    assert!(list.looks().all(|l| l.check().is_ok()));
}
