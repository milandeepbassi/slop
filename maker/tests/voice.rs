//! Real speech, from the voice that comes with Windows and Mac, through the real model. It downloads 731 MB:
//! cargo test --test voice -- --ignored
use slop_maker::{util::{Stop, test_folder}, voice};
use std::{fs, path::Path, process::Command, thread, time::{Duration, Instant}};

const SAID: &str = "Make the dragon bigger and add a boss at the end. The player should jump higher when they hold the space bar. \
Change the sky to a dark purple sunset, and let the enemies drop gold coins. When the player has fifty coins, open a secret door behind the waterfall.";

/// The sentences, spoken by this computer, as 16-bit samples, 16,000 a second.
fn spoken(dir: &Path) -> Vec<u8> {
    let sound = dir.join("said.wav");
    let made = if cfg!(windows) {
        let script = format!(
            "Add-Type -AssemblyName System.Speech;$v=New-Object System.Speech.Synthesis.SpeechSynthesizer;\
             $v.SetOutputToWaveFile('{}',(New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(16000,'Sixteen','Mono')));$v.Speak('{SAID}');$v.Dispose()",
            sound.display()
        );
        Command::new("powershell").args(["-NoProfile", "-Command", &script]).status()
    } else {
        Command::new("say").args(["--data-format=LEI16@16000", "-o"]).arg(&sound).arg(SAID).status()
    };
    assert!(made.unwrap().success());
    let wave = fs::read(&sound).unwrap();
    let start = wave.windows(4).position(|w| w == b"data").unwrap() + 8;
    wave[start..].to_vec()
}

/// Speaks twice, and wants these words back, in the time it takes to say it, a quarter of a second at a time.
fn speak(ears: &voice::Ears, sound: &[u8], words: &[&str]) {
    let hear = |id, part: &[u8], last| ears.hear(id, 16_000, part, last).unwrap_or_else(|why| panic!("{}", why.message));
    for id in ["first", "second"] {
        let (began, mut first, mut most, mut sent) = (Instant::now(), None, Duration::ZERO, 0);
        while sent + 8000 < sound.len() {
            let spoken = ((began.elapsed().as_secs_f64() * 32_000.0) as usize / 2 * 2).min(sound.len());
            if spoken < sent + 8000 {
                thread::sleep(Duration::from_millis(20));
                continue;
            }
            let asked = Instant::now();
            if !hear(id, &sound[sent..spoken], false).is_empty() {
                first.get_or_insert(began.elapsed());
            }
            most = most.max(asked.elapsed());
            sent = spoken;
        }
        let stopped = Instant::now();
        let text = hear(id, &sound[sent..], true);
        println!("{:.0} s of speech: first words after {first:.1?}, longest wait {most:.1?}, all of it {:.1?} after the end\nHeard: {text}", sound.len() as f64 / 32_000.0, stopped.elapsed());
        let text = text.to_lowercase().replace("space bar", "spacebar");
        assert!(first.is_some(), "no words while speaking");
        assert!(words.iter().all(|word| text.contains(word)), "{text}");
    }
}

const WORDS: [&str; 6] = ["dragon", "boss at the end", "purple", "coins", "waterfall", "spacebar"];

#[test]
#[ignore = "needs the internet and a computer that can talk"]
fn speech_becomes_text() {
    let dir = test_folder();
    let sound = spoken(&dir);
    voice::download(&dir, &|_| {}, &Stop::default()).unwrap_or_else(|why| panic!("{}", why.message));
    let ears = voice::Ears::new(dir.clone(), None);
    let began = Instant::now();
    ears.prepare().unwrap_or_else(|why| panic!("{}", why.message));
    println!("Ready after {:.1?}", began.elapsed());
    speak(&ears, &sound, &WORDS);
    fs::remove_dir_all(dir).unwrap();
}

#[test]
#[cfg(target_os = "macos")]
#[ignore = "needs macOS 26 and Xcode 26"]
fn apple_turns_speech_into_text() {
    let dir = test_folder();
    let helper = dir.join("slop-hear");
    assert!(Command::new("mac/hear/build.sh").arg(&helper).status().unwrap().success());
    let mut ears = voice::Ears::new(dir.clone(), Some(helper.clone()));
    let (mut found, mut words) = (ears.look(), &WORDS[..]);
    if found == voice::Apple::Missing {
        // GitHub's Macs are virtual ones, which Apple's newer recognition doesn't run on.
        println!("Going on with macOS's older dictation");
        let older = dir.join("older");
        fs::write(&older, format!("#!/bin/sh\nSLOP_HEAR_DICTATION=1 exec '{}' \"$@\"\n", helper.display())).unwrap();
        assert!(Command::new("chmod").arg("+x").arg(&older).status().unwrap().success());
        ears = voice::Ears::new(dir.clone(), Some(older));
        found = ears.look();
        // To macOS's dictation, "space bar" is a command that types a space.
        words = &WORDS[..5];
    }
    println!("Apple's recognition: {found:?}");
    if found == voice::Apple::Supported {
        let began = Instant::now();
        ears.get_apple().unwrap_or_else(|why| panic!("{}", why.message));
        println!("Ready after {:.1?}", began.elapsed());
    }
    assert!(ears.ready(), "no Apple recognition here");
    speak(&ears, &spoken(&dir), words);
    fs::remove_dir_all(dir).unwrap();
}
