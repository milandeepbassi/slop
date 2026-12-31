//! Keeps the app up to date by itself, as Inkquire does (`desktop/src/update.rs`).
//!
//! A few times a day the app asks GitHub for the newest release. If there is a newer one it downloads it
//! and checks that the release key signed it. It is put in place when the person says so, or when they
//! close the app. The download is trusted for one reason only: the release key, whose public half the
//! release workflow builds in. Where it came from is not enough.
use crate::{
    site::agent,
    util::{Fault, hex, lock},
};
use base64::{Engine, prelude::BASE64_STANDARD};
use ed25519_dalek::{Signature, Signer, SigningKey, VerifyingKey};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::{
    fs,
    path::{Path, PathBuf},
    process::Command,
    sync::Mutex,
    time::Duration,
};

/// Only a release has a key and a number, and only a release updates itself.
const KEY: Option<&str> = option_env!("SLOP_MAKER_PUBLIC_KEY");
pub const VERSION: &str = match option_env!("SLOP_MAKER_VERSION") {
    Some(version) => version,
    None => include_str!("../VERSION").trim_ascii(),
};
const RELEASES: &str = "https://github.com/milandeepbassi/slop/releases/";
pub const SYSTEM: &str = if cfg!(windows) { "windows" } else { "mac" };
const LARGEST: u64 = 200 << 20;
/// Names a feed on this computer, to test the updater. The signature is still required.
const TEST_FEED: &str = "SLOP_MAKER_UPDATE_FEED";

/// When this build was made, as yyyyMMddHHmm. A higher number is newer.
fn build() -> u64 {
    option_env!("SLOP_MAKER_BUILD").and_then(|b| b.parse().ok()).unwrap_or(0)
}

/// What a release says about itself.
#[derive(Clone, PartialEq, Debug)]
pub struct Manifest {
    version: String,
    build: u64,
    url: String,
    size: u64,
    sha256: String,
    signature: String,
}

impl Manifest {
    fn read(data: &[u8]) -> Option<Self> {
        let value: Value = serde_json::from_slice(data).ok()?;
        let text = |key: &str| value[key].as_str().map(str::to_string);
        let version = text("version").filter(|v| v.len() < 30 && v.split('.').count() == 3 && v.split('.').all(|n| !n.is_empty() && n.bytes().all(|b| b.is_ascii_digit())))?;
        Some(Self { version, build: value["build"].as_u64()?, url: text("url")?, size: value["size"].as_u64()?, sha256: text("sha256")?, signature: text("signature")? })
    }

    /// What the key signs: not the file alone, so an older one cannot be passed off as newer, and nothing
    /// signed for the Mac can be offered to Windows.
    fn signed(&self, system: &str) -> String {
        format!("Slop Maker for {system}\n{}\n{}\n{}\n{}\n", self.version, self.build, self.size, self.sha256)
    }

    fn is_from(&self, system: &str, key: &str) -> bool {
        let checked = || {
            let key = VerifyingKey::from_bytes(&BASE64_STANDARD.decode(key).ok()?.try_into().ok()?).ok()?;
            let signature = Signature::from_slice(&BASE64_STANDARD.decode(&self.signature).ok()?).ok()?;
            key.verify_strict(self.signed(system).as_bytes(), &signature).ok()
        };
        checked().is_some()
    }

    fn describes(&self, file: &[u8]) -> bool {
        file.len() as u64 == self.size && hex(&Sha256::digest(file)) == self.sha256
    }
}

/// The release key, made from the repository's secret: any long random text.
fn key(secret: &str) -> Result<SigningKey, &'static str> {
    let secret = secret.trim();
    if secret.len() < 40 {
        return Err("SLOP_MAKER_RELEASE_KEY must be at least 40 random characters");
    }
    Ok(SigningKey::from_bytes(&Sha256::digest(format!("slop-maker-release-v1\0{secret}")).into()))
}

pub fn public_key(secret: &str) -> Result<String, &'static str> {
    Ok(BASE64_STANDARD.encode(key(secret)?.verifying_key().as_bytes()))
}

