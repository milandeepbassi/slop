//! Files the person adds to an idea or a request. They are kept with the game. The AI sees pictures and
//! reads text, and a full game can use any of them.
use crate::{
    project::{self, Project},
    util::{Fault, first, write_whole},
};
use base64::{Engine, prelude::BASE64_STANDARD};
use serde_json::Value;
use std::{
    fs, io::Cursor,
    path::{Path, PathBuf},
};

pub const MOST_FILES: usize = 10;
const MOST_BYTES: usize = 20 << 20;
/// How much of a text the AI is given.
const MOST_WORDS: usize = 30_000;
/// The longest side of a picture for the AI. Larger ones only cost more.
const SIDE: u32 = 1400;

const PICTURES: [&str; 4] = ["png", "jpg", "jpeg", "webp"];
const WORDS: [&str; 11] = ["txt", "md", "json", "csv", "js", "css", "html", "glsl", "svg", "gltf", "ts"];

fn ending(name: &str) -> String {
    name.rsplit_once('.').map(|(_, e)| e.to_lowercase()).unwrap_or_default()
}

/// A name that works everywhere, also in a game's own folder.
fn clean(name: &str) -> String {
    let (stem, ending) = (name.rsplit_once('.').map_or(name, |(s, _)| s), ending(name));
    let stem: String = stem.to_lowercase().chars().map(|c| if c.is_ascii_alphanumeric() || c == '_' { c } else { '-' }).collect();
    let stem = stem.split('-').filter(|p| !p.is_empty()).collect::<Vec<_>>().join("-");
    let made = format!("{}.{ending}", first(if stem.is_empty() { "file" } else { &stem }, 60));
    if project::valid(&made) || project::kind(&made).is_none() { made } else { format!("file-{made}") }
}

/// Reads what the page sends: names, and what is in each as base64.
pub fn read(sent: &Value) -> Result<Vec<(String, Vec<u8>)>, Fault> {
    let wrong = |why: String| Fault::new("FAILED", why);
    let sent = sent.as_array().map(Vec::as_slice).unwrap_or_default();
    if sent.len() > MOST_FILES {
        return Err(wrong(format!("Add at most {MOST_FILES} files at once.")));
    }
    let mut files: Vec<(String, Vec<u8>)> = vec![];
    for file in sent.iter().filter(|f| f["kept"] != true) {
        let shown = file["name"].as_str().unwrap_or("file");
        let bytes = BASE64_STANDARD.decode(file["data"].as_str().unwrap_or("")).map_err(|_| wrong(format!("{shown} can’t be read.")))?;
        let kind = ending(shown);
        if !PICTURES.contains(&kind.as_str()) && !WORDS.contains(&kind.as_str()) && project::kind(&clean(shown)).is_none() {
            return Err(wrong(format!("{shown} can’t be used. Add pictures (PNG, JPG, WebP), sounds, 3D models (GLB), fonts or text.")));
        }
        if bytes.len() > MOST_BYTES {
            return Err(wrong(format!("{shown} is larger than {} MB.", MOST_BYTES >> 20)));
        }
        if PICTURES.contains(&kind.as_str()) && picture(&bytes).is_none() {
            return Err(wrong(format!("{shown} isn’t a picture that can be opened.")));
        }
        files.push((clean(shown), bytes));
    }
    Ok(files)
}

/// The names in what the page sends of files that are with the game already, from a request that was taken back.
pub fn kept(folder: &Path, sent: &Value) -> Vec<String> {
    let names = sent.as_array().into_iter().flatten().filter(|f| f["kept"] == true).filter_map(|f| f["name"].as_str());
    names.filter(|n| clean(n) == **n && folder.join("given").join(n).is_file()).map(Into::into).collect()
}

/// The picture as the AI gets it.
fn picture(bytes: &[u8]) -> Option<Vec<u8>> {
    let mut reader = image::ImageReader::new(Cursor::new(bytes)).with_guessed_format().ok()?;
    let mut limits = image::Limits::default();
    (limits.max_image_width, limits.max_image_height) = (Some(12_000), Some(12_000));
    reader.limits(limits);
    let picture = reader.decode().ok()?;
    let picture = if picture.width().max(picture.height()) > SIDE { picture.resize(SIDE, SIDE, image::imageops::FilterType::Triangle) } else { picture };
    // See-through parts would turn black.
    let mut flat = image::RgbaImage::from_pixel(picture.width(), picture.height(), image::Rgba([255, 255, 255, 255]));
    image::imageops::overlay(&mut flat, &picture.to_rgba8(), 0, 0);
    let mut out = Cursor::new(vec![]);
    image::DynamicImage::ImageRgba8(flat).to_rgb8().write_with_encoder(image::codecs::jpeg::JpegEncoder::new_with_quality(&mut out, 85)).ok()?;
    Some(out.into_inner())
}

