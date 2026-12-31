//! Slop itself. The app holds a session of its own, which a player allows with a short code on the site. Only a
//! finished game is sent, when its maker presses Publish.
use crate::{
    games::{Published, Sent},
    project::Held,
    util::{Fault, first, hex, random},
};
use serde_json::{Map, Value, json};
use sha2::{Digest, Sha256};
use std::time::Duration;

const PART_BYTES: usize = 9000;

/// The system's own TLS and certificates.
pub fn agent(limit: Duration, redirects: u32) -> ureq::Agent {
    use ureq::tls::{RootCerts, TlsConfig, TlsProvider};
    let tls = TlsConfig::builder().provider(TlsProvider::NativeTls).root_certs(RootCerts::PlatformVerifier).build();
    ureq::Agent::config_builder().tls_config(tls).timeout_global(Some(limit)).max_redirects(redirects).http_status_as_error(false).user_agent("SlopMaker").build().into()
}

/// Hosts accept at most 16 KB in a request, so this counts the JSON that is sent.
fn split(code: &str) -> Vec<String> {
    let (mut parts, mut size) = (vec![String::new()], 0);
    for c in code.chars() {
        let length = json!(c).to_string().len() - 2;
        if size + length > PART_BYTES {
            parts.push(String::new());
            size = 0;
        }
        parts.last_mut().expect("one part").push(c);
        size += length;
    }
    parts
}

fn answer(got: Result<ureq::http::Response<ureq::Body>, ureq::Error>) -> Result<Value, Fault> {
    let lost = |_| Fault::new("OFFLINE", "Can’t reach Slop. Check your connection and try again.");
    let mut response = got.map_err(lost)?;
    let text = response.body_mut().read_to_string().map_err(lost)?;
    let result: Value = serde_json::from_str(&text).map_err(|_| ureq::Error::ConnectionFailed).map_err(lost)?;
    if response.status().is_success() {
        return Ok(result);
    }
    Err(Fault::new(result["code"].as_str().unwrap_or("FAILED"), result["error"].as_str().unwrap_or("Slop could not do that.")))
}

fn unexpected() -> Fault {
    Fault::new("FAILED", "Slop gave an unexpected answer. Update Slop Maker.")
}

pub struct Site {
    pub origin: String,
    agent: ureq::Agent,
}

impl Site {
    pub fn new(origin: &str) -> Self {
        Self { origin: origin.trim_end_matches('/').into(), agent: agent(Duration::from_secs(30), 0) }
    }

    fn call(&self, data: &Value, session: Option<&str>) -> Result<Value, Fault> {
        let mut request = self.agent.post(format!("{}/api/generation", self.origin)).header("content-type", "application/json");
        if let Some(session) = session {
            request = request.header("cookie", format!("slop_profile={session}"));
        }
        answer(request.send(data.to_string()))
    }

    /// Something that anyone can read.
    pub fn get(&self, path: &str) -> Result<Value, Fault> {
        answer(self.agent.get(format!("{}{path}", self.origin)).call())
    }

    /// Says how games from a phone are going, and hears what to do.
    pub fn phone(&self, report: &Value, session: &str) -> Result<Value, Fault> {
        self.call(&json!({ "computer": report }), Some(session))
    }

    /// Brings what is new in the conversations, and hears what the phone wants. Slop answers when there is
    /// something to do, or after 20 seconds.
    pub fn desk(&self, news: &Value, session: &str) -> Result<Value, Fault> {
        self.call(&json!({ "desk": news }), Some(session))
    }