/// The manifest for a build, for the release workflow.
pub fn sign(file: &[u8], system: &str, version: &str, build: u64, url: &str, secret: &str) -> Result<String, &'static str> {
    let mut made = Manifest { version: version.into(), build, url: url.into(), size: file.len() as u64, sha256: hex(&Sha256::digest(file)), signature: String::new() };
    made.signature = BASE64_STANDARD.encode(key(secret)?.sign(made.signed(system).as_bytes()).to_bytes());
    let text = json!({ "version": made.version, "build": build, "url": url, "size": made.size, "sha256": made.sha256, "signature": made.signature }).to_string();
    // What the app could not read must not be published.
    (Manifest::read(text.as_bytes()).as_ref() == Some(&made)).then_some(text).ok_or("the version is not like 0.2.0")
}

/// Whether the last release was signed with this same key. Copies of it would refuse any other.
pub fn same_key(manifest: &[u8], system: &str, secret: &str) -> Result<bool, &'static str> {
    let key = public_key(secret)?;
    Ok(Manifest::read(manifest).is_some_and(|m| m.is_from(system, &key)))
}

/// An update that is downloaded, checked and ready to go in.
#[derive(Clone, Debug, PartialEq)]
pub struct Ready {
    pub version: String,
    pub file: PathBuf,
}

pub struct Updater {
    folder: PathBuf,
    pub ready: Mutex<Option<Ready>>,
    /// Held while one is looked for and downloaded, which can take a while.
    busy: Mutex<()>,
}

impl Updater {
    pub fn new(data_dir: &Path) -> Self {
        Self { folder: data_dir.join("update"), ready: Mutex::default(), busy: Mutex::default() }
    }

    /// Looks for a newer build and downloads it. Gives the number of the one that is ready, if there is one.
    /// `asked` is when the person wants to know, who may also try one again that has failed.
    pub fn check(&self, asked: bool) -> Result<Option<String>, Fault> {
        let key = KEY.ok_or_else(|| Fault::new("FAILED", "This is a test version, which doesn’t update itself."))?;
        let _busy = lock(&self.busy);
        let test = std::env::var(TEST_FEED).ok().filter(|feed| feed.starts_with("http://127.0.0.1:"));
        let feed = test.clone().unwrap_or_else(|| format!("{RELEASES}latest/download/slop-maker-{SYSTEM}.json"));
        let had = lock(&self.ready).clone();
        let found = look(&feed, test.is_some(), &self.folder, build(), key, had.as_ref(), asked)?;
        let mut ready = lock(&self.ready);
        if found.is_some() {
            *ready = found;
        }
        Ok(ready.as_ref().map(|r| r.version.clone()))
    }

    /// Puts the update in place. The app must close next.
    pub fn install(&self, reopen: bool) -> Result<(), Fault> {
        let ready = lock(&self.ready).take().ok_or_else(|| Fault::new("FAILED", "There is no update."))?;
        note_try(&self.folder, &ready.file)?;
        put_in_place(&ready.file, reopen)
    }
}

fn look(feed: &str, testing: bool, folder: &Path, running: u64, key: &str, had: Option<&Ready>, asked: bool) -> Result<Option<Ready>, Fault> {
    let failed = |why: &str| Fault::new("FAILED", why);
    // GitHub hands downloads on to another address of its own.
    let get = |url: &str, most: u64, seconds: u64| -> Result<Option<Vec<u8>>, ureq::Error> {
        let mut answer = agent(Duration::from_secs(seconds), 5).get(url).call()?;
        // There is no release yet.
        if answer.status() == 404 {
            return Ok(None);
        }
        if !answer.status().is_success() {
            return Err(ureq::Error::StatusCode(answer.status().as_u16()));
        }
        answer.body_mut().with_config().limit(most + 1).read_to_vec().map(Some)
    };
    let Some(said) = get(feed, 16_384, 30).map_err(|e| failed(&e.to_string()))? else { return Ok(None) };
    let Some(manifest) = Manifest::read(&said).filter(|m| m.build > running) else { return Ok(None) };
    if !manifest.is_from(SYSTEM, key) {
        return Err(failed("an update was offered that the release key had not signed"));
    }
    if !(1..=LARGEST).contains(&manifest.size) || !(manifest.url.starts_with(&format!("{RELEASES}download/")) || testing) {
        return Err(failed("an update was offered from somewhere else"));
    }
    let file = folder.join(format!("{}-{}", manifest.build, if cfg!(windows) { "setup.exe" } else { "app.zip" }));
    if !asked && tries(folder, &file) >= 3 {
        return Ok(None);
    }
    let ready = Ready { version: manifest.version.clone(), file: file.clone() };
    if fs::read(&file).is_ok_and(|bytes| manifest.describes(&bytes)) {
        return Ok(Some(ready));
    }
    let bytes = get(&manifest.url, manifest.size, 1800).map_err(|e| failed(&e.to_string()))?.ok_or_else(|| failed("the update could not be downloaded"))?;
    if !manifest.describes(&bytes) {
        return Err(failed("the update was damaged on the way"));
    }
    // Older downloads are of no more use.
    for old in fs::read_dir(folder).into_iter().flatten().flatten().filter(|e| e.file_name() != "tried" && had.is_none_or(|h| h.file != e.path())) {
        let _ = fs::remove_file(old.path());
    }
    crate::util::write_whole(&file, &bytes)?;
    Ok(Some(ready))
}

