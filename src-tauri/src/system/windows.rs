use crate::app::App;
use std::os::windows::ffi::OsStrExt;
use std::path::{Path, PathBuf};
use std::process::Command;
use windows_sys::Win32::Foundation::CloseHandle;
use windows_sys::Win32::System::Threading::{OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION};
use windows_sys::Win32::UI::Shell::{
    SHFileOperationW, ShellExecuteW, FOF_ALLOWUNDO, FOF_NOCONFIRMATION, FOF_SILENT, FOF_WANTNUKEWARNING, FO_DELETE, SHFILEOPSTRUCTW,
};
use windows_sys::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

fn local_data() -> Option<PathBuf> {
    std::env::var_os("LOCALAPPDATA").map(PathBuf::from)
}

pub fn places(app: App) -> Vec<PathBuf> {
    // Aliases of the Microsoft Store apps: no version in the path, so updates keep them.
    let alias = |name: &str| local_data().map(|d| d.join(r"Microsoft\WindowsApps").join(name)).into_iter().collect();
    match app {
        App::Claude => alias("claude-desktop.exe"),
        App::Codex => alias("chatgpt-desktop.exe"),
        App::VsCode => {
            // Installed for this user, or for everyone.
            let folders = [local_data().map(|d| d.join("Programs")), std::env::var_os("ProgramFiles").map(PathBuf::from)];
            folders.into_iter().flatten().map(|f| f.join(r"Microsoft VS Code\Code.exe")).collect()
        }
    }
}

pub fn main_folder(app: App) -> Option<PathBuf> {
    match app {
        App::Claude => first_child(&local_data()?.join("Claude-Data"), "claude_"),
        App::Codex => Some(first_child(&local_data()?.join("Packages"), "OpenAI.Codex_")?.join(r"LocalCache\Roaming\Codex\web\Codex")),
        App::VsCode => Some(PathBuf::from(std::env::var_os("APPDATA")?).join("Code")),
    }
}

fn first_child(folder: &Path, prefix: &str) -> Option<PathBuf> {
    let children = std::fs::read_dir(folder).ok()?.flatten();
    children.map(|e| e.path()).find(|p| p.file_name().and_then(|n| n.to_str()).is_some_and(|n| n.starts_with(prefix)))
}

pub fn not_found(app: App) -> String {
    let name = app.name();
    if app == App::VsCode {
        return format!("{name} wasn't found. Install it, then open the account again. Its sign-ins are still here.");
    }
    format!(
        "{name} wasn't found. Install it from the Microsoft Store. If it is already installed, turn it on in Windows \
         Settings: Apps, Advanced app settings, App execution aliases. The account's sign-in is still here."
    )
}

/// The app holds `lockfile` open for writing for as long as it runs.
pub fn is_locked(folder: &Path) -> bool {
    let file = std::fs::OpenOptions::new().read(true).write(true).open(folder.join("lockfile"));
    file.is_err_and(|e| e.kind() != std::io::ErrorKind::NotFound)
}

/// The program that a process runs, if there is such a process.
pub fn program_of(process: u32) -> Option<PathBuf> {
    // SAFETY: only asks for a handle, closed below.
    let handle = unsafe { OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, process) };
    if handle.is_null() {
        return None;
    }
    let mut path = [0u16; 1024];
    let mut length = path.len() as u32;
    // SAFETY: the handle is open, and `length` is the size of `path`.
    let found = unsafe { QueryFullProcessImageNameW(handle, PROCESS_NAME_WIN32, path.as_mut_ptr(), &mut length) };
    // SAFETY: opened above and not used again.
    unsafe { CloseHandle(handle) };
    (found != 0).then(|| String::from_utf16_lossy(&path[..length as usize]).into())
}

pub fn discard(folder: &Path) -> Result<(), String> {
    // The list of paths ends with an empty one.
    let from: Vec<u16> = folder.as_os_str().encode_wide().chain([0, 0]).collect();
    // SAFETY: an all-zero value is valid for this plain structure.
    let mut operation: SHFILEOPSTRUCTW = unsafe { std::mem::zeroed() };
    operation.wFunc = FO_DELETE;
    operation.pFrom = from.as_ptr();
    // Windows still asks when the folder is too big for the bin and would be gone for good.
    operation.fFlags = (FOF_ALLOWUNDO | FOF_NOCONFIRMATION | FOF_SILENT | FOF_WANTNUKEWARNING) as u16;
    // SAFETY: `from` outlives the call and ends with two zeros, as it must.
    let code = unsafe { SHFileOperationW(&mut operation) };
    if code == 0 && operation.fAnyOperationsAborted == 0 {
        Ok(())
    } else {
        Err("The account's folder couldn't be moved to the Recycle Bin, so nothing was removed. Something may still be using it.".into())
    }
}

/// Asks Windows itself, not a program looked for by name: another one could be found first.
pub fn open_page(address: &str) -> bool {
    let wide = |text: &str| text.encode_utf16().chain([0]).collect::<Vec<u16>>();
    let (verb, address) = (wide("open"), wide(address));
    let none = std::ptr::null();
    // SAFETY: both texts end with a zero and outlive the call; the rest may be null.
    let answer = unsafe { ShellExecuteW(std::ptr::null_mut(), verb.as_ptr(), address.as_ptr(), none, none, SW_SHOWNORMAL) };
    // Anything up to 32 is an error.
    answer as usize > 32
}

/// How the name of this program's installer ends.
pub const INSTALLER: Option<&str> = Some(if cfg!(target_arch = "aarch64") { "arm64-setup.exe" } else { "x64-setup.exe" });

/// It shows all its pages. As an update it goes over the old version, without removing it first.
pub fn start_installer(file: &Path) -> std::io::Result<()> {
    super::start(Command::new(file).arg("/UPDATE"))
}

/// These leave something behind (an item in the Recycle Bin) or show for a moment on the screen,
/// so they only run when asked for: `cargo test -- --ignored on_windows`.
#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::Folder;

    #[test]
    #[ignore]
    fn on_windows_a_folder_goes_to_the_bin() {
        let root = Folder::new();
        let folder = root.path().join("ai-account-manager-test è");
        std::fs::create_dir_all(folder.join("inside")).unwrap();
        discard(&folder).unwrap();
        assert!(!folder.exists());
        assert!(discard(&folder).is_err(), "there is nothing left to move");
    }

    #[test]
    #[ignore]
    fn on_windows_an_address_is_opened_by_what_opens_it() {
        let root = Folder::new();
        let (script, proof) = (root.path().join("opened.cmd"), root.path().join("proof"));
        std::fs::write(&script, "@echo off\r\necho yes> \"%~dp0proof\"\r\n").unwrap();
        assert!(open_page(script.to_str().unwrap()));
        let seen = (0..100).any(|_| {
            std::thread::sleep(std::time::Duration::from_millis(50));
            proof.exists()
        });
        assert!(seen);
        assert!(!open_page(root.path().join("nothing-here").to_str().unwrap()));
    }

    #[test]
    #[ignore]
    fn on_windows_an_installer_is_told_that_it_is_an_update() {
        let root = Folder::new();
        let (script, proof) = (root.path().join("setup.cmd"), root.path().join("proof"));
        std::fs::write(&script, "@echo off\r\necho %1>\"%~dp0proof\"\r\n").unwrap();
        start_installer(&script).unwrap();
        let told = || std::fs::read_to_string(&proof).is_ok_and(|text| text.trim() == "/UPDATE");
        assert!((0..100).any(|_| {
            std::thread::sleep(std::time::Duration::from_millis(50));
            told()
        }));
    }
}
