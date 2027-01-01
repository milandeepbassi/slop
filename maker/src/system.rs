//! The parts that differ between Windows and the Mac. Those for Windows are mostly Inkquire's (`desktop/src/win.rs`).
use std::path::{Path, PathBuf};

/// Where the app keeps its games and settings.
pub fn data_dir() -> PathBuf {
    if let Some(dir) = std::env::var_os("SLOP_MAKER_DATA") {
        return dir.into();
    }
    let home = std::env::home_dir().unwrap_or_default();
    let base = if cfg!(windows) {
        std::env::var_os("APPDATA").map_or(home, PathBuf::from)
    } else if cfg!(target_os = "macos") {
        home.join("Library/Application Support")
    } else {
        home.join(".local/share")
    };
    base.join("Slop Maker")
}

/// The program for Apple's speech recognition, which is beside the app on a Mac.
pub fn hearing() -> Option<PathBuf> {
    let beside = std::env::current_exe().ok()?.with_file_name("slop-hear");
    (cfg!(target_os = "macos") && beside.is_file()).then_some(beside)
}

/// Keeps the Slop session: encrypted for this person's account on Windows, and in a file only they can
/// read elsewhere, as Codex keeps its own sign-in.
pub fn keep_secret(file: &Path, secret: &str) -> std::io::Result<()> {
    #[cfg(windows)]
    let data = windows::seal(secret.as_bytes(), true)?;
    #[cfg(not(windows))]
    let data = secret.as_bytes();
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        let _ = std::fs::remove_file(file);
        std::fs::OpenOptions::new().write(true).create_new(true).mode(0o600).open(file)?;
        return std::fs::write(file, data);
    }
    #[cfg(windows)]
    crate::util::write_whole(file, &data)
}

pub fn read_secret(file: &Path) -> Option<String> {
    let data = std::fs::read(file).ok()?;
    #[cfg(windows)]
    let data = windows::seal(&data, false).ok()?;
    String::from_utf8(data).ok()
}

/// Opens a web page in the person's browser. A test only notes which.
pub fn open(page: &str) {
    #[cfg(feature = "drive")]
    if let Some(file) = std::env::var_os("SLOP_MAKER_OPENED") {
        return std::fs::write(file, page).expect("a file");
    }
    show(page);
}

#[cfg(not(windows))]
fn show(page: &str) {
    let opener = if cfg!(target_os = "macos") { "open" } else { "xdg-open" };
    if let Ok(mut child) = std::process::Command::new(opener).arg(page).spawn() {
        std::thread::spawn(move || child.wait());
    }
}

/// While this is held, a computer that is left alone does not go to sleep and a Mac does not slow the app
/// down. The screen may still turn off. It belongs to the thread that made it.
pub struct Awake {
    #[cfg(target_os = "macos")]
    activity: objc2::rc::Retained<objc2::runtime::ProtocolObject<dyn objc2_foundation::NSObjectProtocol>>,
}

impl Awake {
    #[cfg(target_os = "macos")]
    pub fn new() -> Self {
        use objc2_foundation::{NSActivityOptions, NSProcessInfo, NSString};
        let why = NSString::from_str("Making a game");
        Self { activity: NSProcessInfo::processInfo().beginActivityWithOptions_reason(NSActivityOptions::UserInitiated, &why) }
    }
    #[cfg(not(target_os = "macos"))]
    #[allow(clippy::new_without_default)]
    pub fn new() -> Self {
        #[cfg(windows)]
        windows::stay_awake(true);
        Self {}
    }
}

impl Drop for Awake {
    fn drop(&mut self) {
        #[cfg(target_os = "macos")]
        unsafe {
            objc2_foundation::NSProcessInfo::processInfo().endActivity(&self.activity)
        };
        #[cfg(windows)]
        windows::stay_awake(false);
    }
}

#[cfg(windows)]
pub use windows::{is_first, name_app, own_icon, quietly, registry_path};
#[cfg(windows)]
use windows::show;

