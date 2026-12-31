//! The folder of a full game. The AI works on it through a few tools of the app's own, so it needs no
//! shell and can touch nothing outside it. Each version is a list of files, kept by what is in them.
use crate::util::{Fault, first, hex, write_whole};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::{
    collections::HashSet,
    fs,
    path::{Path, PathBuf},
};

/// What Slop hosts for one game.
pub const MOST_BYTES: u64 = 50 << 20;
pub const MOST_FILES: usize = 500;
const MOST_ONE: u64 = 20 << 20;
/// What the AI reads or writes at once.
const MOST_TEXT: usize = 200_000;
const MOST_READ: usize = 40_000;

/// Files Slop adds itself.
pub const SLOP_JS: &str = include_str!("../kit/slop.js");
/// A still and a strip of moving pictures, for lists and for phones.
pub const COVER: &str = "slop-cover.jpg";
pub const CLIP: &str = "slop-clip.jpg";

const KINDS: [(&str, &str); 24] = [
    ("html", "text/html; charset=utf-8"), ("js", "text/javascript; charset=utf-8"), ("css", "text/css; charset=utf-8"), ("json", "application/json"),
    ("txt", "text/plain; charset=utf-8"), ("md", "text/plain; charset=utf-8"), ("glsl", "text/plain; charset=utf-8"), ("svg", "image/svg+xml"),
    ("png", "image/png"), ("jpg", "image/jpeg"), ("jpeg", "image/jpeg"), ("webp", "image/webp"), ("hdr", "application/octet-stream"),
    ("mp3", "audio/mpeg"), ("ogg", "audio/ogg"), ("wav", "audio/wav"), ("m4a", "audio/mp4"), ("woff2", "font/woff2"), ("ttf", "font/ttf"),
    ("glb", "model/gltf-binary"), ("gltf", "model/gltf+json"), ("bin", "application/octet-stream"), ("wasm", "application/wasm"), ("ktx2", "image/ktx2"),
];
const TEXTS: [&str; 9] = ["html", "js", "css", "json", "txt", "md", "glsl", "svg", "gltf"];

pub fn kind(path: &str) -> Option<&'static str> {
    let ending = path.rsplit_once('.')?.1;
    KINDS.iter().find(|(e, _)| *e == ending).map(|(_, kind)| *kind)
}

/// One file of a version. `hash` is its SHA-256.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Held {
    pub path: String,
    pub hash: String,
    pub size: u64,
}

/// Names that work the same on every system and on the site. Only small letters, because a Mac and
/// Windows find `Ship.png` when a game asks for `ship.png`, and Slop does not.
pub fn valid(path: &str) -> bool {
    let device = |part: &str| {
        let name = part.split('.').next().unwrap_or("");
        ["con", "prn", "aux", "nul"].contains(&name) || (name.len() == 4 && (name.starts_with("com") || name.starts_with("lpt")) && name.ends_with(|c: char| c.is_ascii_digit()))
    };
    let part = |part: &str| {
        !part.is_empty() && !part.starts_with('.') && !part.ends_with('.') && !device(part) && part.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b"_-.".contains(&b))
    };
    path.len() <= 120 && path.split('/').count() <= 5 && path.split('/').all(part) && kind(path).is_some()
}

/// Whether players get the file. Notes and unused new pictures stay on the computer.
fn shipped(path: &str) -> bool {
    !path.ends_with(".md") && !path.starts_with("new/") && path != "slop.js"
}

pub struct Project {
    root: PathBuf,
    kept: PathBuf,
}

type Said = Result<String, String>;

fn words<'a>(args: &'a Value, name: &str) -> Result<&'a str, String> {
    args[name].as_str().ok_or_else(|| format!("{name} is missing."))
}

impl Project {
    /// `folder` is the game's own.
    pub fn new(folder: &Path) -> Self {
        Self { root: folder.join("project"), kept: folder.join("files") }
    }

