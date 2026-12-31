//! Talks to `codex app-server`, the interface OpenAI's own Codex apps use. The sign-in stays with Codex:
//! this app never sees it. Codex only writes text here. It has no shell, no files, no web and none of the
//! person's own tools, and every answer must fit a JSON schema.
use crate::{
    making::{Note, Question},
    tools::Tool,
    util::{Fault, LOOK, Stop, first, lock},
};
use serde_json::{Map, Value, json};
use std::{
    collections::HashMap,
    io::{BufRead, BufReader, Read, Write},
    path::PathBuf,
    process::{Child, ChildStdin, Stdio},
    sync::{
        Arc, Mutex,
        mpsc::{self, Receiver, RecvTimeoutError, Sender},
    },
    thread,
    time::{Duration, Instant},
};

const OFF: [&str; 17] = [
    "shell_tool", "unified_exec", "apps", "plugins", "browser_use", "computer_use", "image_generation", "multi_agent", "multi_agent_v2", "sleep_tool",
    "skill_mcp_dependency_install", "tool_suggest", "hooks", "memories", "code_mode_host", "view_image", "goals",
];

fn failure(error: &Value) -> Fault {
    let known = match error["codexErrorInfo"].as_str() {
        Some("usageLimitExceeded") => ("LIMIT", "Your ChatGPT plan has reached its Codex limit. Your game is saved. Continue once the limit resets."),
        Some("unauthorized") => ("SIGNED_OUT", "Codex is signed out. Sign in to ChatGPT again."),
        Some("serverOverloaded") => ("BUSY", "ChatGPT is very busy right now. Try again in a few minutes."),
        Some("modelNotFound") => ("MODEL", "Your Codex is set to a model it can’t use. Update Codex or change its model."),
        _ => return Fault::new("FAILED", error["message"].as_str().map_or("Codex stopped without an answer.".into(), |m| format!("Codex stopped: {}", first(m, 300)))),
    };
    Fault::new(known.0, known.1)
}

/// How much of the person's plan is used, for one stretch of time.
#[derive(Clone, Debug, PartialEq)]
pub struct Limit {
    pub minutes: i64,
    pub used: i64,
    /// In milliseconds.
    pub resets: Option<i64>,
}

fn limits_in(said: &Value) -> Vec<Limit> {
    let read = |w: &Value| Some(Limit { minutes: w["windowDurationMins"].as_i64()?, used: w["usedPercent"].as_f64()?.round() as i64, resets: w["resetsAt"].as_i64().map(|s| s * 1000) });
    ["primary", "secondary"].iter().filter_map(|name| read(&said["rateLimits"][name])).collect()
}

/// The heading of a thought, once it is complete. Codex writes it first, between two pairs of stars.
fn heading(thought: &str) -> Option<&str> {
    let (heading, _) = thought.trim_start().strip_prefix("**")?.split_once("**")?;
    Some(first(heading.trim(), 120)).filter(|h| !h.is_empty())
}

/// What a conversation hears.
enum Heard {
    Note(Note),
    /// A piece of a thought, and which one.
    Thinking(String, String),
    Text(String),
    Done(Result<(), Fault>),
}

#[derive(Default)]
struct Waiting {
    next: u64,
    answers: HashMap<u64, Sender<Result<Value, Fault>>>,
    conversations: HashMap<String, Sender<Heard>>,
    logins: HashMap<String, Sender<Result<(), Fault>>>,
    /// Why it closed, once it has.
    gone: Option<Fault>,
}

/// A running Codex.
struct Line {
    input: Mutex<Option<ChildStdin>>,
    child: Mutex<Child>,
    waiting: Mutex<Waiting>,
    /// The person's own tool servers, which have no part in a game.
    servers: Mutex<Vec<String>>,
}

impl Line {
    fn send(&self, message: &Value) {
        if let Some(input) = &mut *lock(&self.input) {
            let _ = input.write_all(format!("{message}\n").as_bytes()).and_then(|()| input.flush());
        }
    }