/// How often this update was tried. One that fails leaves the old app, which must not go round and round with it.
fn tries(folder: &Path, file: &Path) -> u32 {
    let said = fs::read_to_string(folder.join("tried")).unwrap_or_default();
    said.split_once(' ').filter(|(name, _)| Some(*name) == file.file_name().and_then(|n| n.to_str())).and_then(|(_, n)| n.parse().ok()).unwrap_or(0)
}

fn note_try(folder: &Path, file: &Path) -> std::io::Result<()> {
    let name = file.file_name().unwrap_or_default().to_string_lossy().into_owned();
    fs::write(folder.join("tried"), format!("{name} {}", tries(folder, file) + 1))
}

pub const FINISH: &str = "finish-update";

/// An app cannot be replaced while it runs on Windows, so a copy of it outside its folder does that.
#[cfg(windows)]
fn put_in_place(installer: &Path, reopen: bool) -> Result<(), Fault> {
    let app = std::env::current_exe()?;
    let helper = installer.with_file_name("helper.exe");
    fs::copy(&app, &helper)?;
    let mut command = Command::new(helper);
    command.arg(FINISH).arg(installer).arg(app).arg(std::process::id().to_string()).arg(if reopen { "open" } else { "" });
    crate::system::quietly(&mut command).spawn()?;
    Ok(())
}

/// The helper's work: once the app has gone, runs the installer with nothing on screen, then opens the app
/// again. If the installer failed that is the old one, which it leaves in place.
#[cfg(windows)]
pub fn finish(words: &[String]) {
    let [installer, app, old, reopen] = words else { return };
    crate::system::windows::wait_for(old.parse().unwrap_or(0));
    let ran = Command::new(installer).args(["/VERYSILENT", "/SUPPRESSMSGBOXES", "/NORESTART"]).status();
    let _ = fs::write(Path::new(installer).with_file_name("tried.log"), format!("{ran:?}"));
    if reopen == "open" {
        let _ = Command::new(app).spawn();
    }
}

/// The app this runs from, unless macOS is running it from a hidden copy, as it does with one opened from Downloads.
#[cfg(not(windows))]
fn bundle() -> Option<PathBuf> {
    let app = std::env::current_exe().ok()?.ancestors().nth(3)?.to_path_buf();
    (app.extension().is_some_and(|e| e == "app") && !app.to_string_lossy().contains("/AppTranslocation/")).then_some(app)
}

