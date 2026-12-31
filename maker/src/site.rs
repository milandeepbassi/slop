//! Slop itself. The app holds a session of its own, made with a short code from the site. Only a
//! finished game is sent, when its maker presses Publish.
use crate::{
    games::{Published, Sent},
    util::{Fault, hex, random},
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

pub struct Site {
    pub origin: String,
    agent: ureq::Agent,
}

impl Site {
    pub fn new(origin: &str) -> Self {
        Self { origin: origin.trim_end_matches('/').into(), agent: agent(Duration::from_secs(30), 0) }
    }

    fn call(&self, data: &Value, session: Option<&str>) -> Result<Value, Fault> {
        let lost = |_| Fault::new("OFFLINE", "Can’t reach Slop. Check your connection and try again.");
        let mut request = self.agent.post(format!("{}/api/generation", self.origin)).header("content-type", "application/json");
        if let Some(session) = session {
            request = request.header("cookie", format!("slop_profile={session}"));
        }
        let mut response = request.send(data.to_string()).map_err(lost)?;
        let text = response.body_mut().read_to_string().map_err(lost)?;
        let result: Value = serde_json::from_str(&text).map_err(|_| ureq::Error::ConnectionFailed).map_err(lost)?;
        if response.status().is_success() {
            return Ok(result);
        }
        Err(Fault::new(result["code"].as_str().unwrap_or("FAILED"), result["error"].as_str().unwrap_or("Slop could not do that.")))
    }

    /// Trades a code from the site for a username and a session.
    pub fn connect(&self, code: &str) -> Result<(String, String), Fault> {
        let said = self.call(&json!({ "connect": code }), None)?;
        let session = said["session"].as_str().filter(|s| s.len() == 43 && s.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_'));
        match (said["username"].as_str(), session) {
            (Some(name), Some(session)) => Ok((name.into(), session.into())),
            _ => Err(Fault::new("FAILED", "Slop gave an unexpected answer. Update Slop Maker.")),
        }
    }

    /// `sent` is an attempt whose answer never came, so that trying again can't publish the same game twice.
    pub fn publish(&self, source: &Value, replaces: Option<&str>, sent: Option<&Sent>, session: &str, remember: &dyn Fn(Option<Sent>) -> Result<(), Fault>) -> Result<Published, Fault> {
        let mut details: Map<String, Value> = source.as_object().cloned().unwrap_or_default();
        let code = details.remove("code").and_then(|c| c.as_str().map(str::to_string)).unwrap_or_default();
        let print = hex(&Sha256::digest(json!([source, replaces]).to_string()));
        let id = sent.filter(|s| s.print == print).map_or_else(|| format!("ai-{}", hex(&random::<12>())), |s| s.id.clone());
        remember(Some(Sent { id: id.clone(), print }))?;
        let send = || {
            let parts = split(&code);
            for (part, text) in parts.iter().enumerate() {
                self.call(&json!({ "made": id, "part": part, "text": text }), Some(session))?;
            }
            details.extend([("made".to_string(), json!(id)), ("parts".to_string(), json!(parts.len()))]);
            if let Some(replaces) = replaces {
                details.insert("replaces".into(), replaces.into());
            }
            self.call(&Value::Object(details), Some(session))
        };
        match send() {
            Ok(said) => {
                remember(None)?;
                let id = said["game"]["id"].as_str().or(said["id"].as_str()).unwrap_or(&id).to_string();
                Ok(Published { title: said["game"]["title"].as_str().unwrap_or("your game").into(), url: format!("{}/g/{id}", self.origin), id, username: None, at: 0 })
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