    fn request(&self, method: &str, params: Value, seconds: u64) -> Result<Value, Fault> {
        let (to, answer) = mpsc::channel();
        let id = {
            let mut waiting = lock(&self.waiting);
            if let Some(why) = &waiting.gone {
                return Err(why.clone());
            }
            waiting.next += 1;
            let id = waiting.next;
            waiting.answers.insert(id, to);
            id
        };
        self.send(&json!({ "jsonrpc": "2.0", "id": id, "method": method, "params": params }));
        answer.recv_timeout(Duration::from_secs(seconds)).unwrap_or_else(|_| {
            lock(&self.waiting).answers.remove(&id);
            Err(Fault::new("SLOW", "Codex did not answer."))
        })
    }

    fn hear(&self, message: &Value) {
        let (id, params) = (&message["id"], &message["params"]);
        let Some(method) = message["method"].as_str() else {
            let waiting = id.as_u64().and_then(|id| lock(&self.waiting).answers.remove(&id));
            if let Some(waiting) = waiting {
                let error = &message["error"];
                let _ = waiting.send(if error.is_object() { Err(Fault::new("FAILED", format!("Codex: {}", first(error["message"].as_str().unwrap_or("it failed"), 300)))) } else { Ok(message["result"].clone()) });
            }
            return;
        };
        // Codex may ask for permission to do something. Making a game needs none.
        if !id.is_null() {
            return self.send(&json!({ "jsonrpc": "2.0", "id": id, "error": { "code": -32601, "message": "Not available in Slop Maker." } }));
        }
        let mut waiting = lock(&self.waiting);
        if method == "account/login/completed" {
            if let Some(login) = waiting.logins.remove(params["loginId"].as_str().unwrap_or("")) {
                let why = params["error"].as_str().unwrap_or("Sign-in did not finish.");
                let _ = login.send(if params["success"] == true { Ok(()) } else { Err(Fault::new("SIGNED_OUT", why)) });
            }
            return;
        }
        let Some(to) = waiting.conversations.get(params["threadId"].as_str().unwrap_or("")) else { return };
        let item = &params["item"];
        let heard = match method {
            "item/agentMessage/delta" => Heard::Note(Note::Written(params["delta"].as_str().map_or(0, |d| d.chars().count()))),
            "item/reasoning/summaryTextDelta" => Heard::Thinking(format!("{}/{}", params["itemId"], params["summaryIndex"]), params["delta"].as_str().unwrap_or("").into()),
            "item/started" if item["type"] == "reasoning" => Heard::Note(Note::Thinking),
            "item/completed" if item["type"] == "agentMessage" => Heard::Text(item["text"].as_str().unwrap_or("").into()),
            "turn/completed" => Heard::Done(match params["turn"]["status"].as_str() {
                Some("completed") => Ok(()),
                Some("interrupted") => Err(Fault::stopped()),
                _ => Err(failure(&params["turn"]["error"])),
            }),
            _ => return,
        };
        let _ = to.send(heard);
    }

    fn close(&self) {
        // With nothing more to read it ends by itself, and so does anything it was started through.
        lock(&self.input).take();
        let _ = lock(&self.child).kill();
    }

    fn gone(&self, why: Fault) {
        let mut waiting = lock(&self.waiting);
        waiting.gone = Some(why.clone());
        for (_, to) in waiting.answers.drain() {
            let _ = to.send(Err(why.clone()));
        }
        for (_, to) in waiting.conversations.drain() {
            let _ = to.send(Heard::Done(Err(why.clone())));
        }
        waiting.logins.clear();
    }
}

impl Drop for Line {
    fn drop(&mut self) {
        self.close();
    }
}

/// Who is signed in. The plan is not known for other providers.
#[derive(Clone, Debug, PartialEq)]
pub struct Account {
    pub plan: Option<String>,
}

