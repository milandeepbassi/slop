//! Turns speech into text on this computer, while the person is still speaking. The engine (transcribe.cpp),
//! the model (NVIDIA's Parakeet Unified) and keeping it loaded follow T3 Code. No sound ever leaves the
//! computer. The model is downloaded once, when the person first wants to speak.
use crate::{site::agent, util::{Fault, Stop, hex, lock}};
use sha2::{Digest, Sha256};
use std::{
    fs, io::{self, Read, Write},
    path::{Path, PathBuf},
    sync::{Arc, Mutex, mpsc},
    thread,
    time::{Duration, Instant},
};

mod apple;
pub use apple::Apple;

const NAME: &str = "parakeet-unified-en-0.6b-Q8_0.gguf";
const FROM: &str = "https://huggingface.co/handy-computer/parakeet-unified-en-0.6b-gguf/resolve/7e948f21b7bdbac698d3318db9d350f1096f3b6c/parakeet-unified-en-0.6b-Q8_0.gguf";
const PRINT: &str = "4b50b6dd862bf6e346929aaf4f5eaacec003bfa3f56462d6c874b41ef2f38795";
/// The model before this one, which nothing uses any more.
const BEFORE: &str = "ggml-small-q5_1.bin";
/// Samples in a second, for the model.
const RATE: usize = 16_000;
/// The longest recording, in seconds.
const MOST: usize = 300;
/// How long the model stays in memory after it was last used.
const KEPT: Duration = Duration::from_secs(5 * 60);

fn failed(why: &str) -> Fault {
    Fault::new("FAILED", why)
}

pub fn model(folder: &Path) -> Option<PathBuf> {
    let path = folder.join(NAME);
    path.is_file().then_some(path)
}

/// Gets the model, and keeps it only if it is exactly the one this app was made with.
pub fn download(folder: &Path, progress: &dyn Fn(f64), stop: &Stop) -> Result<(), Fault> {
    let lost = || failed("Couldn’t download it. Check your connection and try again.");
    fs::create_dir_all(folder)?;
    let temp = folder.join("new");
    let result = (|| {
        let answer = agent(Duration::from_secs(3600), 5).get(FROM).call().map_err(|_| lost())?;
        if !answer.status().is_success() {
            return Err(lost());
        }
        let total = answer.headers().get("content-length").and_then(|l| l.to_str().ok()?.parse::<f64>().ok()).unwrap_or(0.0);
        let (mut from, mut to, mut print, mut done, mut piece) = (answer.into_body().into_reader(), fs::File::create(&temp)?, Sha256::new(), 0u64, vec![0; 1 << 16]);
        loop {
            stop.check()?;
            let count = from.read(&mut piece).map_err(|_| lost())?;
            if count == 0 { break }
            print.update(&piece[..count]);
            to.write_all(&piece[..count])?;
            done += count as u64;
            if total > 0.0 { progress(done as f64 / total) }
        }
        to.flush()?;
        drop(to);
        if hex(&print.finalize()) != PRINT {
            return Err(failed("The download is damaged. Try again."));
        }
        fs::rename(&temp, folder.join(NAME))?;
        let _: io::Result<()> = fs::remove_file(folder.join(BEFORE));
        Ok(())
    })();
    let _: io::Result<()> = fs::remove_file(&temp);
    result
}

fn silence() -> Fault {
    Fault::new("SILENCE", "No speech was heard. Check your microphone and try again.")
}

/// A piece of a recording, and who waits for the words so far.
struct Piece {
    sound: Vec<f32>,
    last: bool,
    said: mpsc::Sender<Result<String, Fault>>,
}

/// Hears one recording at a time.
pub struct Ears {
    folder: PathBuf,
    /// The program for Apple's recognition, on a Mac, and how far that is.
    helper: Option<PathBuf>,
    apple: Mutex<Apple>,
    model: Arc<Mutex<Kept>>,
    /// The recording that goes on now: its name, its sound and where its pieces go.
    now: Mutex<Option<(String, Resampler, mpsc::Sender<Piece>)>>,
}

