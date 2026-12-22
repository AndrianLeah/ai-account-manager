fn main() {
    // Only these commands exist for the window: anything else it asks for is refused.
    let commands = &["state", "open", "add", "edit", "remove", "set_view", "check_update", "show_update", "install_update"];
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(tauri_build::AppManifest::new().commands(commands))).expect("the app can't be built");
}
