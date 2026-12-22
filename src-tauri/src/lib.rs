mod accounts;
mod app;
mod commands;
mod system;
#[cfg(test)]
mod testing;
mod update;
mod window;

use accounts::Accounts;
use std::path::PathBuf;
use std::sync::Mutex;

/// Where the list of accounts and their folders are. The variable is for tests.
fn root() -> Option<PathBuf> {
    let chosen = std::env::var_os("AI_ACCOUNT_MANAGER_FOLDER").map(PathBuf::from);
    chosen.or_else(|| Some(system::home()?.join(concat!(".", env!("CARGO_PKG_NAME")))))
}

pub fn run() {
    let Some(root) = root() else {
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