impl Ears {
    pub fn new(folder: PathBuf, helper: Option<PathBuf>) -> Self {
        Self { folder, helper, apple: Mutex::default(), model: Arc::default(), now: Mutex::default() }
    }

    /// Finds out whether this computer has Apple's recognition. That takes a moment.
    pub fn look(&self) -> Apple {
        let found = self.helper.as_deref().map_or(Apple::Missing, apple::status);
        *lock(&self.apple) = found;
        found
    }

    /// Whether the person can speak now.
    pub fn ready(&self) -> bool {
        self.apples() || model(&self.folder).is_some()
    }

    /// Whether only macOS has something to get.
    pub fn can_get_apple(&self) -> bool {
        *lock(&self.apple) == Apple::Supported
    }

    pub fn get_apple(&self) -> Result<(), Fault> {
        let got = self.helper.as_deref().is_some_and(apple::prepare) && self.look() == Apple::Ready;
        if !got {
            // Then there is still the model that works everywhere.
            *lock(&self.apple) = Apple::Missing;
        }
        if got { Ok(()) } else { Err(failed("macOS couldn’t get Apple’s dictation ready. You can download Slop Maker’s own instead.")) }
    }

    /// Who has downloaded the model already goes on with it.
    fn apples(&self) -> bool {
        *lock(&self.apple) == Apple::Ready && model(&self.folder).is_none()
    }

    /// Loads the model, so that it is there when the person starts to speak.
    pub fn prepare(&self) -> Result<(), Fault> {
        if self.apples() { Ok(()) } else { load(&self.model, &self.path()?, false).map(|_| ()) }
    }

    fn path(&self) -> Result<PathBuf, Fault> {
        model(&self.folder).ok_or_else(|| Fault::new("NO_VOICE", "Set up dictation first."))
    }

    /// The next piece of a recording, as 16-bit samples, `rate` a second. Gives everything said so far.
    pub fn hear(&self, id: &str, rate: usize, sound: &[u8], last: bool) -> Result<String, Fault> {
        let helper = self.helper.clone().filter(|_| self.apples());
        let path = if helper.is_some() { PathBuf::new() } else { self.path()? };
        if !(8_000..=192_000).contains(&rate) {
            return Err(failed("The recording can’t be read."));
        }
        let (said, answer) = mpsc::channel();
        {
            let mut now = lock(&self.now);
            if now.as_ref().is_none_or(|(known, ..)| known != id) {
                let (to, from) = mpsc::channel();
                let model = self.model.clone();
                thread::spawn(move || match helper {
                    Some(helper) => apple::listen(&helper, &from),
                    None => listen(&model, &path, &from),
                });
                *now = Some((id.into(), Resampler::new(rate), to));
            }
            let (_, resampler, to) = now.as_mut().expect("just made");
            let (pairs, _) = sound.as_chunks::<2>();
            let mut sound = resampler.take(pairs.iter().map(|p| f32::from(i16::from_le_bytes(*p)) / 32768.0));
            if last {
                sound.extend(resampler.take(std::iter::repeat_n(0.0, rate / 4)));
            }
            to.send(Piece { sound, last, said }).map_err(|_| failed("Dictation stopped. Try again."))?;
            if last {
                *now = None;
            }
        }
        let heard = answer.recv().map_err(|_| failed("Dictation stopped. Try again."))?;
        if heard.as_ref().is_err_and(|why| why.code == apple::LOST) {
            // Until the app starts again, it offers its own model.
            *lock(&self.apple) = Apple::Missing;
            self.forget(id);
        }
        heard
    }

    /// The person doesn't want this recording.
    pub fn forget(&self, id: &str) {
        let mut now = lock(&self.now);
        if now.as_ref().is_some_and(|(known, ..)| known == id) {
            *now = None;
        }
    }
}