    /// Asks for a code that a player can allow on Slop, and the secret that fetches what comes of it.
    pub fn link(&self) -> Result<(String, String), Fault> {
        let said = self.call(&json!({ "link": true }), None)?;
        let plain = |key: &str| said[key].as_str().filter(|s| s.len() < 60 && s.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')).map(str::to_string);
        plain("code").zip(plain("secret")).ok_or_else(unexpected)
    }

    /// The username and a session, once a player has allowed the code.
    pub fn connect(&self, secret: &str) -> Result<Option<(String, String)>, Fault> {
        let said = self.call(&json!({ "connect": secret }), None)?;
        if said["waiting"] == true {
            return Ok(None);
        }
        let session = said["session"].as_str().filter(|s| s.len() == 43 && s.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_'));
        said["username"].as_str().zip(session).map(|(name, session)| Some((name.into(), session.into()))).ok_or_else(unexpected)
    }

    /// `sent` is an attempt whose answer never came, so that trying again can't publish the same game twice.
    pub fn publish(&self, source: &Value, replaces: Option<&str>, sent: Option<&Sent>, session: &str, remember: &dyn Fn(Option<Sent>) -> Result<(), Fault>) -> Result<Published, Fault> {
        let mut details: Map<String, Value> = source.as_object().cloned().unwrap_or_default();
        let code = details.remove("code").and_then(|c| c.as_str().map(str::to_string)).unwrap_or_default();
        self.attempt(&json!([source, replaces]), sent, remember, |id| {
            let parts = split(&code);
            for (part, text) in parts.iter().enumerate() {
                self.call(&json!({ "made": id, "part": part, "text": text }), Some(session))?;
            }
            details.extend([("made".to_string(), json!(id)), ("parts".to_string(), json!(parts.len()))]);
            if let Some(replaces) = replaces {
                details.insert("replaces".into(), replaces.into());
            }
            self.call(&Value::Object(details), Some(session))
        })
    }

    /// Sends the files of a full game to the host that Slop names, and then lists the game. `read` gives
    /// a file, and `told` hears how many bytes of how many are there.
    #[allow(clippy::too_many_arguments)]
    pub fn publish_full(&self, source: &Value, screens: &str, files: &[Held], replaces: Option<&str>, sent: Option<&Sent>, session: &str,
        remember: &dyn Fn(Option<Sent>) -> Result<(), Fault>, read: &dyn Fn(&Held) -> Option<Vec<u8>>, told: &dyn Fn(u64, u64)) -> Result<Published, Fault> {
        let short = |name: &str, most| first(source[name].as_str().unwrap_or("").trim(), most).to_string();
        let accent = source["accent"].as_str().filter(|c| c.len() == 7 && c.starts_with('#') && c[1..].bytes().all(|b| b.is_ascii_hexdigit())).unwrap_or("#ccff38");
        let details = json!({ "title": short("title", 60), "description": short("description", 280), "controls": short("controls", 120), "category": source["category"], "accent": accent, "screens": screens });
        self.attempt(&json!([details, files, replaces]), sent, remember, |id| {
            let ticket = self.call(&json!({ "made": id, "files": true }), Some(session))?;
            let (host, key) = (ticket["host"].as_str().unwrap_or(""), ticket["ticket"].as_str().unwrap_or(""));
            // A Slop on this computer, as in the tests, may keep its files here too.
            if !host.starts_with("https://") && !(self.origin.starts_with("http://127.0.0.1:") && host.starts_with("http://127.0.0.1:")) {
                return Err(Fault::new("FAILED", "Slop gave an unexpected answer. Update Slop Maker."));
            }
            let agent = agent(Duration::from_secs(900), 0);
            let put = |what: &str, body: &[u8]| -> Result<Value, Fault> {
                for wait in [1, 4, 0] {
                    let answer = agent.put(format!("{host}/up/{id}/{what}")).header("authorization", format!("Bearer {key}")).header("content-type", "application/octet-stream").send(body)
                        .and_then(|mut r| Ok((r.status(), r.body_mut().read_to_string()?)));
                    if let Ok((status, text)) = answer {
                        let said: Value = serde_json::from_str(&text).unwrap_or_default();
                        if status.is_success() && said.is_object() {
                            return Ok(said);
                        }
                        if status.is_client_error() {
                            return Err(Fault::new("FAILED", said["error"].as_str().unwrap_or("Slop could not take the game.")));
                        }
                    }
                    std::thread::sleep(Duration::from_secs(wait));
                }
                Err(Fault::new("OFFLINE", "The game did not reach Slop. Check your connection and try again. What was sent already is kept."))
            };
            let list = put("files.json", json!(files).to_string().as_bytes())?;
            let missing: Vec<&Held> = list["missing"].as_array().into_iter().flatten().filter_map(|h| files.iter().find(|f| h == f.hash.as_str())).collect();
            let (all, mut there) = (missing.iter().map(|f| f.size).sum(), 0);
            told(there, all);
            for file in missing {
                put(&file.hash, &read(file).ok_or_else(|| Fault::new("FAILED", format!("{} is missing on this computer. Ask for any change to the game, then publish again.", file.path)))?)?;
                there += file.size;
                told(there, all);
            }
            put("done", &[])?;
            let mut listing = json!({ "made": id, "full": details });
            if let Some(replaces) = replaces {
                listing["replaces"] = replaces.into();
            }
            self.call(&listing, Some(session))
        })
    }

    /// Changes whether a full game is also for phones.
    pub fn screens(&self, id: &str, to: &str, session: &str) -> Result<(), Fault> {
        self.call(&json!({ "screens": id, "to": to }), Some(session)).map(drop)
    }

    /// Runs `send` with an ID for the game: the last one, if the same thing was on its way already.
    fn attempt(&self, what: &Value, sent: Option<&Sent>, remember: &dyn Fn(Option<Sent>) -> Result<(), Fault>, send: impl FnOnce(&str) -> Result<Value, Fault>) -> Result<Published, Fault> {
        let print = hex(&Sha256::digest(what.to_string()));
        let id = sent.filter(|s| s.print == print).map_or_else(|| format!("ai-{}", hex(&random::<12>())), |s| s.id.clone());
        remember(Some(Sent { id: id.clone(), print }))?;
        match send(&id) {
            Ok(said) => {
                remember(None)?;
                let id = said["game"]["id"].as_str().or(said["id"].as_str()).unwrap_or(&id).to_string();
                Ok(Published { title: said["game"]["title"].as_str().unwrap_or("your game").into(), url: format!("{}/g/{id}", self.origin), id, screens: said["game"]["screens"].as_str().unwrap_or("").into(), username: None, at: 0 })
            }
            Err(fault) => {
                if !["OFFLINE", "UNCONFIRMED"].contains(&fault.code.as_str()) {
                    remember(None)?;
                }
                Err(fault)
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{
        io::{BufRead, BufReader, Read, Write},
        net::TcpListener,
        sync::{Arc, Mutex},
        thread,
    };

    #[test]
    fn a_lost_answer_is_retried_under_the_same_id_and_a_refusal_is_not() {
        let code = "é\"\n😀".repeat(5000);
        assert_eq!(split(&code).concat(), code);
        let source = json!({ "title": "A", "code": code });
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let site = Site::new(&format!("http://{}", listener.local_addr().unwrap()));
        let (ids, mode) = (Arc::new(Mutex::new(vec![])), Arc::new(Mutex::new("lost")));
        let (seen, now) = (ids.clone(), mode.clone());
        thread::spawn(move || {
            for stream in listener.incoming().flatten() {
                let mut reader = BufReader::new(stream);
                loop {
                    let (mut line, mut length) = (String::new(), 0);
                    while reader.read_line(&mut line).unwrap_or(0) > 2 {
                        if let Some(n) = line.to_lowercase().strip_prefix("content-length:") {
                            length = n.trim().parse().unwrap();
                        }
                        line.clear();
                    }
                    if length == 0 {
                        break;
                    }
                    assert!(length < 16_000);
                    let mut body = vec![0; length];
                    reader.read_exact(&mut body).unwrap();
                    let data: Value = serde_json::from_slice(&body).unwrap();
                    seen.lock().unwrap().push(data["made"].clone());
                    let last = data["parts"].is_number();
                    let (status, answer) = match *now.lock().unwrap() {
                        "lost" if last => break,
                        "no" if last => (429, json!({ "code": "MADE_LIMIT", "error": "Later" })),
                        _ => (201, json!({ "game": { "id": data["made"], "title": "A" } })),
                    };
                    let answer = answer.to_string();
                    write!(reader.get_mut(), "HTTP/1.1 {status} X\r\nContent-Length: {}\r\n\r\n{answer}", answer.len()).unwrap();
                }
            }
        });
        let sent = Mutex::new(None);
        let publish = || {
            let before = sent.lock().unwrap().clone();
            site.publish(&source, None, before.as_ref(), "s", &|value| { *sent.lock().unwrap() = value; Ok(()) })
        };
        let different = || ids.lock().unwrap().iter().map(|v| v.to_string()).collect::<std::collections::HashSet<_>>().len();
        assert_eq!(publish().unwrap_err().code, "OFFLINE");
        *mode.lock().unwrap() = "no";
        assert_eq!(publish().unwrap_err().code, "MADE_LIMIT");
        assert_eq!(different(), 1);
        *mode.lock().unwrap() = "yes";
        assert_eq!(publish().unwrap().title, "A");
        assert_eq!(different(), 2);
    }
}