    pub fn root(&self) -> &Path {
        &self.root
    }

    /// Puts in what every game starts with.
    pub fn start(&self) -> Result<(), Fault> {
        for (name, body) in [("index.html", include_str!("../kit/index.html")), ("lib/three.js", include_str!("../kit/three.js"))] {
            if !self.root.join(name).exists() {
                write_whole(&self.root.join(name), body.as_bytes())?;
            }
        }
        Ok(())
    }

    /// Every file, in order. Links are left out, as they could lead anywhere.
    fn list(&self) -> Vec<(String, u64)> {
        let (mut found, mut folders) = (vec![], vec![(self.root.clone(), String::new())]);
        while let Some((dir, before)) = folders.pop() {
            for entry in fs::read_dir(dir).into_iter().flatten().flatten() {
                let (Some(name), Ok(about)) = (entry.file_name().to_str().map(|n| format!("{before}{n}")), entry.metadata()) else { continue };
                if about.is_dir() && name.split('/').count() < 5 {
                    folders.push((entry.path(), name + "/"));
                } else if about.is_file() {
                    found.push((name, about.len()));
                }
            }
        }
        found.sort();
        found
    }

    /// Where a file is, if the AI may use that name.
    fn at(&self, path: &str) -> Result<PathBuf, String> {
        if !valid(path) {
            return Err(format!("{} can’t be used. Use small letters, digits, - and _, up to five folders deep, and one of these endings: {}.", first(path, 120), KINDS.map(|(e, _)| e).join(" ")));
        }
        let mut at = self.root.clone();
        for part in path.split('/') {
            at.push(part);
            if at.symlink_metadata().is_ok_and(|m| m.is_symlink()) {
                return Err(format!("{path} is a link."));
            }
        }
        Ok(at)
    }

    fn text(&self, path: &str) -> Result<String, String> {
        let bytes = fs::read(self.at(path)?).map_err(|_| format!("There is no {path}."))?;
        String::from_utf8(bytes).map_err(|_| format!("{path} is not text."))
    }

    fn put(&self, path: &str, text: &str) -> Said {
        let at = self.at(path)?;
        if !TEXTS.contains(&path.rsplit('.').next().unwrap_or("")) {
            return Err(format!("{path} can’t be written as text."));
        }
        if path == "slop.js" {
            return Err("slop.js belongs to Slop and can’t be changed.".into());
        }
        if text.len() > MOST_TEXT {
            return Err(format!("That is {} characters. Split it into files of at most {MOST_TEXT}.", text.len()));
        }
        write_whole(&at, text.as_bytes()).map_err(|e| e.to_string())?;
        Ok(format!("Saved {path}, {} lines.", text.lines().count()))
    }