/// Changes a recording to the model's rate, piece by piece.
struct Resampler {
    /// Samples of the recording for each one made.
    step: f64,
    /// How many samples on each side count, and how much, 64 steps to a sample.
    reach: usize,
    weights: Vec<f32>,
    /// What is still needed of the recording, and where in it the next sample is.
    held: Vec<f32>,
    at: f64,
}

impl Resampler {
    fn new(rate: usize) -> Self {
        let step = rate as f64 / RATE as f64;
        // What is too high for the new rate must go, or it comes back as noise.
        let pass = (1.0 / step).min(1.0) * 0.95;
        let reach = (16.0 / pass).ceil() as usize;
        let weights = (0..=reach * 64).map(|n| {
            let x = n as f64 / 64.0;
            let wave = if n == 0 { 1.0 } else { let a = std::f64::consts::PI * x * pass; a.sin() / a };
            (wave * pass * (0.5 + 0.5 * (std::f64::consts::PI * x / reach as f64).cos())) as f32
        }).collect();
        Self { step, reach, weights, held: vec![0.0; reach], at: reach as f64 }
    }

    fn take(&mut self, sound: impl Iterator<Item = f32>) -> Vec<f32> {
        self.held.extend(sound);
        let mut made = vec![];
        while self.at as usize + self.reach + 1 < self.held.len() {
            let middle = self.at as usize;
            made.push((middle + 1 - self.reach..=middle + self.reach).map(|n| self.held[n] * self.weights[((n as f64 - self.at).abs() * 64.0).round() as usize]).sum());
            self.at += self.step;
        }
        let over = (self.at as usize).saturating_sub(self.reach).min(self.held.len());
        self.held.drain(..over);
        self.at -= over as f64;
        made
    }
}

/// Leaves out what isn't worth writing down, such as [noise], and "um".
fn tidy(text: &str) -> String {
    let sounds = regex_lite::Regex::new(r"\[[^\]]*\]|<[^>]*>").expect("a valid pattern");
    let fillers = regex_lite::Regex::new(r"(?i)(^|[\s,]+)(?:u+h+m*|u+m+|erm+|h+m+)\b(?:,|\.{3}|…)?").expect("a valid pattern");
    let text = sounds.replace_all(text, " ");
    let kept = fillers.replace_all(&text, |found: &regex_lite::Captures| if found[1].is_empty() { "" } else { " " });
    let kept = kept.split_whitespace().collect::<Vec<_>>().join(" ");
    let kept = kept.trim_start_matches([',', '.', ' ']);
    // What came after an "Um" now starts the sentence.
    let mut letters = kept.chars();
    match letters.next() {
        Some(first) if text.trim_start().starts_with(char::is_uppercase) => first.to_uppercase().collect::<String>() + letters.as_str(),
        _ => kept.into(),
    }
}

#[cfg(feature = "voice")]
use engine::{Kept, listen, load};
#[cfg(feature = "voice")]
mod engine {
    use super::*;
    use transcribe_cpp::{Backend, Model, ModelOptions, ParakeetBufferedStreamOptions, RunOptions, Session, SessionOptions, StreamExtension, StreamOptions};

    /// How much before a bit of speech, of it, and after it the model hears at once, in milliseconds. A
    /// smaller bit shows words sooner, but the rest is heard again each time, so it takes a faster computer.
    /// The first is what T3 Code uses on a graphics card, the second is the model's own.
    const PACES: [(i32, i32, i32); 4] = [(5600, 560, 560), (5600, 1040, 1040), (5600, 2080, 1040), (5600, 4000, 1040)];

    /// The model, while it is in memory.
    #[derive(Default)]
    pub struct Kept {
        model: Option<(Model, usize)>,
        used: Option<Instant>,
        /// The graphics chip failed here, so the processor does it.
        plain: bool,
    }

    fn why(error: transcribe_cpp::Error) -> Fault {
        eprintln!("[voice] {error}");
        failed("Your speech couldn’t be turned into text. Try again.")
    }

