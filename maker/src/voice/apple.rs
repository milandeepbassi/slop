//! Apple's own speech recognition, on a Mac with macOS 26 or newer, so there is nothing of ours to download.
//! A small Swift program beside the app talks to it (`mac/hear/main.swift`), as in T3 Code. On an older
//! Mac that program doesn't start, which is the same as not having it.
use super::{MOST, Piece, RATE, failed, silence, tidy};
use crate::util::{Fault, lock};
use serde_json::Value;
use std::{
    io::{BufRead, BufReader, Write},
    path::Path,
    process::{Child, Command, Stdio},
    sync::{Arc, Mutex, atomic::{AtomicBool, Ordering}, mpsc},
    thread,
    time::{Duration, Instant},
};

/// How far Apple's recognition is on this computer.
#[derive(Clone, Copy, PartialEq, Debug, Default)]
pub enum Apple {
    #[default]
    Missing,
    /// macOS has to get Apple's model first.
    Supported,
    Ready,
}

/// The code of a failure of Apple's recognition itself.
pub const LOST: &str = "NO_APPLE";

/// Runs the program and gives what it printed, if it ended well in time.
fn run(helper: &Path, what: &str, most: Duration) -> Option<String> {
    let mut child = Command::new(helper).arg(what).stdin(Stdio::null()).stdout(Stdio::piped()).spawn().ok()?;
    let end = Instant::now() + most;
    let done = ended(&mut child, end);
    let mut said = String::new();
    std::io::Read::read_to_string(&mut child.stdout.take()?, &mut said).ok()?;
    done.then_some(said)
}

/// Waits for it, and stops it when that takes too long. True when it ended well.
fn ended(child: &mut Child, end: Instant) -> bool {
    loop {
        match child.try_wait() {
            Ok(Some(status)) => return status.success(),
            Ok(None) if Instant::now() < end => thread::sleep(Duration::from_millis(20)),
            _ => {
                let _ = child.kill();
                let _ = child.wait();
                return false;
            }
        }
    }
}

pub fn status(helper: &Path) -> Apple {
    match run(helper, "status", Duration::from_secs(20)).as_deref().map(str::trim) {
        Some("ready") => Apple::Ready,
        Some("supported") => Apple::Supported,
        _ => Apple::Missing,
    }
}

/// Has macOS download Apple's model.
pub fn prepare(helper: &Path) -> bool {
    run(helper, "prepare", Duration::from_secs(20 * 60)).is_some()
}

/// Writes one recording down as it comes in.
pub fn listen(helper: &Path, pieces: &mpsc::Receiver<Piece>) {
    let lost = || Fault::new(LOST, "Your Mac’s own dictation didn’t work. Press the microphone to get Slop Maker’s instead.");
    let Ok(mut child) = Command::new(helper).arg("listen").stdin(Stdio::piped()).stdout(Stdio::piped()).spawn() else {
        if let Ok(piece) = pieces.recv() {
            let _ = piece.said.send(Err(lost()));
        }
        return;
    };
    let (mut to, from) = (child.stdin.take(), child.stdout.take().expect("a pipe"));
    let text = Arc::new(Mutex::new(String::new()));
    let english = Arc::new(AtomicBool::new(false));
    let (heard, spoken) = (text.clone(), english.clone());
    let reading = thread::spawn(move || {
        for line in BufReader::new(from).lines().map_while(Result::ok) {
            match serde_json::from_str(&line) {
                Ok(Value::String(said)) => *lock(&heard) = said,
                Ok(about) => spoken.store(about["language"] == "en", Ordering::Relaxed),
                Err(_) => {}
            }
        }
    });
    // "Um" is a word in German and Portuguese, so only English goes without it.
    let words = || {
        let text = lock(&text);
        if english.load(Ordering::Relaxed) { tidy(&text) } else { text.split_whitespace().collect::<Vec<_>>().join(" ") }
    };
    let (mut count, mut loudest) = (0, 0f32);
    while let Ok(Piece { sound, last, said }) = pieces.recv() {
        loudest = sound.iter().fold(loudest, |most, s| most.max(s.abs()));
        count += sound.len();
        if count > MOST * RATE + RATE {
            let _ = said.send(Err(failed("That recording is too long. Speak for up to 5 minutes at a time.")));
            break;
        }
        let bytes: Vec<u8> = sound.iter().flat_map(|s| ((s.clamp(-1.0, 1.0) * 32767.0) as i16).to_le_bytes()).collect();
        let mut fine = to.as_mut().is_some_and(|to| to.write_all(&bytes).is_ok());
        if last {
            // The end of the sound is the end of what it reads.
            drop(to.take());
            fine = fine && ended(&mut child, Instant::now() + Duration::from_secs(60)) && reading.join().is_ok();
            let words = words();
            let _ = said.send(if !fine { Err(lost()) } else if words.is_empty() || loudest < 0.004 { Err(silence()) } else { Ok(words) });
            return;
        }
        if said.send(if fine { Ok(words()) } else { Err(lost()) }).is_err() || !fine {
            break;
        }
    }
    let _ = child.kill();
    let _ = child.wait();
}

#[cfg(all(test, unix))]
mod tests {
    use super::*;
    use crate::voice::Ears;
    use std::{fs, os::unix::fs::PermissionsExt};

    #[test]
    fn the_program_beside_the_app_writes_speech_down() {
        let dir = crate::util::test_folder();
        let helper = dir.join("hear");
        fs::write(&helper, "#!/bin/sh\ncase $1 in status) [ -f \"$0.got\" ] && echo ready || echo supported;; prepare) touch \"$0.got\";;\nlisten) [ -f \"$0.german\" ] || echo '{\"language\":\"en\"}'; head -c 20000 >/dev/null; echo '\"Um, make it\"'; cat >/dev/null; echo '\"Um, make it \\\"faster\\\".\"';; esac\n").unwrap();
        fs::set_permissions(&helper, fs::Permissions::from_mode(0o755)).unwrap();
        let ears = Ears::new(dir.join("voice"), Some(helper.clone()));
        assert_eq!((ears.look(), ears.ready()), (Apple::Supported, false));
        ears.get_apple().unwrap();
        assert!(ears.ready());
        let loud: Vec<u8> = (0..16_000).flat_map(|n| (if n % 50 < 25 { 9000i16 } else { -9000 }).to_le_bytes()).collect();
        ears.hear("a", 16_000, &loud, false).unwrap();
        thread::sleep(Duration::from_millis(400));
        assert_eq!(ears.hear("a", 16_000, &loud, false).unwrap(), "Make it");
        assert_eq!(ears.hear("a", 16_000, &[], true).unwrap(), "Make it \"faster\".");
        assert_eq!(ears.hear("b", 16_000, &[0; 32_000], true).unwrap_err().code, "SILENCE");
        // German keeps its "um".
        fs::write(dir.join("hear.german"), "").unwrap();
        assert_eq!(ears.hear("c", 16_000, &loud, true).unwrap(), "Um, make it \"faster\".");
        // When it fails, there is the app's own model to get.
        fs::write(&helper, "#!/bin/sh\nexit 1\n").unwrap();
        assert_eq!(ears.hear("d", 16_000, &loud, true).unwrap_err().code, LOST);
        assert_eq!((ears.ready(), ears.can_get_apple()), (false, false));
        // An older Mac, where it ends at once.
        let none = Ears::new(dir.join("voice"), Some("/bin/false".into()));
        assert_eq!((none.look(), none.ready()), (Apple::Missing, false));
        fs::remove_dir_all(dir).unwrap();
    }
}
