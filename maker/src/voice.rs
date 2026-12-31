//! Turns speech into text on this computer, with OpenAI's Whisper model run by whisper.cpp. No sound ever
//! leaves the computer. The model is downloaded once, when the person first wants to speak.
use crate::{site::agent, util::{Fault, Stop, hex}};
use sha2::{Digest, Sha256};
use std::{
    fs, io::{self, Read, Write},
    path::{Path, PathBuf},
    time::Duration,
};

const NAME: &str = "ggml-small-q5_1.bin";
const FROM: &str = "https://huggingface.co/ggerganov/whisper.cpp/resolve/f281eb45af861ab5e5297d23694b7d46e090c02c/ggml-small-q5_1.bin";
const PRINT: &str = "ae85e4a935d7a567bd102fe55afc16bb595bdb618e11b2fc7591bc08120411bb";
/// Samples in a second.
pub const RATE: usize = 16_000;
/// The longest recording, in seconds.
const MOST: usize = 300;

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
        Ok(fs::rename(&temp, folder.join(NAME))?)
    })();
    let _: io::Result<()> = fs::remove_file(&temp);
    result
}

/// What was said. `sound` is 16-bit samples, `RATE` a second.
pub fn hear(folder: &Path, sound: &[u8]) -> Result<String, Fault> {
    let model = model(folder).ok_or_else(|| Fault::new("NO_VOICE", "Set up dictation first."))?;
    let (pairs, _) = sound.as_chunks::<2>();
    if pairs.len() > MOST * RATE {
        return Err(failed("That recording is too long. Speak for up to 5 minutes at a time."));
    }
    let mut samples: Vec<f32> = pairs.iter().map(|p| f32::from(i16::from_le_bytes(*p)) / 32768.0).collect();
    // From silence it would make words up.
    let loudest = samples.iter().fold(0f32, |most, s| most.max(s.abs()));
    if samples.len() < RATE / 4 || loudest < 0.004 {
        return Err(Fault::new("SILENCE", "No speech was heard. Check your microphone and try again."));
    }
    // It needs a little more than a second.
    samples.resize(samples.len().max(RATE * 5 / 4), 0.0);
    let text = words(&model, &samples).map_err(|why| failed(&format!("Your speech couldn’t be turned into text: {why}")))?;
    let text = tidy(&text);
    if text.is_empty() { Err(Fault::new("SILENCE", "No speech was heard. Check your microphone and try again.")) } else { Ok(text) }
}

/// Leaves out what isn't speech, such as [BLANK_AUDIO] and (music).
fn tidy(text: &str) -> String {
    let sounds = regex_lite::Regex::new(r"\[[^\]]*\]|\([^)]*\)|♪").expect("a valid pattern");
    sounds.replace_all(text, " ").split_whitespace().collect::<Vec<_>>().join(" ")
}

#[cfg(feature = "voice")]
fn words(model: &Path, samples: &[f32]) -> Result<String, Box<dyn std::error::Error>> {
    use whisper_rs::{FullParams, SamplingStrategy, WhisperContext, WhisperContextParameters};
    whisper_rs::install_logging_hooks();
    let context = WhisperContext::new_with_params(model, WhisperContextParameters::default())?;
    let mut state = context.create_state()?;
    let mut how = FullParams::new(SamplingStrategy::Greedy { best_of: 1 });
    // Half the cores, as a game may be in the making too.
    how.set_n_threads(std::thread::available_parallelism().map_or(4, |n| (n.get() / 2).clamp(2, 8) as i32));
    how.set_language(Some("auto"));
    how.set_no_timestamps(true);
    how.set_suppress_nst(true);
    how.set_print_progress(false);
    how.set_print_realtime(false);
    how.set_print_special(false);
    how.set_print_timestamps(false);
    state.full(how, samples)?;
    Ok(state.as_iter().map(|part| part.to_str_lossy().map(|t| t.into_owned()).unwrap_or_default()).collect::<Vec<_>>().join(" "))
}

#[cfg(not(feature = "voice"))]
fn words(_: &Path, _: &[f32]) -> Result<String, Box<dyn std::error::Error>> {
    Err("this build has no dictation".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_speech_is_kept_and_silence_is_not_guessed_at() {
        assert_eq!(tidy("[BLANK_AUDIO]  make it (music) faster ♪"), "make it faster");
        let dir = crate::util::test_folder();
        assert_eq!(hear(&dir, &[0; 40_000]).unwrap_err().code, "NO_VOICE");
        fs::write(dir.join(NAME), "x").unwrap();
        assert_eq!(hear(&dir, &[0; 40_000]).unwrap_err().code, "SILENCE");
        fs::remove_dir_all(dir).unwrap();
    }
}