    pub fn load(kept: &Arc<Mutex<Kept>>, path: &Path, plain: bool) -> Result<(Model, usize), Fault> {
        #[cfg(target_arch = "x86_64")]
        if !(is_x86_feature_detected!("avx2") && is_x86_feature_detected!("fma") && is_x86_feature_detected!("f16c") && is_x86_feature_detected!("bmi2")) {
            return Err(failed("This computer’s processor is too old for dictation."));
        }
        let mut now = lock(kept);
        now.used = Some(Instant::now());
        if plain && !now.plain {
            (now.plain, now.model) = (true, None);
        }
        if let Some(model) = &now.model {
            return Ok(model.clone());
        }
        transcribe_cpp::disable_logging();
        let with = |backend| Model::load_with(path, &ModelOptions { backend, ..Default::default() });
        let model = if now.plain { with(Backend::CpuAccel) } else { with(Backend::Auto).or_else(|_| with(Backend::CpuAccel)) }.map_err(why)?;
        let pace = pace(&model)?;
        now.model = Some((model.clone(), pace));
        now.used = Some(Instant::now());
        drop(now);
        // It takes a lot of memory, so it goes once nobody speaks for a while.
        let kept = kept.clone();
        thread::spawn(move || {
            loop {
                let left = lock(&kept).used.map_or(Duration::ZERO, |used| KEPT.saturating_sub(used.elapsed()));
                if left.is_zero() {
                    lock(&kept).model = None;
                    return;
                }
                thread::sleep(left);
            }
        });
        Ok((model, pace))
    }

    /// The quickest pace this computer keeps up with, with room to spare. Trying it also gets the model going.
    fn pace(model: &Model) -> Result<usize, Fault> {
        let mut session = session(model)?;
        let mut time = |ms: usize| {
            let began = Instant::now();
            session.run(&vec![0.0; RATE / 1000 * ms], &RunOptions::default()).map(|_| began.elapsed().as_secs_f64()).map_err(why)
        };
        time(1000)?;
        let second = time(6000)? / 6.0;
        let fits = |(before, bit, after): &(i32, i32, i32)| second * f64::from(before + bit + after) < 0.7 * f64::from(*bit);
        let pace = PACES.iter().position(fits).unwrap_or(PACES.len() - 1);
        eprintln!("[voice] on {}: {:.0} ms for a second of speech, pace {pace}", model.backend(), second * 1000.0);
        Ok(pace)
    }

    fn session(model: &Model) -> Result<Session, Fault> {
        // Half the cores, as a game may be in the making too.
        let threads = thread::available_parallelism().map_or(4, |n| (n.get() / 2).clamp(3, 8).min(n.get()));
        model.session_with(&SessionOptions { n_threads: threads as i32, ..Default::default() }).map_err(why)
    }

