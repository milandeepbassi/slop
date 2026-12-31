use std::{
    fs, io,
    path::{Path, PathBuf},
    sync::{
        Arc, Mutex, MutexGuard, PoisonError,
        atomic::{AtomicBool, Ordering},
    },
    time::{Duration, SystemTime, UNIX_EPOCH},
};

/// Something that went wrong, in words for the person, with a code for the app.
#[derive(Clone, PartialEq, Debug)]
pub struct Fault {
    pub code: String,
    pub message: String,
    /// When it is over, in milliseconds, if that is known.
    pub until: Option<i64>,
}

impl Fault {
    pub fn new(code: &str, message: impl Into<String>) -> Self {
        Self { code: code.into(), message: message.into(), until: None }
    }
    pub fn stopped() -> Self {
        Self::new("STOPPED", "Stopped.")
    }
}

impl From<io::Error> for Fault {
    fn from(error: io::Error) -> Self {
        Self::new("DISK", format!("Couldn’t save to this computer: {error}"))
    }
}

/// Tells work on another thread to end.
#[derive(Clone, Default)]
pub struct Stop(Arc<AtomicBool>);

impl Stop {
    pub fn now(&self) {
        self.0.store(true, Ordering::SeqCst);
    }
    pub fn check(&self) -> Result<(), Fault> {
        if self.0.load(Ordering::SeqCst) { Err(Fault::stopped()) } else { Ok(()) }
    }
}

/// How often a wait looks whether it should end.
pub const LOOK: Duration = Duration::from_millis(100);

/// A thread that failed while holding a lock should not take the rest of the app with it.
pub fn lock<T: ?Sized>(what: &Mutex<T>) -> MutexGuard<'_, T> {
    what.lock().unwrap_or_else(PoisonError::into_inner)
}

pub fn now_millis() -> i64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_millis() as i64)
}

pub fn random<const N: usize>() -> [u8; N] {
    let mut bytes = [0u8; N];
    getrandom::fill(&mut bytes).expect("random bytes");
    bytes
}

pub fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

/// A random (version 4) UUID in lower case.
pub fn uuid() -> String {
    let mut b = random::<16>();
    b[6] = b[6] & 0x0f | 0x40;
    b[8] = b[8] & 0x3f | 0x80;
    let h = hex(&b);
    format!("{}-{}-{}-{}-{}", &h[..8], &h[8..12], &h[12..16], &h[16..20], &h[20..])
}

/// The first `count` characters.
pub fn first(text: &str, count: usize) -> &str {
    text.char_indices().nth(count).map_or(text, |(at, _)| &text[..at])
}

/// Writes a file whole: beside its place, then into it. A crash leaves the last complete one.
pub fn write_whole(path: &Path, data: &[u8]) -> io::Result<()> {
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir)?;
    }
    let temp = PathBuf::from(format!("{}.{}.new", path.display(), hex(&random::<4>())));
    fs::write(&temp, data)?;
    let mut tries = 0;
    loop {
        match fs::rename(&temp, path) {
            // Windows refuses for a moment while a virus scanner or the indexer has the file open.
            Err(e) if cfg!(windows) && e.kind() == io::ErrorKind::PermissionDenied && tries < 20 => {
                tries += 1;
                std::thread::sleep(Duration::from_millis(20));
            }
            Err(e) => {
                let _ = fs::remove_file(&temp);
                return Err(e);
            }
            Ok(()) => return Ok(()),
        }
    }
}

/// An empty folder for a test.
#[doc(hidden)]
pub fn test_folder() -> PathBuf {
    let dir = std::env::temp_dir().join(format!("slop-maker-{}", uuid()));
    fs::create_dir_all(&dir).expect("a folder");
    dir
}
