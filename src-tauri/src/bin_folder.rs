//! Moves an account's folder to the system's bin, so that a removal can be undone.

use std::path::Path;

#[cfg(windows)]
pub fn discard(folder: &Path) -> Result<(), String> {
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::UI::Shell::{SHFileOperationW, FOF_ALLOWUNDO, FOF_NOCONFIRMATION, FOF_SILENT, FOF_WANTNUKEWARNING, FO_DELETE, SHFILEOPSTRUCTW};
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
    if code != 0 || operation.fAnyOperationsAborted != 0 {
        return Err("The account's folder couldn't be moved to the Recycle Bin, so nothing was removed. Something may still be using it.".into());
    }
    Ok(())
}

#[cfg(target_os = "macos")]
pub fn discard(folder: &Path) -> Result<(), String> {
    let name = folder.file_name().ok_or("This folder has no name.")?.to_string_lossy().into_owned();
    let bin = crate::apps::home().ok_or("Your home folder wasn't found.")?.join(".Trash");
    let free = std::iter::once(name.clone()).chain((2..).map(|n| format!("{name} {n}"))).map(|n| bin.join(n)).find(|p| !p.exists());
    std::fs::rename(folder, free.ok_or("The Bin can't be used.")?)
        .map_err(|e| format!("The account's folder couldn't be moved to the Bin, so nothing was removed: {e}"))
}

#[cfg(target_os = "linux")]
pub fn discard(folder: &Path) -> Result<(), String> {
    let moved = std::process::Command::new("gio").args(["trash", "--"]).arg(folder).status().is_ok_and(|s| s.success());
    if moved {
        Ok(())
    } else {
        Err("The account's folder couldn't be moved to the trash, so nothing was removed.".into())
    }
}