    /// Writes one recording down as it comes in.
    pub fn listen(kept: &Arc<Mutex<Kept>>, path: &Path, pieces: &mpsc::Receiver<Piece>) {
        let opened = load(kept, path, false).and_then(|(model, pace)| Ok((session(&model)?, PACES[pace])));
        let (mut opened, (before, bit, after)) = match opened {
            Ok(opened) => opened,
            Err(fault) => {
                if let Ok(piece) = pieces.recv() {
                    let _ = piece.said.send(Err(fault));
                }
                return;
            }
        };
        let family = StreamExtension::ParakeetBuffered(ParakeetBufferedStreamOptions { left_ms: Some(before), chunk_ms: Some(bit), right_ms: Some(after) });
        let mut stream = opened.stream(&RunOptions::default(), &StreamOptions { family: Some(family), ..Default::default() }).inspect_err(|error| eprintln!("[voice] {error}")).ok();
        let (mut all, mut loudest, mut text) = (Vec::new(), 0f32, String::new());
        while let Ok(Piece { sound, last, said }) = pieces.recv() {
            loudest = sound.iter().fold(loudest, |most, s| most.max(s.abs()));
            all.extend_from_slice(&sound);
            if all.len() > MOST * RATE + RATE {
                let _ = said.send(Err(failed("That recording is too long. Speak for up to 5 minutes at a time.")));
                return;
            }
            if let Some(writer) = &mut stream {
                let fed = if sound.is_empty() { Ok(()) } else { writer.feed(&sound).map(|_| ()) };
                match fed.and_then(|()| if last { writer.finalize().map(|_| ()) } else { Ok(()) }) {
                    Ok(()) => text = if last { writer.text().full } else { writer.text().display() },
                    Err(error) => {
                        eprintln!("[voice] {error}");
                        stream = None;
                    }
                }
            }
            // It failed on the way, so the whole recording is done again, on the processor.
            if last && stream.is_none() {
                let again = load(kept, path, true).and_then(|(model, _)| session(&model)).and_then(|mut s| s.run(&all, &RunOptions::default()).map_err(why));
                match again {
                    Ok(heard) => text = heard.text,
                    Err(fault) => {
                        let _ = said.send(Err(fault));
                        return;
                    }
                }
            }
            lock(kept).used = Some(Instant::now());
            let words = tidy(&text);
            // From silence it could make words up.
            let heard = if loudest < 0.004 || last && (words.is_empty() || all.len() < RATE / 4) { if last { Err(silence()) } else { Ok(String::new()) } } else { Ok(words) };
            if said.send(heard).is_err() || last {
                return;
            }
        }
    }
}

#[cfg(not(feature = "voice"))]
type Kept = ();
#[cfg(not(feature = "voice"))]
fn load(_: &Arc<Mutex<Kept>>, _: &Path, _: bool) -> Result<(), Fault> {
    Err(failed("This build has no dictation."))
}
#[cfg(not(feature = "voice"))]
fn listen(_: &Arc<Mutex<Kept>>, _: &Path, pieces: &mpsc::Receiver<Piece>) {
    if let Ok(Piece { said, .. }) = pieces.recv() {
        let _ = said.send(Err(failed("This build has no dictation.")));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_words_are_written_down() {
        assert_eq!(tidy("[noise]  make it  faster"), "make it faster");
        assert_eq!(tidy("Um, make the dragon, uh, bigger"), "Make the dragon bigger");
        assert_eq!(tidy("An umbrella and a hummingbird"), "An umbrella and a hummingbird");
        assert_eq!(Ears::new(crate::util::test_folder(), None).hear("a", 48_000, &[0; 400], true).unwrap_err().code, "NO_VOICE");
    }

    #[test]
    fn pieces_of_a_recording_become_one_at_the_models_rate() {
        for rate in [16_000, 44_100, 48_000] {
            let tone = |high: f64| (0..rate).map(move |n| (std::f64::consts::TAU * high * n as f64 / rate as f64).sin() as f32).collect::<Vec<_>>();
            let change = |sound: &[f32], size: usize| { let mut r = Resampler::new(rate); sound.chunks(size).flat_map(|part| r.take(part.iter().copied())).collect::<Vec<_>>() };
            let (whole, parts) = (change(&tone(440.0), rate), change(&tone(440.0), 777));
            assert!(whole.len().abs_diff(RATE) < 60, "{}", whole.len());
            assert_eq!(whole.len(), parts.len());
            assert!(whole.iter().zip(&parts).all(|(a, b)| (a - b).abs() < 1e-4));
            for (n, value) in whole.iter().enumerate().skip(200) {
                let right = (std::f64::consts::TAU * 440.0 * n as f64 / RATE as f64).sin() as f32;
                assert!((value - right).abs() < 0.03, "{rate}: {n} is {value}, not {right}");
            }
            if rate > RATE {
                assert!(change(&tone(12_000.0), rate).iter().skip(200).all(|v| v.abs() < 0.03), "{rate}");
            }
        }
    }
}
