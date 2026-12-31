//! Real speech, from the voice that comes with Windows and Mac, through the real model. It downloads 190 MB:
//! cargo test --test voice -- --ignored
use slop_maker::{util::{Stop, test_folder}, voice};
use std::{fs, process::Command};

const SAID: &str = "Make the dragon bigger and add a boss at the end.";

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
    voice::download(&dir, &|_| {}, &Stop::default()).unwrap_or_else(|why| panic!("{}", why.message));
    let text = voice::hear(&dir, &wave[start..]).unwrap_or_else(|why| panic!("{}", why.message)).to_lowercase();
    println!("Heard: {text}");
    assert!(text.contains("dragon") && text.contains("boss at the end"), "{text}");
    fs::remove_dir_all(dir).unwrap();
}
