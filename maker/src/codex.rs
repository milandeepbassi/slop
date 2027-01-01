//! Talks to `codex app-server`, the interface OpenAI's own Codex apps use. The sign-in stays with Codex:
//! this app never sees it. Codex has no shell, no files, no web and none of the person's own tools here, and
//! every answer must fit a JSON schema. For a full game it gets a few tools that are this app's own, which
//! work on that game's folder and nothing else.
use crate::{
    ai::{Account, Ai, EFFORTS, Limit, Model, SignIn, over},
    making::{Goes, Hands, Note, Question},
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

const OFF: [&str; 15] = [
    "shell_tool", "unified_exec", "apps", "plugins", "browser_use", "computer_use", "multi_agent", "multi_agent_v2", "sleep_tool",
    "skill_mcp_dependency_install", "tool_suggest", "hooks", "memories", "code_mode_host", "goals",
];
/// Off unless it works on a full game.
const PICTURES: [&str; 2] = ["image_generation", "view_image"];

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

fn limits_in(said: &Value) -> Vec<Limit> {
    let read = |w: &Value| Some(Limit { minutes: w["windowDurationMins"].as_i64()?, used: w["usedPercent"].as_f64()?.round() as i64, resets: w["resetsAt"].as_i64().map(|s| s * 1000) });
    ["primary", "secondary"].iter().filter_map(|name| read(&said["rateLimits"][name])).collect()
}

/// A picture Codex made: the file it saved, or the picture itself.
fn picture(item: &Value) -> Option<Vec<u8>> {
    use base64::{Engine, prelude::BASE64_STANDARD};
    let saved = item["savedPath"].as_str().and_then(|path| std::fs::read(path).ok());
    saved.or_else(|| BASE64_STANDARD.decode(item["result"].as_str()?.trim()).ok()).filter(|b| !b.is_empty() && b.len() < 40 << 20)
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
    /// A piece of what it is saying.
    Words(String),
    /// It uses a tool: the request to answer, the tool's name and what it is given.
    Call(Value, String, Value),
    Picture(Vec<u8>),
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
        if !id.is_null() {
            let to = (method == "item/tool/call").then(|| lock(&self.waiting).conversations.get(params["threadId"].as_str().unwrap_or("")).cloned()).flatten();
            if to.is_some_and(|to| to.send(Heard::Call(id.clone(), params["tool"].as_str().unwrap_or("").into(), params["arguments"].clone())).is_ok()) {
                return;
            }
            // Codex may ask for permission to do something. Making a game needs none.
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
            "thread/tokenUsage/updated" => {
                let usage = &params["tokenUsage"];
                match usage["last"]["totalTokens"].as_u64() {
                    Some(used) => Heard::Note(Note::Context { used, most: usage["modelContextWindow"].as_u64() }),
                    None => return,
                }
            }
            "item/started" if item["type"] == "contextCompaction" => Heard::Note(Note::Compacting),
            "item/completed" if item["type"] == "contextCompaction" => Heard::Note(Note::Compacted),
            "item/agentMessage/delta" => Heard::Words(params["delta"].as_str().unwrap_or("").into()),
            "item/reasoning/summaryTextDelta" => Heard::Thinking(format!("{}/{}", params["itemId"], params["summaryIndex"]), params["delta"].as_str().unwrap_or("").into()),
            "item/started" if item["type"] == "reasoning" => Heard::Note(Note::Thinking),
            "item/completed" if item["type"] == "imageGeneration" => match picture(item) {
                Some(bytes) => Heard::Picture(bytes),
                None => return,
            },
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

pub struct Codex {
    tool: Tool,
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
        let hello = json!({ "clientInfo": { "name": "slop_maker", "title": "Slop Maker", "version": env!("CARGO_PKG_VERSION") },
            "capabilities": { "experimentalApi": true } });
        line.request("initialize", hello, 30)?;
        line.send(&json!({ "jsonrpc": "2.0", "method": "initialized" }));
        let config = line.request("config/read", json!({}), 30).unwrap_or_default();
        *lock(&line.servers) = config["config"]["mcp_servers"].as_object().map(|s| s.keys().cloned().collect()).unwrap_or_default();
        *held = Some(line.clone());
        Ok(line)
    }

    #[allow(clippy::too_many_arguments)]
    fn answer(&self, line: &Line, id: &str, question: &Question, text: &str, hands: Option<&dyn Hands>, note: &dyn Fn(Note), stop: &Stop, heard: &Receiver<Heard>) -> Result<Value, Fault> {
        let input = |text: &str, images: &[PathBuf]| -> Vec<Value> { std::iter::once(json!({ "type": "text", "text": text })).chain(images.iter().map(|path| json!({ "type": "localImage", "path": path }))).collect() };
        let mut asked = json!({ "threadId": id, "effort": question.effort(), "summary": "auto", "outputSchema": question.schema, "input": input(text, &question.images) });
        // A conversation that goes on may have been with another model.
        if !question.pick.model.is_empty() {
            asked["model"] = question.pick.model.clone().into();
        }
        let started = line.request("turn/start", asked, 60)?;
        // With no schema it talks: what it said last is the answer, and what it says before that is for the person too.
        let (talks, mut words) = (question.schema.is_null(), String::new());
        let (mut text, mut written, mut told) = (String::new(), 0, Instant::now() - Duration::from_secs(1));
        // The thought it is having, until its heading is known.
        let (mut thought, mut part) = (String::new(), String::new());
        loop {
            if let Err(stopped) = stop.check() {
                let _ = line.request("turn/interrupt", json!({ "threadId": id, "turnId": started["turn"]["id"] }), 5);
                return Err(stopped);
            }
            if let Some((hands, steer)) = hands.and_then(|h| Some((h, h.heard()?))) {
                // It fails when the work has just ended.
                if line.request("turn/steer", json!({ "threadId": id, "expectedTurnId": started["turn"]["id"], "input": input(&steer.text, &steer.images) }), 30).is_err() {
                    hands.unheard(steer);
                }
            }
            match heard.recv_timeout(LOOK) {
                Ok(Heard::Words(more)) => {
                    written += more.chars().count();
                    words += &more;
                    if told.elapsed() > Duration::from_millis(if talks { 150 } else { 400 }) {
                        told = Instant::now();
                        note(if talks { Note::Words(words.clone()) } else { Note::Written(written) });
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
                Ok(Heard::Text(said)) => {
                    // The one before was not the last.
                    let before = std::mem::replace(&mut text, said);
                    if talks && !before.trim().is_empty() {
                        note(Note::Said(before));
                    }
                    if talks {
                        note(Note::Words(text.clone()));
                    }
                    words.clear();
                }
                Ok(Heard::Call(call, tool, args)) => {
                    if talks && !text.trim().is_empty() {
                        note(Note::Said(std::mem::take(&mut text)));
                    }
                    let said = hands.map_or(Err("There are no tools here.".into()), |h| h.call(&tool, &args));
                    let (success, text) = match said {
                        Ok(answer) if answer.pictures.is_empty() => (true, answer.text),
                        Ok(answer) => (true, format!("{}\nOpen each of these with view_image:\n{}", answer.text, answer.pictures.iter().map(|p| p.display().to_string()).collect::<Vec<_>>().join("\n"))),
                        Err(why) => (false, why),
                    };
                    line.send(&json!({ "jsonrpc": "2.0", "id": call, "result": { "success": success, "contentItems": [{ "type": "inputText", "text": text }] } }));
                    written = 0;
                    note(Note::Thinking);
                }
                Ok(Heard::Picture(bytes)) => if let Some(hands) = hands { hands.picture(&bytes) },
                Ok(Heard::Done(how)) => {
                    how?;
                    if talks {
                        return Ok(json!({ "said": text }));
                    }
                    return serde_json::from_str(&text).ok().filter(Value::is_object).ok_or_else(|| Fault::new("UNREADABLE", "Codex gave an answer that isn’t a game."));
                }
                Err(RecvTimeoutError::Timeout) => {}
                Err(RecvTimeoutError::Disconnected) => return Err(Fault::new("GONE", "Codex closed unexpectedly.")),
            }
        }
    }
}

impl Ai for Codex {
    fn tool(&self) -> &Tool {
        &self.tool
    }

    fn stop(&self) {
        if let Some(line) = lock(&self.line).take() {
            line.close();
        }
    }

    /// Who is signed in, or None. Codex set up with another provider needs nobody.
    fn account(&self) -> Result<Option<Account>, Fault> {
        let said = self.line()?.request("account/read", json!({ "refreshToken": false }), 60)?;
        if said["account"].is_object() {
            return Ok(Some(Account { plan: said["account"]["planType"].as_str().map(Into::into) }));
        }
        Ok((said["requiresOpenaiAuth"] != true).then_some(Account { plan: None }))
    }

    /// How much of the plan is used. Empty when Codex doesn't say.
    fn limits(&self) -> Vec<Limit> {
        let said = self.line().and_then(|line| line.request("account/rateLimits/read", Value::Null, 30));
        said.map(|s| limits_in(&s)).unwrap_or_default()
    }

    fn models(&self) -> Vec<Model> {
        let said = self.line().and_then(|line| line.request("model/list", json!({}), 30)).unwrap_or_default();
        let read = |m: &Value| {
            let efforts = m["supportedReasoningEfforts"].as_array().into_iter().flatten().filter_map(|e| e["reasoningEffort"].as_str());
            Some(Model {
                id: m["model"].as_str()?.into(), name: m["displayName"].as_str()?.into(), about: m["description"].as_str().unwrap_or("").into(),
                efforts: efforts.filter(|e| EFFORTS.contains(e)).map(Into::into).collect(), usual: m["isDefault"] == true,
            })
        };
        said["data"].as_array().into_iter().flatten().filter(|m| m["hidden"] != true).filter_map(read).collect()
    }

    /// Gives the page to sign in on, and what says when that is done.
    fn sign_in(&self, _: &str) -> Result<SignIn, Fault> {
        let line = self.line()?;
        let said = line.request("account/login/start", json!({ "type": "chatgpt" }), 60)?;
        let (to, done) = mpsc::channel();
        lock(&line.waiting).logins.insert(said["loginId"].as_str().unwrap_or("").into(), to);
        Ok((said["authUrl"].as_str().map(Into::into), done))
    }

    /// Most questions have a conversation of their own, which holds the whole game, as old versions would only
    /// use up the plan. Work on a full game goes on in one conversation, which Codex keeps with its others.
    fn ask(&self, question: &Question, hands: Option<&dyn Hands>, note: &dyn Fn(Note), stop: &Stop) -> Result<Value, Fault> {
        stop.check()?;
        let line = self.line()?;
        let mut config = Map::from_iter(OFF.map(|name| (format!("features.{name}"), json!(false))));
        config.extend(PICTURES.map(|name| (format!("features.{name}"), json!(hands.is_some()))));
        config.extend([("web_search".to_string(), json!("disabled")), ("model_verbosity".into(), json!("medium")), ("project_doc_max_bytes".into(), json!(0))]);
        config.extend(lock(&line.servers).iter().map(|name| (format!("mcp_servers.{name}.enabled"), json!(false))));
        let mut wanted = json!({ "cwd": self.cwd, "approvalPolicy": "never", "sandbox": "read-only", "baseInstructions": question.instructions, "config": config });
        if !question.pick.model.is_empty() {
            wanted["model"] = question.pick.model.clone().into();
        }
        let goes = hands.map_or(Goes::Alone, |h| h.goes());
        let mut known = None;
        if let Goes::On(id) = &goes {
            let mut again = wanted.clone();
            (again["threadId"], again["excludeTurns"]) = (id.clone().into(), true.into());
            // Codex may have thrown it away. Then a new one is told everything.
            known = line.request("thread/resume", again, 60).ok().map(|_| id.clone());
        }
        let text = question.more.as_ref().filter(|_| known.is_some()).unwrap_or(&question.text);
        wanted["ephemeral"] = matches!(goes, Goes::Alone).into();
        if let Some(hands) = hands {
            let mut tools = hands.tools();
            for tool in tools.as_array_mut().into_iter().flatten() {
                tool["type"] = "function".into();
            }
            wanted["dynamicTools"] = tools;
        }
        let id = match known {
            Some(id) => id,
            None => {
                let opened = line.request("thread/start", wanted, 60)?;
                let id = opened["thread"]["id"].as_str().ok_or_else(|| Fault::new("FAILED", "This version of Codex can’t be used. Update Codex."))?.to_string();
                if let (Some(hands), false) = (hands, matches!(goes, Goes::Alone)) {
                    hands.began(&id);
                }
                id
            }
        };
        let (to, heard) = mpsc::channel();
        lock(&line.waiting).conversations.insert(id.clone(), to);
        let answer = self.answer(&line, &id, question, text, hands, note, stop, &heard);
        lock(&line.waiting).conversations.remove(&id);
        answer.map_err(|mut why| {
            if why.code == "LIMIT" {
                why.until = over(&self.limits());
            }
            why
        })
    }
}
