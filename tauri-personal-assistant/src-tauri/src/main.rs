// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    #[cfg(windows)]
    if is_restricted_integrity() {
        use windows_sys::Win32::UI::WindowsAndMessaging::{MessageBoxW, MB_ICONWARNING, MB_OK};
        let message: Vec<u16> = "This workspace build has restricted Windows permissions, which prevent WebView2 from starting. Open Personal Assistant from the desktop shortcut instead."
            .encode_utf16().chain(Some(0)).collect();
        let title: Vec<u16> = "Personal Assistant".encode_utf16().chain(Some(0)).collect();
        unsafe { MessageBoxW(std::ptr::null_mut(), message.as_ptr(), title.as_ptr(), MB_OK | MB_ICONWARNING); }
        return;
    }
    #[cfg(windows)]
    let _instance = match acquire_instance() {
        Some(handle) => handle,
        None => return,
    };
    tauri_personal_assistant_lib::run();
}

#[cfg(windows)]
fn is_restricted_integrity() -> bool {
    use std::ptr::null_mut;
    use windows_sys::Win32::Foundation::{CloseHandle, HANDLE};
    use windows_sys::Win32::Security::{
        GetSidSubAuthority, GetSidSubAuthorityCount, GetTokenInformation, TokenIntegrityLevel,
        TOKEN_MANDATORY_LABEL, TOKEN_QUERY,
    };
    use windows_sys::Win32::System::Threading::{GetCurrentProcess, OpenProcessToken};

    unsafe {
        let mut token: HANDLE = null_mut();
        if OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &mut token) == 0 {
            return false;
        }
        let mut needed = 0;
        GetTokenInformation(token, TokenIntegrityLevel, null_mut(), 0, &mut needed);
        let words = (needed as usize + std::mem::size_of::<usize>() - 1) / std::mem::size_of::<usize>();
        let mut storage = vec![0usize; words];
        let mut restricted = false;
        if needed > 0 && GetTokenInformation(token, TokenIntegrityLevel, storage.as_mut_ptr().cast(), needed, &mut needed) != 0 {
            let label = &*storage.as_ptr().cast::<TOKEN_MANDATORY_LABEL>();
            let sid = label.Label.Sid;
            let count = GetSidSubAuthorityCount(sid);
            if !count.is_null() && *count > 0 {
                let rid = GetSidSubAuthority(sid, u32::from(*count - 1));
                if !rid.is_null() { restricted = *rid < 0x2000; }
            }
        }
        CloseHandle(token);
        restricted
    }
}

#[cfg(windows)]
fn acquire_instance() -> Option<usize> {
    use std::ptr::null;
    use windows_sys::Win32::Foundation::{CloseHandle, GetLastError, ERROR_ALREADY_EXISTS};
    use windows_sys::Win32::System::Threading::CreateMutexW;
    use windows_sys::Win32::UI::WindowsAndMessaging::{FindWindowW, SetForegroundWindow, ShowWindow, SW_RESTORE};

    let wide = |s: &str| s.encode_utf16().chain(Some(0)).collect::<Vec<_>>();
    unsafe {
        let mutex = CreateMutexW(null(), 0, wide("Local\\com.marc.personal-assistant").as_ptr());
        if mutex.is_null() {
            // A mutex failure should not prevent the app from starting.
            return Some(0);
        }
        if GetLastError() == ERROR_ALREADY_EXISTS {
            CloseHandle(mutex);
            let window = FindWindowW(null(), wide("Personal Assistant").as_ptr());
            if !window.is_null() {
                ShowWindow(window, SW_RESTORE);
                SetForegroundWindow(window);
            }
            None
        } else {
            // Windows releases the handle when this process exits.
            Some(mutex as usize)
        }
    }
}