/// Keeps them with the game in `folder`, and gives the names they got.
pub fn keep(folder: &Path, files: Vec<(String, Vec<u8>)>) -> Result<Vec<String>, Fault> {
    let place = folder.join("given");
    let mut names = vec![];
    for (name, bytes) in files {
        let (stem, ending) = name.rsplit_once('.').unwrap_or((&name, "txt"));
        let name = (1..).map(|n| if n == 1 { name.clone() } else { format!("{stem}-{n}.{ending}") }).find(|n| !place.join(n).exists()).expect("a free name");
        write_whole(&place.join(&name), &bytes)?;
        if let Some(seen) = picture(&bytes).filter(|_| PICTURES.contains(&ending)) {
            write_whole(&place.join("seen").join(format!("{name}.jpg")), &seen)?;
        }
        names.push(name);
    }
    Ok(names)
}

/// What to add to a message about these files, and the pictures to send with it.
pub fn show(folder: &Path, names: &[String]) -> (String, Vec<PathBuf>) {
    let (place, mut words, mut pictures) = (folder.join("given"), String::from("\n\nThe player added these files:"), vec![]);
    for name in names {
        let seen = place.join("seen").join(format!("{name}.jpg"));
        if seen.exists() {
            words += &format!("\n- {name}, a picture that is attached");
            pictures.push(seen);
        } else if let Some(text) = fs::read(place.join(name)).ok().filter(|_| WORDS.contains(&ending(name).as_str())).and_then(|b| String::from_utf8(b).ok()) {
            words += &format!("\n- {name}, which says:\n{}", Value::from(first(&text, MOST_WORDS)));
        } else {
            words += &format!("\n- {name}");
        }
    }
    (words, pictures)
}

/// Puts everything the person ever added into the folder of a full game, once.
pub fn bring(folder: &Path, project: &Project) -> Result<(), Fault> {
    for entry in fs::read_dir(folder.join("given")).into_iter().flatten().flatten() {
        let name = entry.file_name().to_string_lossy().into_owned();
        // An empty mark says it was there, as the AI may have moved it since.
        let mark = folder.join("given").join("seen").join(format!("{name}.used"));
        if entry.path().is_file() && project::valid(&name) && !mark.exists() {
            write_whole(&project.root().join("new").join(&name), &fs::read(entry.path())?)?;
            write_whole(&mark, b"")?;
        }
    }
    Ok(())
}

/// A picture the person added, small enough to show in the chat.
pub fn seen(folder: &Path, name: &str) -> Option<Vec<u8>> {
    let plain = name.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b"_-.".contains(&b)) && !name.starts_with('.');
    plain.then(|| fs::read(folder.join("given").join("seen").join(format!("{name}.jpg"))).ok())?
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn files_are_kept_shown_and_brought_into_a_full_game() {
        let dir = crate::util::test_folder();
        let mut png = Cursor::new(vec![]);
        image::RgbaImage::from_pixel(3000, 20, image::Rgba([9, 99, 199, 0])).write_to(&mut png, image::ImageFormat::Png).unwrap();
        let file = |name: &str, bytes: &[u8]| json!({ "name": name, "data": BASE64_STANDARD.encode(bytes) });
        for (name, bytes) in [("notes.pdf", &b"x"[..]), ("fake.png", b"x")] {
            assert!(read(&json!([file(name, bytes)])).is_err(), "{name}");
        }
        let sent = read(&json!([file("My Ship (1).PNG", png.get_ref()), file("con.txt", b"hello"), file("../../Song.mp3", b"x"), file("My ship 1.png", png.get_ref())])).unwrap();
        let names = keep(&dir, sent).unwrap();
        assert_eq!(names, ["my-ship-1.png", "file-con.txt", "song.mp3", "my-ship-1-2.png"]);
        let (words, pictures) = show(&dir, &names[..3]);
        assert!(words.contains("file-con.txt, which says:\n\"hello\"") && words.ends_with("- song.mp3"), "{words}");
        let seen_as = image::open(&pictures[0]).unwrap();
        assert_eq!((pictures.len(), seen_as.width(), seen_as.to_rgb8().get_pixel(0, 0).0[0] > 250), (1, 1400, true));
        assert!(seen(&dir, "my-ship-1.png").is_some() && seen(&dir, "../../x").is_none());
        let project = Project::new(&dir);
        bring(&dir, &project).unwrap();
        assert!(project.root().join("new/song.mp3").exists());
        fs::remove_file(project.root().join("new/song.mp3")).unwrap();
        bring(&dir, &project).unwrap();
        assert!(!project.root().join("new/song.mp3").exists());
        fs::remove_dir_all(dir).unwrap();
    }
}