    /// Does what the AI asks for. A mistake is an answer too.
    pub fn call(&self, tool: &str, args: &Value) -> Said {
        match tool {
            "list_files" => {
                let files = self.list();
                let total: u64 = files.iter().filter(|(p, _)| shipped(p)).map(|(_, s)| s).sum();
                let lines: Vec<String> = files.iter().take(1000).map(|(p, s)| format!("{p} {s}{}", if valid(p) { "" } else { " (this name can’t be used, rename it with move_file)" })).collect();
                Ok(format!("{}\nPlayers download {:.1} of at most {} MB.", lines.join("\n"), total as f64 / 1048576.0, MOST_BYTES >> 20))
            }
            "read_file" => {
                let (path, from) = (words(args, "path")?, args["from_line"].as_u64().unwrap_or(1).max(1) as usize);
                if path == "lib/three.js" {
                    return Err("That is three.js itself, minified. Import what you need from it instead.".into());
                }
                let (text, most) = (self.text(path)?, args["lines"].as_u64().unwrap_or(2000) as usize);
                let all = text.lines().count();
                let mut out = String::new();
                let mut last = from.saturating_sub(1);
                for line in text.lines().skip(from - 1).take(most) {
                    if out.len() + line.len() > MOST_READ && !out.is_empty() { break }
                    out += first(line, MOST_READ);
                    out.push('\n');
                    last += 1;
                }
                Ok(if last < all { format!("{out}[Lines {from} to {last} of {all}]") } else { out })
            }
            "search_files" => {
                let sought = words(args, "text")?;
                if sought.is_empty() { return Err("text is empty.".into()) }
                let mut hits = vec![];
                for (path, _) in self.list().iter().filter(|(p, _)| p != "lib/three.js" && valid(p)) {
                    let Ok(text) = self.text(path) else { continue };
                    hits.extend(text.lines().enumerate().filter(|(_, l)| l.contains(sought)).map(|(n, l)| format!("{path}:{}: {}", n + 1, first(l.trim(), 200))));
                }
                let count = hits.len();
                hits.truncate(100);
                Ok(if count == 0 { "Nothing found.".into() } else { format!("{}\n{count} found.", hits.join("\n")) })
            }
            "write_file" => self.put(words(args, "path")?, words(args, "text")?),
            "edit_file" => {
                let (path, find, replace) = (words(args, "path")?, words(args, "find")?, words(args, "replace")?);
                let text = self.text(path)?;
                // A file from Windows has other line ends than the AI writes.
                let text = if find.contains('\n') && !find.contains('\r') { text.replace("\r\n", "\n") } else { text };
                match if find.is_empty() { 0 } else { text.matches(find).count() } {
                    1 => self.put(path, &text.replacen(find, replace, 1)),
                    0 => Err(format!("find does not occur in {path}. Read the file again and copy it exactly.")),
                    n => Err(format!("find occurs {n} times in {path}. Make it longer.")),
                }
            }
            "move_file" => {
                let (from, to) = (words(args, "from")?, words(args, "to")?);
                // A file the person added may have a name that can't stay.
                let at = self.list().into_iter().find(|(p, _)| p == from).map(|(p, _)| self.root.join(p)).ok_or_else(|| format!("There is no {from}."))?;
                let there = self.at(to)?;
                if there.exists() { return Err(format!("{to} already exists.")) }
                there.parent().map_or(Ok(()), fs::create_dir_all).and_then(|()| fs::rename(at, there)).map_err(|e| e.to_string())?;
                Ok(format!("Moved to {to}."))
            }
            "delete_file" => {
                let path = words(args, "path")?;
                fs::remove_file(self.at(path)?).map_err(|_| format!("There is no {path}."))?;
                Ok(format!("Deleted {path}."))
            }
            "place_picture" => {
                let (from, to) = (words(args, "from")?, words(args, "to")?);
                let size = |name: &str| args[name].as_u64().map(|n| n.clamp(1, 4096) as u32);
                let bytes = fs::read(self.at(from)?).map_err(|_| format!("There is no {from}."))?;
                let format = match to.rsplit('.').next() { Some("png") => image::ImageFormat::Png, Some("jpg") => image::ImageFormat::Jpeg, _ => return Err("to must end in .png or .jpg.".into()) };
                let mut picture = image::load_from_memory(&bytes).map_err(|e| format!("{from} can’t be read: {e}"))?;
                let (w, h) = (picture.width(), picture.height());
                let (width, height) = match (size("width"), size("height")) {
                    (None, None) => (w, h),
                    (Some(width), None) => (width, (h * width / w).max(1)),
                    (None, Some(height)) => ((w * height / h).max(1), height),
                    (Some(width), Some(height)) => (width, height),
                };
                if (width, height) != (w, h) {
                    picture = picture.resize_exact(width, height, image::imageops::FilterType::Lanczos3);
                }
                let mut out = std::io::Cursor::new(vec![]);
                let done = if format == image::ImageFormat::Jpeg { picture.to_rgb8().write_with_encoder(image::codecs::jpeg::JpegEncoder::new_with_quality(&mut out, 86)) } else { picture.write_to(&mut out, format) };
                done.map_err(|e| e.to_string())?;
                write_whole(&self.at(to)?, out.get_ref()).map_err(|e| e.to_string())?;
                Ok(format!("Saved {to}, {width} by {height}, {} KB.", out.get_ref().len() >> 10))
            }
            "look_at" => {
                let (path, at) = (words(args, "path")?, self.at(words(args, "path")?)?);
                let known = std::fs::metadata(&at).is_ok_and(|m| m.len() < 8 << 20) && kind(path).is_some_and(|k| ["image/png", "image/jpeg", "image/webp"].contains(&k));
                if known { Ok(path.into()) } else { Err(format!("{path} is not a picture that can be shown. Pictures over 8 MB have to be made smaller first.")) }
            }
            _ => Err("There is no such tool.".into()),
        }
    }