/// A Mac app can be moved aside while it runs. The new one takes its place, or the old one goes back.
#[cfg(not(windows))]
fn put_in_place(package: &Path, reopen: bool) -> Result<(), Fault> {
    let failed = |why: &str| Fault::new("FAILED", why);
    let app = bundle().ok_or_else(|| failed("Move Slop Maker to your Applications folder first, then open it from there to update."))?;
    let run = |program: &str, words: &[&Path], what: &str| {
        let done = Command::new(program).args(words).output().is_ok_and(|o| o.status.success());
        if done { Ok(()) } else { Err(failed(what)) }
    };
    let new = package.with_file_name("new");
    let _ = fs::remove_dir_all(&new);
    run("/usr/bin/ditto", &["-x".as_ref(), "-k".as_ref(), package, &new], "The update could not be unpacked.")?;
    let made = new.join("Slop Maker.app");
    run("/usr/bin/codesign", &["--verify".as_ref(), "--deep".as_ref(), "--strict".as_ref(), &made], "The update is damaged.")?;
    let aside = app.with_file_name(".Slop Maker before update.app");
    let _ = fs::remove_dir_all(&aside);
    fs::rename(&app, &aside).map_err(|_| failed("The update could not be put in place. Download it from GitHub instead."))?;
    if let Err(why) = run("/usr/bin/ditto", &[&made, &app], "The update could not be put in place. Download it from GitHub instead.") {
        let _ = fs::remove_dir_all(&app);
        fs::rename(&aside, &app)?;
        return Err(why);
    }
    let _ = (fs::remove_dir_all(&aside), fs::remove_dir_all(&new));
    if reopen {
        let wait = format!("while kill -0 {} 2>/dev/null; do sleep 0.2; done; exec /usr/bin/open \"$0\"", std::process::id());
        Command::new("/bin/sh").arg("-c").arg(wait).arg(&app).spawn()?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{
        io::{Read, Write},
        net::TcpListener,
        sync::Arc,
        thread,
    };

    const SECRET: &str = "a long random text that is only for this test";

    #[test]
    fn only_a_newer_build_that_the_release_key_signed_is_kept() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let address = format!("http://{}", listener.local_addr().unwrap());
        let files = Arc::new(Mutex::new((String::new(), b"a new app".to_vec())));
        let held = files.clone();
        thread::spawn(move || {
            for mut stream in listener.incoming().flatten() {
                let mut asked = [0u8; 2048];
                let count = stream.read(&mut asked).unwrap_or(0);
                let files = held.lock().unwrap();
                let body = if asked[..count].starts_with(b"GET /feed") { files.0.clone().into_bytes() } else { files.1.clone() };
                let status = if body.is_empty() { "404 Not Found" } else { "200 OK" };
                let _ = write!(stream, "HTTP/1.1 {status}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n", body.len());
                let _ = stream.write_all(&body);
            }
        });
        let folder = crate::util::test_folder();
        let (feed, key) = (format!("{address}/feed"), public_key(SECRET).unwrap());
        let ask = |running, asked| look(&feed, true, &folder, running, &key, None, asked);
        let look = |running| ask(running, false);
        let made = |system: &str, build, secret: &str| sign(b"a new app", system, "0.3.0", build, &format!("{address}/app"), secret).unwrap();
        let serve = |text: String| files.lock().unwrap().0 = text;

        assert_eq!(look(5), Ok(None), "nothing has been released");
        serve(made(SYSTEM, 6, SECRET));
        let ready = look(5).unwrap().unwrap();
        assert_eq!((ready.version.as_str(), fs::read(&ready.file).unwrap()), ("0.3.0", b"a new app".to_vec()));
        assert_eq!(look(6), Ok(None), "this very build");
        for _ in 0..3 {
            assert!(look(5).unwrap().is_some());
            note_try(&folder, &ready.file).unwrap();
        }
        assert_eq!(look(5), Ok(None), "it was tried often enough");
        assert!(ask(5, true).unwrap().is_some(), "the person may try it again");

        serve(made(SYSTEM, 7, "another long random text, from somebody else"));
        assert!(look(5).unwrap_err().message.contains("had not signed"));
        serve(made("another system", 7, SECRET));
        assert!(look(5).unwrap_err().message.contains("had not signed"));
        serve(made(SYSTEM, 7, SECRET).replace(":7,", ":8,"));
        assert!(look(5).unwrap_err().message.contains("had not signed"), "an old one passed off as newer");
        serve(made(SYSTEM, 8, SECRET));
        files.lock().unwrap().1 = b"a bad app".to_vec();
        assert!(look(5).unwrap_err().message.contains("damaged"));
        let text = made(SYSTEM, 9, SECRET);
        assert!(same_key(text.as_bytes(), SYSTEM, SECRET).unwrap() && !same_key(text.as_bytes(), SYSTEM, "another long random text, from somebody else").unwrap());
        assert!(public_key("short").is_err() && sign(b"x", SYSTEM, "0.3", 1, "x", SECRET).is_err());
        fs::remove_dir_all(folder).unwrap();
    }
}
