//! Finds the Codex that is already on this computer, or downloads OpenAI's own build of it. The search is
//! Inkquire's (`desktop/src/tools.rs`), which follows T3 Code: the PATH as the registry has it now and the
//! usual install folders too, and a script npm made is passed over for the program it starts.
use crate::{site::agent, util::{Fault, Stop}};
use base64::{Engine, prelude::BASE64_STANDARD};
use regex_lite::Regex;
use serde_json::Value;
use sha2::{Digest, Sha512};
use std::{
    env,
    ffi::OsString,
    fs, io::{self, Read},
    path::{Path, PathBuf},
    process::Command,
    time::Duration,
};

#[derive(Clone, Debug, PartialEq)]
pub struct Tool {
    pub program: PathBuf,
    /// What comes before the tool's own arguments: the script, when the program is what runs it.
    pub before: Vec<OsString>,
}

impl Tool {
    /// A command for it, with no window, and a PATH that has what a script may need.
    pub fn command(&self) -> Command {
        let mut command = Command::new(&self.program);
        command.args(&self.before);
        let dirs = self.program.parent().map(Path::to_path_buf).into_iter().chain(folders()).filter(|d| env::join_paths([d]).is_ok());
        if let Ok(path) = env::join_paths(dirs) {
            command.env("PATH", path);
        }
        #[cfg(windows)]
        crate::system::quietly(&mut command);
        command
    }
}

/// Everywhere a tool may be, in order.
fn folders() -> Vec<PathBuf> {
    let home = env::home_dir().unwrap_or_default();
    let mut dirs: Vec<PathBuf> = env::var_os("PATH").map(|p| env::split_paths(&p).collect()).unwrap_or_default();
    #[cfg(windows)]
    {
        // An app keeps the PATH it was started with. A tool installed since is on the registry's.
        dirs.extend(crate::system::registry_path());
        let at = |key: &str, rest: &str| env::var_os(key).map(|dir| PathBuf::from(dir).join(rest));
        dirs.extend([at("APPDATA", "npm"), at("LOCALAPPDATA", r"Programs\nodejs"), at("LOCALAPPDATA", r"Volta\bin"), at("LOCALAPPDATA", "pnpm"),
                     at("LOCALAPPDATA", r"Programs\OpenAI\Codex\bin"), at("LOCALAPPDATA", r"Microsoft\WinGet\Links"), at("ProgramFiles", "nodejs")].into_iter().flatten());
        dirs.extend([r".local\bin", r".bun\bin", r"scoop\shims"].map(|d| home.join(d)));
    }
    #[cfg(not(windows))]
    {
        // An app opened from the Finder gets a PATH with none of these.
        dirs.extend([".local/bin", ".npm-global/bin", ".bun/bin", ".volta/bin", ".local/share/pnpm", "Library/pnpm"].map(|d| home.join(d)));
        dirs.extend(["/opt/homebrew/bin", "/usr/local/bin"].map(PathBuf::from));
        let versions = |dir: &str| versions(&home.join(dir)).into_iter().map(|v| v.join("bin"));
        dirs.extend(versions(".nvm/versions/node"));
        // OpenAI's own app carries one.
        dirs.push("/Applications/Codex.app/Contents/Resources".into());
    }
    // Only full paths: a relative one would look in whatever folder the app happens to be in.
    let mut seen = std::collections::HashSet::new();
    dirs.retain(|d| d.is_absolute() && seen.insert(d.clone()));
    dirs
}

/// The folders in one that are named after a version, newest first.
fn versions(dir: &Path) -> Vec<PathBuf> {
    let number = |path: &PathBuf| -> Vec<u64> {
        let name = path.file_name().unwrap_or_default().to_string_lossy().into_owned();
        name.trim_start_matches('v').split(|c: char| !c.is_ascii_digit()).map_while(|n| n.parse().ok()).collect()
    };
    let mut found: Vec<PathBuf> = fs::read_dir(dir).into_iter().flatten().flatten().map(|e| e.path()).filter(|p| !number(p).is_empty()).collect();
    found.sort_by_key(|p| std::cmp::Reverse(number(p)));
    found
}

#[cfg(unix)]
fn runnable(path: &Path) -> bool {
    use std::os::unix::fs::PermissionsExt;
    path.metadata().is_ok_and(|m| m.is_file() && m.permissions().mode() & 0o111 != 0)
}

#[cfg(not(unix))]
fn runnable(path: &Path) -> bool {
    path.is_file()
}

/// The file by this name in a folder. A plain `codex` on Windows is npm's script for other systems.
fn in_folder(dir: &Path, name: &str) -> Option<PathBuf> {
    let file = dir.join(name);
    if cfg!(windows) {
        return ["exe", "cmd"].iter().map(|e| file.with_extension(e)).find(|f| runnable(f));
    }
    Some(file).filter(|f| runnable(f))
}