    /// Keeps a picture the AI made, and gives its name.
    pub fn add_picture(&self, bytes: &[u8]) -> Result<String, Fault> {
        let ending = match bytes { [0x89, b'P', b'N', b'G', ..] => "png", [0xff, 0xd8, 0xff, ..] => "jpg", _ => "webp" };
        let taken: Vec<String> = self.list().into_iter().map(|(p, _)| p.rsplit_once('.').map_or(p.clone(), |(name, _)| name.into())).collect();
        let name = (1..).map(|n| format!("new/picture-{n}")).find(|n| !taken.contains(n)).expect("a free name");
        write_whole(&self.root.join(format!("{name}.{ending}")), bytes)?;
        Ok(format!("{name}.{ending}"))
    }

    fn blob(&self, hash: &str) -> PathBuf {
        self.kept.join(hash)
    }

    fn keep(&self, path: String, bytes: &[u8]) -> Result<Held, Fault> {
        let hash = hex(&Sha256::digest(bytes));
        if !self.blob(&hash).exists() {
            write_whole(&self.blob(&hash), bytes)?;
        }
        Ok(Held { path, hash, size: bytes.len() as u64 })
    }

    /// What is wrong with the files as a whole, if anything.
    pub fn problem(&self) -> Option<String> {
        let files: Vec<(String, u64)> = self.list().into_iter().filter(|(p, _)| shipped(p)).collect();
        let total: u64 = files.iter().map(|(_, s)| s).sum();
        if let Some((path, _)) = files.iter().find(|(p, _)| !valid(p)) {
            return Some(format!("The name {} can’t be used on Slop. Rename or delete it.", first(path, 120)));
        }
        if let Some((path, size)) = files.iter().find(|(_, s)| *s > MOST_ONE) {
            return Some(format!("{path} is {} MB. One file can be at most {} MB.", size >> 20, MOST_ONE >> 20));
        }
        if files.len() > MOST_FILES - 2 || total > MOST_BYTES - (1 << 20) {
            return Some(format!("The game is {} MB in {} files. Slop takes at most {} MB in {MOST_FILES} files. Make pictures smaller or delete what isn’t used.", total >> 20, files.len(), MOST_BYTES >> 20));
        }
        None
    }

    /// Keeps the files as they are now, with the pictures the test took.
    pub fn snapshot(&self, pictures: &[(&str, Vec<u8>)]) -> Result<Vec<Held>, Fault> {
        let mut held = vec![];
        // Notes are kept too, so that going back brings back the right ones. They are never published.
        for (path, _) in self.list().into_iter().filter(|(p, _)| valid(p) && p != "slop.js" && !p.starts_with("new/")) {
            let bytes = fs::read(self.root.join(&path))?;
            held.push(self.keep(path, &bytes)?);
        }
        for (name, bytes) in pictures {
            held.push(self.keep(name.to_string(), bytes)?);
        }
        Ok(held)
    }