pub struct Codex {
    pub tool: Tool,
    cwd: PathBuf,
    line: Mutex<Option<Arc<Line>>>,
}

impl Codex {
    pub fn new(tool: Tool, cwd: PathBuf) -> Self {
        Self { tool, cwd, line: Mutex::new(None) }
    }

    /// The running Codex, started if there is none.
    fn line(&self) -> Result<Arc<Line>, Fault> {
        let mut held = lock(&self.line);
        if let Some(line) = held.as_ref().filter(|l| lock(&l.waiting).gone.is_none()) {
            return Ok(line.clone());
        }
        let mut command = self.tool.command();
        command.arg("app-server").current_dir(&self.cwd).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped());
        let mut child = command.spawn().map_err(|e| Fault::new("GONE", format!("Couldn’t start Codex: {e}")))?;
        let (input, output, mut complaints) = (child.stdin.take(), child.stdout.take().expect("piped"), child.stderr.take().expect("piped"));
        let line = Arc::new(Line { input: Mutex::new(input), child: Mutex::new(child), waiting: Mutex::default(), servers: Mutex::default() });
        let errors = Arc::new(Mutex::new(Vec::new()));
        let kept = errors.clone();
        thread::spawn(move || {
            let mut piece = [0u8; 4096];
            while let Ok(count @ 1..) = complaints.read(&mut piece) {
                let mut errors = lock(&kept);
                errors.extend_from_slice(&piece[..count]);
                // Only the end is of use.
                let extra = errors.len().saturating_sub(2000);
                errors.drain(..extra);
            }
        });
        // It must not keep the line alive, or it would never be dropped.
        let to = Arc::downgrade(&line);
        thread::spawn(move || {
            for text in BufReader::new(output).split(b'\n').map_while(Result::ok) {
                let (Some(line), Ok(message)) = (to.upgrade(), serde_json::from_slice(&text)) else { continue };
                line.hear(&message);
            }
            thread::sleep(Duration::from_millis(50)); // for its last words
            if let Some(line) = to.upgrade() {
                let said = String::from_utf8_lossy(&lock(&errors)).trim().lines().last().map(|l| format!(": {}", first(l, 300)));
                line.gone(Fault::new("GONE", format!("Codex closed unexpectedly{}.", said.unwrap_or_default())));
            }
        });
        let hello = json!({ "clientInfo": { "name": "slop_maker", "title": "Slop Maker", "version": env!("CARGO_PKG_VERSION") } });
        line.request("initialize", hello, 30)?;
        line.send(&json!({ "jsonrpc": "2.0", "method": "initialized" }));
        let config = line.request("config/read", json!({}), 30).unwrap_or_default();
        *lock(&line.servers) = config["config"]["mcp_servers"].as_object().map(|s| s.keys().cloned().collect()).unwrap_or_default();
        *held = Some(line.clone());
        Ok(line)
    }

    pub fn stop(&self) {
        if let Some(line) = lock(&self.line).take() {
            line.close();
        }
    }

    /// Who is signed in, or None. Codex set up with another provider needs nobody.
    pub fn account(&self) -> Result<Option<Account>, Fault> {
        let said = self.line()?.request("account/read", json!({ "refreshToken": false }), 60)?;
        if said["account"].is_object() {
            return Ok(Some(Account { plan: said["account"]["planType"].as_str().map(Into::into) }));
        }
        Ok((said["requiresOpenaiAuth"] != true).then_some(Account { plan: None }))
    }

    /// How much of the plan is used. Empty when Codex doesn't say.
    pub fn limits(&self) -> Vec<Limit> {
        let said = self.line().and_then(|line| line.request("account/rateLimits/read", Value::Null, 30));
        said.map(|s| limits_in(&s)).unwrap_or_default()
    }

    /// Gives the page to sign in on, and what says when that is done.
    pub fn sign_in(&self) -> Result<(String, Receiver<Result<(), Fault>>), Fault> {
        let line = self.line()?;
        let said = line.request("account/login/start", json!({ "type": "chatgpt" }), 60)?;
        let (to, done) = mpsc::channel();
        lock(&line.waiting).logins.insert(said["loginId"].as_str().unwrap_or("").into(), to);
        Ok((said["authUrl"].as_str().unwrap_or("").into(), done))
    }

    /// One question, one JSON answer. Each has a conversation of its own, because it holds the whole game
    /// and old versions would only use up the plan.
    pub fn ask(&self, question: &Question, note: &dyn Fn(Note), stop: &Stop) -> Result<Value, Fault> {
        stop.check()?;
        let line = self.line()?;
        let mut config = Map::from_iter(OFF.map(|name| (format!("features.{name}"), json!(false))));
        config.extend([("web_search".to_string(), json!("disabled")), ("model_verbosity".into(), json!("medium")), ("project_doc_max_bytes".into(), json!(0))]);
        config.extend(lock(&line.servers).iter().map(|name| (format!("mcp_servers.{name}.enabled"), json!(false))));
        let opened = line.request("thread/start", json!({ "cwd": self.cwd, "ephemeral": true, "approvalPolicy": "never", "sandbox": "read-only",
            "baseInstructions": question.instructions, "config": config }), 60)?;
        let id = opened["thread"]["id"].as_str().ok_or_else(|| Fault::new("FAILED", "This version of Codex can’t be used. Update Codex."))?.to_string();
        let (to, heard) = mpsc::channel();
        lock(&line.waiting).conversations.insert(id.clone(), to);
        let answer = self.answer(&line, &id, question, note, stop, &heard);
        lock(&line.waiting).conversations.remove(&id);
        answer.map_err(|mut why| {
            if why.code == "LIMIT" {
                why.until = self.limits().iter().filter(|l| l.used >= 100).filter_map(|l| l.resets).max();
            }
            why
        })
    }

    fn answer(&self, line: &Line, id: &str, question: &Question, note: &dyn Fn(Note), stop: &Stop, heard: &Receiver<Heard>) -> Result<Value, Fault> {
        let mut input = vec![json!({ "type": "text", "text": question.text })];
        input.extend(question.images.iter().map(|path| json!({ "type": "localImage", "path": path })));
        let started = line.request("turn/start", json!({ "threadId": id, "effort": question.effort, "summary": "auto", "outputSchema": question.schema, "input": input }), 60)?;
        let (mut text, mut written, mut told) = (String::new(), 0, Instant::now() - Duration::from_secs(1));
        // The thought it is having, until its heading is known.
        let (mut thought, mut part) = (String::new(), String::new());
        loop {
            if let Err(stopped) = stop.check() {
                let _ = line.request("turn/interrupt", json!({ "threadId": id, "turnId": started["turn"]["id"] }), 5);
                return Err(stopped);
            }
            match heard.recv_timeout(LOOK) {
                Ok(Heard::Note(Note::Written(more))) => {
                    written += more;
                    if told.elapsed() > Duration::from_millis(400) {
                        told = Instant::now();
                        note(Note::Written(written));
                    }
                }
                Ok(Heard::Note(other)) => note(other),
                Ok(Heard::Thinking(which, more)) => {
                    if which != part {
                        (part, thought) = (which, String::new());
                    }
                    let known = heading(&thought).is_some();
                    if !known {
                        thought += &more;
                        if let Some(heading) = heading(&thought) {
                            note(Note::Thought(heading.into()));
                        }
                    }
                }
                Ok(Heard::Text(said)) => text = said,
                Ok(Heard::Done(how)) => {
                    how?;
                    return serde_json::from_str(&text).ok().filter(Value::is_object).ok_or_else(|| Fault::new("UNREADABLE", "Codex gave an answer that isn’t a game."));
                }
                Err(RecvTimeoutError::Timeout) => {}
                Err(RecvTimeoutError::Disconnected) => return Err(Fault::new("GONE", "Codex closed unexpectedly.")),
            }
        }
    }
}
