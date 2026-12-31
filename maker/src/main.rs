#![cfg_attr(all(windows, not(debug_assertions)), windows_subsystem = "windows")]
use slop_maker::update;
use std::process::exit;

fn fail(why: impl std::fmt::Display) -> ! {
    eprintln!("[slop-maker] {why}");
    exit(1)
}

/// The release workflow's own commands. The key comes from the repository's secret.
fn release(words: &[&str]) -> Result<String, String> {
    let secret = std::env::var("SLOP_MAKER_RELEASE_KEY").map_err(|_| "SLOP_MAKER_RELEASE_KEY is not set")?;
    let read = |file: &str| std::fs::read(file).map_err(|e| format!("{file}: {e}"));
    match words {
        ["public-key"] => Ok(update::public_key(&secret)?),
        ["sign-update", system, file, version, build, url] => {
            let build = build.parse().map_err(|_| "the build is a number, as yyyyMMddHHmm")?;
            Ok(update::sign(&read(file)?, system, version, build, url, &secret)?)
        }
        ["same-key", system, manifest] => update::same_key(&read(manifest)?, system, &secret)?.then(String::new).ok_or("the last release was signed with another key".into()),
        _ => Err("usage: slop-maker [public-key | sign-update <windows|mac> <file> <version> <build> <url> | same-key <windows|mac> <manifest>]".into()),
    }
}

fn main() {
    let words: Vec<String> = std::env::args().skip(1).collect();
    #[cfg(windows)]
    if words.first().is_some_and(|w| w == update::FINISH) {
        return update::finish(&words[1..]);
    }
    // The Finder used to pass a process number.
    if words.is_empty() || words[0].starts_with("-psn") {
        slop_maker::app::run();
    }
    match release(&words.iter().map(String::as_str).collect::<Vec<_>>()) {
        Ok(said) => println!("{said}"),
        Err(why) => fail(why),
    }
}