    /// Puts the files of a version back. New pictures stay.
    pub fn restore(&self, held: &[Held]) -> Result<(), Fault> {
        let wanted: HashSet<&str> = held.iter().map(|h| h.path.as_str()).collect();
        for (path, _) in self.list().iter().filter(|(p, _)| !wanted.contains(p.as_str()) && !p.starts_with("new/")) {
            fs::remove_file(self.root.join(path))?;
        }
        for file in held.iter().filter(|h| valid(&h.path) && ![COVER, CLIP].contains(&h.path.as_str())) {
            let bytes = fs::read(self.blob(&file.hash))?;
            if fs::read(self.root.join(&file.path)).ok().as_ref() != Some(&bytes) {
                write_whole(&self.root.join(&file.path), &bytes)?;
            }
        }
        Ok(())
    }

    /// A kept file, by what is in it.
    pub fn read(&self, hash: &str) -> Option<Vec<u8>> {
        (hash.len() == 64 && hash.bytes().all(|b| b.is_ascii_hexdigit())).then(|| fs::read(self.blob(hash)).ok())?
    }

    /// Throws away kept files that no version needs.
    pub fn tidy(&self, needed: &HashSet<String>) {
        for entry in fs::read_dir(&self.kept).into_iter().flatten().flatten() {
            if entry.file_name().to_str().is_some_and(|n| n.len() == 64 && !needed.contains(n)) {
                let _ = fs::remove_file(entry.path());
            }
        }
    }
}

/// What players download, out of a version's files.
pub fn published(held: &[Held]) -> Vec<Held> {
    held.iter().filter(|h| shipped(&h.path)).cloned().collect()
}

