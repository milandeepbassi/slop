//! Real speech, from the voice that comes with Windows and Mac, through the real model. It downloads 731 MB:
//! cargo test --test voice -- --ignored
use slop_maker::{util::{Stop, test_folder}, voice};
use std::{fs, process::Command, thread, time::{Duration, Instant}};

const SAID: &str = "Make the dragon bigger and add a boss at the end. The player should jump higher when they hold the space bar. \
Change the sky to a dark purple sunset, and let the enemies drop gold coins. When the player has fifty coins, open a secret door behind the waterfall.";

#[test]
#[ignore = "needs the internet and a computer that can talk"]
fn speech_becomes_text() {
    let dir = test_folder();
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
    let sound = &wave[start..];
    voice::download(&dir, &|_| {}, &Stop::default()).unwrap_or_else(|why| panic!("{}", why.message));
    let ears = voice::Ears::new(dir.clone());
    let hear = |id, part: &[u8], last| ears.hear(id, 16_000, part, last).unwrap_or_else(|why| panic!("{}", why.message));
    let began = Instant::now();
    ears.prepare().unwrap_or_else(|why| panic!("{}", why.message));
    println!("Ready after {:.1?}", began.elapsed());
    for id in ["first", "second"] {
        // As it is spoken, a quarter of a second at a time.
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
        assert!(["dragon", "boss at the end", "spacebar", "purple", "coins", "waterfall"].iter().all(|word| text.contains(word)), "{text}");
    }
    fs::remove_dir_all(dir).unwrap();
}