#[cfg(windows)]
pub mod windows {
    use std::{
        ffi::{OsStr, OsString},
        io,
        os::windows::{ffi::OsStrExt, process::CommandExt},
        path::{Path, PathBuf},
        process::Command,
        ptr::{null, null_mut},
    };
    use windows_sys::Win32::{
        Foundation::{CloseHandle, ERROR_ALREADY_EXISTS, GetLastError, HANDLE, LocalFree, WAIT_OBJECT_0},
        Security::Cryptography::{CRYPT_INTEGER_BLOB, CRYPTPROTECT_UI_FORBIDDEN, CryptProtectData, CryptUnprotectData},
        System::Power::{ES_CONTINUOUS, ES_SYSTEM_REQUIRED, SetThreadExecutionState},
        System::Threading::{CREATE_NO_WINDOW, CreateEventW, INFINITE, OpenProcess, PROCESS_SYNCHRONIZE, SetEvent, WaitForSingleObject},
        UI::{
            Shell::{ExtractIconExW, SetCurrentProcessExplicitAppUserModelID, ShellExecuteW},
            WindowsAndMessaging::{ASFW_ANY, AllowSetForegroundWindow, ICON_BIG, ICON_SMALL, MB_ICONERROR, MessageBoxW, SW_SHOWNORMAL, SendMessageW, WM_SETICON},
        },
    };
    use winreg::{RegKey, enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE}};

    fn wide(text: impl AsRef<OsStr>) -> Vec<u16> {
        text.as_ref().encode_wide().chain([0]).collect()
    }

    /// Encrypts for this Windows account, or the other way round.
    pub fn seal(data: &[u8], on: bool) -> io::Result<Vec<u8>> {
        let from = CRYPT_INTEGER_BLOB { cbData: data.len() as u32, pbData: data.as_ptr().cast_mut() };
        let mut to = CRYPT_INTEGER_BLOB { cbData: 0, pbData: null_mut() };
        unsafe {
            let done = if on {
                CryptProtectData(&from, null(), null(), null(), null(), CRYPTPROTECT_UI_FORBIDDEN, &mut to)
            } else {
                CryptUnprotectData(&from, null_mut(), null(), null(), null(), CRYPTPROTECT_UI_FORBIDDEN, &mut to)
            };
            if done == 0 {
                return Err(io::Error::last_os_error());
            }
            let result = std::slice::from_raw_parts(to.pbData, to.cbData as usize).to_vec();
            LocalFree(to.pbData.cast());
            Ok(result)
        }
    }

    pub fn stay_awake(on: bool) {
        unsafe { SetThreadExecutionState(if on { ES_CONTINUOUS | ES_SYSTEM_REQUIRED } else { ES_CONTINUOUS }) };
    }

    pub fn quietly(command: &mut Command) -> &mut Command {
        command.creation_flags(CREATE_NO_WINDOW)
    }

    /// The PATH as the registry has it now: the machine's, then the person's.
    pub fn registry_path() -> Vec<PathBuf> {
        let read = |root, key: &str| RegKey::predef(root).open_subkey(key).and_then(|k| k.get_value::<OsString, _>("Path")).unwrap_or_default();
        let both = [read(HKEY_LOCAL_MACHINE, r"SYSTEM\CurrentControlSet\Control\Session Manager\Environment"), read(HKEY_CURRENT_USER, "Environment")];
        both.iter().flat_map(std::env::split_paths).map(|p| PathBuf::from(fill_in(&p.to_string_lossy()))).collect()
    }

    /// Puts the values in for "%NAME%". winreg hands them over as they are written.
    fn fill_in(text: &str) -> String {
        let name = regex_lite::Regex::new("%([^%]+)%").expect("a valid pattern");
        name.replace_all(text, |c: &regex_lite::Captures| std::env::var(&c[1]).unwrap_or_else(|_| c[0].into())).into_owned()
    }

    /// Opens a web page the way double-clicking it does.
    pub fn show(page: &str) {
        unsafe { ShellExecuteW(null_mut(), wide("open").as_ptr(), wide(page).as_ptr(), null(), null(), SW_SHOWNORMAL) };
    }

    /// Gives a window the app's own icon, which the installer's build puts in the exe.
    pub fn own_icon(window: isize) {
        let Ok(exe) = std::env::current_exe() else { return };
        let (mut large, mut small) = (null_mut(), null_mut());
        unsafe {
            ExtractIconExW(wide(exe).as_ptr(), 0, &raw mut large, &raw mut small, 1);
            for (which, icon) in [(ICON_BIG, large), (ICON_SMALL, small)] {
                if !icon.is_null() {
                    SendMessageW(window as HANDLE, WM_SETICON, which as usize, icon as isize);
                }
            }
        }
    }

    /// The name Windows knows the app by. The installer's shortcut has the same.
    pub fn name_app() {
        unsafe { SetCurrentProcessExplicitAppUserModelID(wide("TradingStack.SlopMaker").as_ptr()) };
    }

    /// Says something when there is no window to say it in.
    pub fn say(text: &str) {
        unsafe { MessageBoxW(null_mut(), wide(text).as_ptr(), wide("Slop Maker").as_ptr(), MB_ICONERROR) };
    }

    /// Waits for a process to end, at most half a minute.
    pub fn wait_for(process: u32) {
        unsafe {
            let running = OpenProcess(PROCESS_SYNCHRONIZE, 0, process);
            if !running.is_null() {
                WaitForSingleObject(running, 30_000);
                CloseHandle(running);
            }
        }
    }

    /// True for the first copy of the app that this person runs. A later copy asks the first to show
    /// its window. `show` is called each time one does.
    pub fn is_first(data_dir: &Path, show: impl Fn() + Send + 'static) -> bool {
        // Copies with data folders of their own are different apps.
        let place: String = data_dir.to_string_lossy().to_lowercase().chars().map(|c| if c.is_ascii_alphanumeric() { c } else { '-' }).collect();
        let tail = &place[place.len().saturating_sub(180)..];
        unsafe {
            let event = CreateEventW(null(), 0, 0, wide(format!(r"Local\SlopMaker.Show.{tail}")).as_ptr());
            if GetLastError() == ERROR_ALREADY_EXISTS {
                AllowSetForegroundWindow(ASFW_ANY as u32);
                SetEvent(event);
                return false;
            }
            let event = event as usize;
            std::thread::spawn(move || {
                while WaitForSingleObject(event as HANDLE, INFINITE) == WAIT_OBJECT_0 {
                    show();
                }
            });
        }
        true
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_secret_comes_back() {
        let file = crate::util::test_folder().join("session");
        for secret in ["one", "two"] {
            keep_secret(&file, secret).unwrap();
            assert_eq!(read_secret(&file).as_deref(), Some(secret));
        }
        assert_eq!(std::fs::read(&file).unwrap() == b"two", !cfg!(windows));
        #[cfg(unix)]
        assert_eq!(std::os::unix::fs::PermissionsExt::mode(&file.metadata().unwrap().permissions()) & 0o777, 0o600);
        std::fs::remove_dir_all(file.parent().unwrap()).unwrap();
    }
}
