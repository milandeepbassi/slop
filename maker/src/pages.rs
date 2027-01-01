//! The app's own pages and Slop's game frame, which are built into it, and what each may load.

use crate::project;

/// Where the pages are. Windows shows the app's own scheme as a local web address.
pub const ORIGIN: &str = if cfg!(windows) { "http://maker.localhost" } else { "maker://localhost" };

const FULL_EYES: &str = "/tester/full-eyes.js";

pub struct Page {
    pub kind: &'static str,
    pub body: Vec<u8>,
    pub policy: String,
    /// A game's frame has no origin of its own, so its files are open to any.
    pub game: bool,
}

macro_rules! studio {
    ($name:literal) => { include_bytes!(concat!("../../public/games/studio/", $name)) };
}

fn file(path: &str) -> Option<&'static [u8]> {
    Some(match path {
        "/ui/index.html" => include_bytes!("../ui/index.html"),
        "/ui/style.css" => include_bytes!("../ui/style.css"),
        "/ui/bridge.js" => include_bytes!("../ui/bridge.js"),
        "/ui/frame.js" => include_bytes!("../ui/frame.js"),
        "/ui/app.js" => include_bytes!("../ui/app.js"),
        "/ui/bits.js" => include_bytes!("../ui/bits.js"),
        "/ui/composer.js" => include_bytes!("../ui/composer.js"),
        "/ui/voice.js" => include_bytes!("../ui/voice.js"),
        "/ui/setup.js" => include_bytes!("../ui/setup.js"),
        "/ui/mark.svg" => include_bytes!("../ui/mark.svg"),
        "/ui/inter.woff2" => include_bytes!("../ui/inter.woff2"),
        "/ui/archivo.woff2" => include_bytes!("../ui/archivo.woff2"),
        "/tester/index.html" => include_bytes!("../tester/index.html"),
        "/tester/tester.js" => include_bytes!("../tester/tester.js"),
        FULL_EYES => include_bytes!("../tester/full-eyes.js"),
        "/games/studio/eyes.js" => include_bytes!("../tester/eyes.js"),
        "/games/studio/index.html" => studio!("index.html"),
        "/games/studio/blueprint.js" => studio!("blueprint.js"),
        "/games/studio/engine.js" => studio!("engine.js"),
        "/games/studio/paint.js" => studio!("paint.js"),
        "/games/studio/scenery.js" => studio!("scenery.js"),
        "/games/studio/crafted.js" => studio!("crafted.js"),
        "/games/studio/game.js" => studio!("game.js"),
        "/games/studio/three.js" => studio!("three.js"),
        _ => return None,
    })
}

/// `token` lets the window's own page, and no other, ask the app for things.
pub fn page(path: &str, token: &str) -> Option<Page> {
    let body = match path {
        "/ui/index.html" => String::from_utf8_lossy(file(path)?).replace("{token}", token).into_bytes(),
        // The same frame with eyes, for the test.
        "/games/studio/test.html" => String::from_utf8_lossy(file("/games/studio/index.html")?).replacen("<script", "<script src=\"eyes.js\"></script>\n  <script", 1).into_bytes(),
        _ => file(path)?.to_vec(),
    };
    let kind = match path.rsplit('.').next()? {
        "html" => "text/html; charset=utf-8",
        "js" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "svg" => "image/svg+xml",
        _ => "font/woff2",
    };
    let game = path.starts_with("/games/");
    let policy = if game {
        // The same rules as Slop's own game frame.
        let own = format!("{ORIGIN}/games/");
        format!("default-src 'none'; script-src {own} 'unsafe-inline' blob:; style-src {own} 'unsafe-inline'; font-src {own} data: blob:; img-src {own} data: blob:; \
                 media-src {own} data: blob:; connect-src {own} data: blob:; worker-src {own} blob:; base-uri 'none'; form-action 'none'; sandbox allow-scripts")
    } else {
        format!("default-src 'none'; script-src {ORIGIN}/ui/ {ORIGIN}/tester/; style-src {ORIGIN}/ui/ 'unsafe-inline'; img-src {ORIGIN}/ui/ {ORIGIN}/given/ {ORIGIN}/seen/ blob: data:; font-src {ORIGIN}/ui/; \
                 connect-src {ORIGIN}/do/ {ORIGIN}/seen/ {ORIGIN}/test/; frame-src {ORIGIN}/games/ {ORIGIN}/full/; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
    };
    Some(Page { kind, body, policy, game })
}

/// A file of a full game. `game` is the first part of its address, and `test` puts the eyes in.
/// `read` gives the file. Slop's own script always comes from here.
pub fn full_page(game: &str, path: &str, test: bool, read: impl FnOnce(&str) -> Option<Vec<u8>>) -> Option<Page> {
    let own = format!("{ORIGIN}/full/{game}/");
    let body = match path {
        "slop.js" => project::SLOP_JS.into(),
        "slop-eyes.js" if test => file(FULL_EYES)?.to_vec(),
        "index.html" if test => {
            let text = String::from_utf8_lossy(&read(path)?).into_owned();
            // Before everything else on the page, so it sees every mistake.
            let at = text.to_ascii_lowercase().find("<head").and_then(|n| text[n..].find('>').map(|m| n + m + 1)).unwrap_or(0);
            format!("{}<script src=\"slop-eyes.js\"></script>{}", &text[..at], &text[at..]).into_bytes()
        }
        _ => read(path)?,
    };
    // The same rules as on Slop: its own files and nothing else.
    let policy = format!("default-src 'none'; script-src {own} 'unsafe-inline' 'wasm-unsafe-eval' blob:; style-src {own} 'unsafe-inline'; font-src {own} data: blob:; \
        img-src {own} data: blob:; media-src {own} data: blob:; connect-src {own} data: blob:; worker-src {own} blob:; base-uri 'none'; form-action 'none'; sandbox allow-scripts allow-pointer-lock");
    Some(Page { kind: project::kind(path)?, body, policy, game: true })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn everything_a_page_names_is_served() {
        for (path, base) in [("/ui/index.html", ""), ("/ui/style.css", "/ui/"), ("/tester/index.html", ""), ("/games/studio/test.html", "/games/studio/")] {
            let text = String::from_utf8(page(path, "t0k3n").unwrap().body).unwrap();
            let named = text.split(['"', '\'', '(', ')']).filter(|p| [".js", ".css", ".svg", ".woff2"].iter().any(|e| p.ends_with(e)));
            let mut count = 0;
            for part in named {
                assert!(page(&format!("{base}{part}"), "").is_some(), "{path} names {part}");
                count += 1;
            }
            assert!(count > 0 && !text.contains("{token}"), "{path}");
        }
        assert!(page("/ui/../Cargo.toml", "").is_none());
    }
}