fn search(name: &str, dirs: &[PathBuf]) -> Option<Tool> {
    dirs.iter().filter_map(|dir| in_folder(dir, name)).find_map(|file| start_with(&file, dirs))
}

/// How to start a file. Windows only starts programs itself.
fn start_with(file: &Path, dirs: &[PathBuf]) -> Option<Tool> {
    let ending = file.extension().and_then(|e| e.to_str()).unwrap_or("").to_lowercase();
    match ending.as_str() {
        "cmd" => start_with(&shim_target(file, &fs::read_to_string(file).ok()?)?, dirs),
        "js" | "mjs" | "cjs" => search("node", dirs).map(|node| Tool { program: node.program, before: vec![file.into()] }),
        _ => Some(Tool { program: file.into(), before: vec![] }),
    }
}

/// What a script made by npm or pnpm starts. cmd.exe would mangle arguments, so the script itself is never run.
fn shim_target(shim: &Path, text: &str) -> Option<PathBuf> {
    let target = Regex::new(r#"(?i)"%(?:~dp0|dp0%)\\?([^"%]+\.(?:exe|js|mjs|cjs))""#).expect("a valid pattern");
    let found = target.captures_iter(text).map(|c| c[1].to_string()).filter(|t| !t.to_lowercase().ends_with("node.exe")).last()?;
    let mut path = shim.parent()?.to_path_buf();
    for part in found.split('\\').filter(|p| !p.is_empty()) {
        if part == ".." { path.pop(); } else { path.push(part) }
    }
    path.is_file().then_some(path)
}

const PROGRAM: &str = if cfg!(windows) { "codex.exe" } else { "codex" };

/// Finds Codex. `own` is where this app keeps its own copy.
pub fn find(own: &Path) -> Option<Tool> {
    let dirs = folders();
    // Lets a test, or a person with an unusual setup, choose which one to run.
    if let Some(chosen) = env::var_os("SLOP_MAKER_CODEX") {
        return start_with(Path::new(&chosen), &dirs);
    }
    let own = || versions(own).into_iter().map(|v| v.join("bin").join(PROGRAM)).find(|p| runnable(p)).map(|program| Tool { program, before: vec![] });
    search("codex", &dirs).or_else(own)
}

/// The Claude Code the person installed. This app never installs or changes it.
pub fn find_claude() -> Option<Tool> {
    let dirs = folders();
    match env::var_os("SLOP_MAKER_CLAUDE") {
        Some(chosen) => start_with(Path::new(&chosen), &dirs),
        None => search("claude", &dirs),
    }
}

/// Passes on what it reads, counting and fingerprinting it.
struct Watched<'a, R> {
    from: R,
    hash: Sha512,
    done: u64,
    stop: &'a Stop,
    tell: &'a dyn Fn(u64),
}

impl<R: Read> Read for Watched<'_, R> {
    fn read(&mut self, into: &mut [u8]) -> io::Result<usize> {
        self.stop.check().map_err(|_| io::Error::other("stopped"))?;
        let count = self.from.read(into)?;
        self.hash.update(&into[..count]);
        self.done += count as u64;
        (self.tell)(self.done);
        Ok(count)
    }
}

/// Saves the programs in a package, by name only: never at a path the archive chose.
fn unpack(package: &mut impl Read, to: &Path) -> io::Result<()> {
    fs::create_dir_all(to)?;
    let program = Regex::new(r"^package/vendor/[^/]+/bin/(codex[\w-]*(?:\.exe)?)$").expect("a valid pattern");
    for entry in tar::Archive::new(flate2::read::GzDecoder::new(package)).entries()? {
        let mut entry = entry?;
        let path = entry.path()?.to_string_lossy().into_owned();
        let Some(name) = program.captures(&path).filter(|_| entry.header().entry_type().is_file()).map(|c| c[1].to_string()) else { continue };
        let file = to.join(name);
        io::copy(&mut entry, &mut fs::File::create(&file)?)?;
        #[cfg(unix)]
        fs::set_permissions(&file, std::os::unix::fs::PermissionsExt::from_mode(0o755))?;
    }
    Ok(())
}