/// What the AI is told about the tools.
pub fn tools() -> Value {
    let tool = |name: &str, about: &str, needed: &[&str], properties: Value| {
        json!({ "name": name, "description": about, "inputSchema": { "type": "object", "properties": properties, "required": needed, "additionalProperties": false } })
    };
    let text = |about: &str| json!({ "type": "string", "description": about });
    let number = |about: &str| json!({ "type": "integer", "description": about });
    json!([
        tool("list_files", "Lists every file of the game with its size in bytes.", &[], json!({})),
        tool("read_file", "Reads a text file.", &["path"], json!({ "path": text("As list_files gives it"), "from_line": number("Where to start, from 1"), "lines": number("How many lines") })),
        tool("search_files", "Finds the lines that hold a piece of text, in all files.", &["text"], json!({ "text": text("Exact text") })),
        tool("write_file", "Creates or replaces a text file.", &["path", "text"], json!({ "path": text("Such as src/player.js"), "text": text("The whole file") })),
        tool("edit_file", "Replaces one piece of a text file.", &["path", "find", "replace"], json!({ "path": text("The file"), "find": text("Copied exactly, and long enough to occur once"), "replace": text("What to put there") })),
        tool("move_file", "Renames or moves a file.", &["from", "to"], json!({ "from": text("The file"), "to": text("Its new path") })),
        tool("delete_file", "Deletes a file.", &["path"], json!({ "path": text("The file") })),
        tool("look_at", "Shows you a picture from the folder.", &["path"], json!({ "path": text("Such as new/picture-1.png") })),
        tool("place_picture", "Copies a picture to where the game uses it, in another size or format. A .jpg is far smaller than a .png but can’t be see-through.", &["from", "to"],
            json!({ "from": text("Such as new/picture-1.png"), "to": text("Such as art/ship.png"), "width": number("In pixels. Leave out height to keep the shape"), "height": number("In pixels") })),
        tool("play", "Plays the game in a real browser window and says how that went: errors, speed, the words on the screen, and pictures of it.", &[], json!({
            "steps": { "type": "array", "maxItems": 60, "description": "What to do once the game is ready, in order. Leave it out for a short standard run. A run lasts at most 60 seconds",
                "items": { "type": "object", "required": ["do"], "additionalProperties": false, "properties": {
                    "do": { "type": "string", "enum": ["key", "click", "move", "wait", "picture", "run"] },
                    "key": text("For key: the code, such as KeyW, Space or Enter"), "ms": number("For key, click and wait: how long"),
                    "x": { "type": "number", "description": "For click: 0 to 1 across the screen. For move: pixels" }, "y": { "type": "number", "description": "The same, down" },
                    "code": text("For run: a JavaScript expression to evaluate in the page. Its value is reported. Use it to look at the game’s state or to jump to a level") } } } })),
    ])
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_ai_can_only_work_inside_the_folder() {
        let dir = crate::util::test_folder();
        let project = Project::new(&dir);
        project.start().unwrap();
        for bad in ["../x.js", "/etc/x.js", "a/../../x.js", "C:/x.js", "src\\x.js", ".x.js", "Src/x.js", "x.exe", "con.js", "a/com1.txt", "", "a//b.js"] {
            assert!(project.call("write_file", &json!({ "path": bad, "text": "x" })).is_err(), "{bad}");
        }
        assert!(project.call("write_file", &json!({ "path": "slop.js", "text": "x" })).is_err());
        project.call("write_file", &json!({ "path": "src/main.js", "text": "let a = 1\nlet b = 1\n" })).unwrap();
        assert!(project.call("edit_file", &json!({ "path": "src/main.js", "find": "= 1", "replace": "= 2" })).unwrap_err().contains("2 times"));
        project.call("edit_file", &json!({ "path": "src/main.js", "find": "let b = 1", "replace": "let b = 2" })).unwrap();
        assert!(project.call("search_files", &json!({ "text": "b = 2" })).unwrap().starts_with("src/main.js:2: "));
        #[cfg(unix)]
        {
            std::os::unix::fs::symlink("/etc", project.root().join("out")).unwrap();
            assert!(project.call("read_file", &json!({ "path": "out/x.txt" })).unwrap_err().contains("link"));
        }
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn a_version_brings_back_its_files() {
        let dir = crate::util::test_folder();
        let project = Project::new(&dir);
        project.start().unwrap();
        let write = |path: &str, text: &str| project.call("write_file", &json!({ "path": path, "text": text })).unwrap();
        write("src/main.js", "one");
        write("notes.md", "mine");
        let version = project.snapshot(&[(COVER, vec![1, 2, 3])]).unwrap();
        write("src/main.js", "two");
        write("src/extra.js", "more");
        project.restore(&version).unwrap();
        assert_eq!(project.call("read_file", &json!({ "path": "src/main.js" })).unwrap(), "one\n");
        assert!(!project.root().join("src/extra.js").exists() && !project.root().join(COVER).exists());
        let out: Vec<String> = published(&version).into_iter().map(|h| h.path).collect();
        assert_eq!(out, ["index.html", "lib/three.js", "src/main.js", COVER]);
        project.tidy(&version.iter().map(|h| h.hash.clone()).collect());
        assert_eq!(project.read(&version[0].hash).unwrap(), include_bytes!("../kit/index.html"));
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn pictures_can_be_made_smaller() {
        let dir = crate::util::test_folder();
        let project = Project::new(&dir);
        let mut png = std::io::Cursor::new(vec![]);
        image::RgbaImage::from_pixel(64, 32, image::Rgba([9, 99, 199, 255])).write_to(&mut png, image::ImageFormat::Png).unwrap();
        assert_eq!(project.add_picture(png.get_ref()).unwrap(), "new/picture-1.png");
        assert_eq!(project.add_picture(png.get_ref()).unwrap(), "new/picture-2.png");
        let said = project.call("place_picture", &json!({ "from": "new/picture-2.png", "to": "art/sky.jpg", "width": 16 })).unwrap();
        assert!(said.starts_with("Saved art/sky.jpg, 16 by 8"), "{said}");
        fs::remove_dir_all(dir).unwrap();
    }
}
