mod accounts;
mod app;
mod commands;
mod system;
#[cfg(test)]
mod testing;
mod update;
mod window;

use accounts::Accounts;
use std::ffi::OsString;
use std::path::PathBuf;
use std::sync::Mutex;

/// Where the list of accounts and their folders are. The variable is for tests.
fn root(chosen: Option<OsString>) -> Option<PathBuf> {
    // Whole, because an account whose folder starts from somewhere else isn't used.
    let chosen = chosen.and_then(|folder| std::path::absolute(folder).ok());
    chosen.or_else(|| Some(system::home()?.join(concat!(".", env!("CARGO_PKG_NAME")))))
}

pub fn run() {
    let Some(root) = root(std::env::var_os("AI_ACCOUNT_MANAGER_FOLDER")) else {
        eprintln!("Your home folder wasn't found.");
        std::process::exit(1);
    };
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| window::bring_forward(app)))
        .manage(Mutex::new(Accounts::load(&root)))
        .invoke_handler(tauri::generate_handler![
            commands::state,
            commands::open,
            commands::add,
            commands::edit,
            commands::remove,
            commands::set_view,
            commands::check_update,
            commands::show_update,
            commands::install_update
        ])
        .setup(|app| {
            update::tidy();
            Ok(window::open(app)?)
        })
        .run(tauri::generate_context!())
        .expect("the program couldn't start");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_folder_for_tests_is_used_however_it_is_written() {
        let usual = root(None).unwrap();
        assert!(usual.ends_with(".ai-account-manager"));
        assert_eq!(root(Some("".into())), Some(usual), "empty is as if it weren't set");
        assert_eq!(root(Some("try".into())), Some(std::env::current_dir().unwrap().join("try")));
        let whole = std::env::temp_dir().join("try");
        assert_eq!(root(Some(whole.clone().into())), Some(whole));
    }
}