/// OpenAI publishes Codex on npm. This takes the program for this computer from there, and checks it
/// against the fingerprint the registry gives.
pub fn download(own: &Path, progress: &dyn Fn(f64), stop: &Stop) -> Result<(), Fault> {
    const REGISTRY: &str = "https://registry.npmjs.org/";
    let failed = |why: &str| Fault::new("FAILED", why);
    let (quick, slow) = (agent(Duration::from_secs(30), 3), agent(Duration::from_secs(3600), 3));
    let read = |version: &str| -> Result<Value, Fault> {
        let get = || -> Result<Value, Box<dyn std::error::Error>> {
            let mut answer = quick.get(format!("{REGISTRY}@openai/codex/{version}")).call()?;
            if !answer.status().is_success() {
                return Err("refused".into());
            }
            Ok(serde_json::from_str(&answer.body_mut().read_to_string()?)?)
        };
        get().map_err(|_| failed("Couldn’t reach the download. Check your connection and try again."))
    };
    let system = if cfg!(windows) { "win32" } else if cfg!(target_os = "macos") { "darwin" } else { "linux" };
    let chip = if cfg!(target_arch = "aarch64") { "arm64" } else { "x64" };
    let main = read("latest")?;
    let wanted = main["optionalDependencies"][format!("@openai/codex-{system}-{chip}")].as_str().and_then(|v| v.strip_prefix("npm:@openai/codex@")).unwrap_or("");
    if wanted.is_empty() || !wanted.bytes().all(|b| b.is_ascii_alphanumeric() || b".-_".contains(&b)) || wanted.contains("..") {
        return Err(failed("Codex isn’t available for this computer."));
    }
    let dist = read(wanted)?["dist"].take();
    let expected = dist["integrity"].as_str().and_then(|i| i.strip_prefix("sha512-")).and_then(|i| BASE64_STANDARD.decode(i).ok());
    let (Some(expected), Some(url)) = (expected, dist["tarball"].as_str().filter(|u| u.starts_with(REGISTRY))) else {
        return Err(failed("The download could not be checked."));
    };
    let lost = "Couldn’t download Codex. Try again.";
    let answer = slow.get(url).call().map_err(|_| failed(lost))?;
    if !answer.status().is_success() {
        return Err(failed(lost));
    }
    let total = answer.headers().get("content-length").and_then(|l| l.to_str().ok()?.parse::<f64>().ok()).unwrap_or(0.0);
    let tell = |done: u64| if total > 0.0 { progress(done as f64 / total) };
    let temp = own.join("new");
    let _ = fs::remove_dir_all(&temp);
    let result = (|| {
        let mut from = Watched { from: answer.into_body().into_reader(), hash: Sha512::new(), done: 0, stop, tell: &tell };
        let unpacked = unpack(&mut from, &temp.join("bin")).and_then(|()| io::copy(&mut from, &mut io::sink()));
        stop.check()?;
        unpacked.map_err(|_| failed(lost))?;
        if from.hash.finalize()[..] != expected[..] || !temp.join("bin").join(PROGRAM).is_file() {
            return Err(failed("The download is damaged. Try again."));
        }
        let to = own.join(wanted);
        let _ = fs::remove_dir_all(&to);
        Ok(fs::rename(&temp, &to)?)
    })();
    let _ = fs::remove_dir_all(&temp);
    result
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::util::test_folder;

    #[test]
    fn a_script_made_by_npm_is_seen_through() {
        let dir = test_folder();
        let program = dir.join("node_modules").join("@openai").join("codex").join("bin");
        fs::create_dir_all(&program).unwrap();
        fs::write(program.join("codex.js"), "").unwrap();
        let npm = "@ECHO off\r\nIF EXIST \"%dp0%\\node.exe\" (\r\n  SET \"_prog=%dp0%\\node.exe\"\r\n)\r\nendLocal & \"%_prog%\"  \"%dp0%\\node_modules\\@openai\\codex\\bin\\codex.js\" %*\r\n";
        assert_eq!(shim_target(&dir.join("codex.cmd"), npm), Some(program.join("codex.js")));
        assert_eq!(shim_target(&dir.join("x.cmd"), "@echo hello"), None);
        #[cfg(windows)]
        {
            fs::write(dir.join("codex.cmd"), npm).unwrap();
            fs::write(dir.join("codex"), "#!/bin/sh").unwrap();
            fs::write(dir.join("node.exe"), "").unwrap();
            assert_eq!(search("codex", &[dir.clone()]), Some(Tool { program: dir.join("node.exe"), before: vec![program.join("codex.js").into()] }));
        }
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn only_the_programs_leave_a_package_and_the_newest_copy_is_used() {
        let dir = test_folder();
        let mut made = tar::Builder::new(flate2::write::GzEncoder::new(vec![], flate2::Compression::fast()));
        for name in ["package/README.md", "package/vendor/x/bin/codex", "package/vendor/x/bin/codex.exe", "package/vendor/x/bin/../../../evil"] {
            let mut head = tar::Header::new_ustar();
            head.as_mut_bytes()[..name.len()].copy_from_slice(name.as_bytes());
            head.set_size(3);
            head.set_mode(0o600);
            head.set_cksum();
            made.append(&head, &b"abc"[..]).unwrap();
        }
        let package = made.into_inner().unwrap().finish().unwrap();
        for version in ["0.9.0", "0.10.0-x"] {
            unpack(&mut &package[..], &dir.join(version).join("bin")).unwrap();
        }
        assert_eq!(fs::read_dir(dir.join("0.9.0/bin")).unwrap().count(), 2);
        assert_eq!(versions(&dir)[0], dir.join("0.10.0-x"));
        assert!(unpack(&mut &package[..package.len() / 2], &dir.join("cut")).is_err());
        fs::remove_dir_all(dir).unwrap();
    }
}
