//! Runs the Claude Code that the person installed, as Anthropic publishes it, with their own account. This
//! app never sees or stores the sign-in: `claude auth` does all of it. For making games it runs without
//! its built-in tools, the person's settings and their own servers. It only gets this app's tools.
use crate::{
    ai::{Account, Ai, EFFORTS, Limit, Model, SignIn, over},
    bridge::{Bridge, Call},
    making::{Goes, Hands, Note, Question},
    tools::Tool,
    util::{Fault, LOOK, Stop, first, hex, lock, random, uuid, write_whole},
};
use base64::{Engine, prelude::BASE64_STANDARD};
use serde_json::{Value, json};
use std::{
    collections::HashMap,
    fs,
    io::{BufRead, BufReader, Read, Write},
    path::PathBuf,
    process::{Child, Command, Stdio},
    sync::{
        Arc, Mutex,
        mpsc::{self, RecvTimeoutError},
    },
    thread,
    time::{Duration, Instant},
};

pub struct Claude {
    tool: Tool,
    cwd: PathBuf,
    limits: Mutex<HashMap<String, Limit>>,
    /// How much each model can hold, which it only says once it is done.
    windows: Mutex<HashMap<String, u64>>,
}

enum Heard {
    Said(Value),
    Call(Call),
    Closed,
}

/// Ends the program, and removes the files made for it, however the work ends.
struct Running {
    child: Child,
    files: Vec<PathBuf>,
}

impl Drop for Running {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
        for file in &self.files {
            let _ = fs::remove_file(file);
        }
    }
}

/// `resetsAt` is in seconds, and `utilization` from 0 to 1.
fn limit_in(info: &Value) -> Option<(String, Limit)> {
    let kind = info["rateLimitType"].as_str()?;
    let minutes = if kind == "five_hour" { 300 } else if kind.starts_with("seven_day") { 10_080 } else { return None };
    let used = if info["status"] == "rejected" { 100 } else { (info["utilization"].as_f64()? * 100.0).round() as i64 };
    // The week has a limit of its own for some models. Only the one for everything is shown.
    let name = if minutes == 300 || used >= 100 || kind == "seven_day" { minutes.to_string() } else { return None };
    Some((name, Limit { minutes, used, resets: info["resetsAt"].as_i64().map(|s| s * 1000) }))
}

/// The models in what Claude Code says when it starts, each by the name it is known by.
fn models_in(said: &Value) -> Vec<Model> {
    let all = said["models"].as_array().cloned().unwrap_or_default();
    let usual = all.iter().find(|m| m["value"] == "default").map(|m| m["resolvedModel"].clone());
    let read = |m: &Value| {
        // "Opus 5.6 · For complex work · $4/$20 per Mtok". A plan is not billed by what follows.
        let mut parts = m["description"].as_str().unwrap_or("").split(" · ");
        let (first, about) = (parts.next().unwrap_or("").trim(), parts.next().unwrap_or("").trim());
        let short = m["displayName"].as_str().unwrap_or("");
        Some(Model {
            id: m["value"].as_str().filter(|v| *v != "default")?.into(),
            name: if !short.is_empty() && first.starts_with(short) && first.len() < 40 { first.into() } else { short.into() },
            about: if about.contains('$') { String::new() } else { about.into() },
            efforts: m["supportedEffortLevels"].as_array().into_iter().flatten().filter_map(Value::as_str).filter(|e| EFFORTS.contains(e)).map(Into::into).collect(),
            usual: usual.as_ref().is_some_and(|u| u == &m["resolvedModel"]),
        })
    };
    all.iter().filter_map(read).filter(|m| !m.name.is_empty()).collect()
}

/// What was read and written for one answer, which is what its context holds.
fn held(usage: &Value) -> u64 {
    ["input_tokens", "cache_creation_input_tokens", "cache_read_input_tokens", "output_tokens"].iter().filter_map(|k| usage[*k].as_u64()).sum()
}

impl Claude {
    pub fn new(tool: Tool, cwd: PathBuf) -> Self {
        Self { tool, cwd, limits: Mutex::default(), windows: Mutex::default() }
    }

    fn command(&self, args: &[&str]) -> Command {
        let mut command = self.tool.command();
        command.args(args).current_dir(&self.cwd).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped());
        // Playing a game, or work that ChatGPT does for it, can take a while.
        command.env("MCP_TOOL_TIMEOUT", "7200000");
        // As if the person had started it, also when this app was started from Claude Code.
        command.env_remove("CLAUDECODE").env_remove("CLAUDE_CODE_ENTRYPOINT");
        command
    }

    fn failure(&self, said: &Value) -> Fault {
        let text = said["result"].as_str().or(said["errors"][0].as_str()).unwrap_or("").trim();
        let low = text.to_lowercase();
        let status = said["api_error_status"].as_i64();
        let (code, message) = if status == Some(429) || low.contains("limit reached") || low.contains("hit your limit") || low.contains("usage limit") {
            ("LIMIT", "Your Claude plan has reached its limit. Your game is saved. Continue once the limit resets.")
        } else if status == Some(401) || low.contains("/login") || low.contains("not logged in") {
            ("SIGNED_OUT", "Claude Code is signed out. Sign in to Claude again.")
        } else if status == Some(529) {
            ("BUSY", "Claude is very busy right now. Try again in a few minutes.")
        } else if said["subtype"] == "error_max_structured_output_retries" {
            ("UNREADABLE", "Claude gave an answer that isn’t a game.")
        } else {
            return Fault::new("FAILED", if text.is_empty() { "Claude stopped without an answer.".into() } else { format!("Claude stopped: {}", first(text, 300)) });
        };
        let mut fault = Fault::new(code, message);
        if code == "LIMIT" {
            fault.until = over(&self.limits());
        }
        fault
    }
}

impl Ai for Claude {
    fn tool(&self) -> &Tool {
        &self.tool
    }

    fn account(&self) -> Result<Option<Account>, Fault> {
        let out = self.command(&["auth", "status", "--json"]).stdin(Stdio::null()).output().map_err(|e| Fault::new("GONE", format!("Couldn’t start Claude Code: {e}")))?;
        let said: Value = serde_json::from_slice(&out.stdout).map_err(|_| Fault::new("GONE", "This version of Claude Code can’t be used. Update Claude Code."))?;
        let plan = said["subscriptionType"].as_str().filter(|p| !p.is_empty()).map(Into::into);
        Ok((said["loggedIn"] == true).then_some(Account { plan }))
    }

    /// As it said while it worked, so there are none before its first piece of work.
    fn limits(&self) -> Vec<Limit> {
        let mut limits: Vec<Limit> = lock(&self.limits).values().cloned().collect();
        limits.sort_by_key(|l| l.minutes);
        limits
    }

    /// It says so itself when it starts, before anything is asked.
    fn models(&self) -> Vec<Model> {
        let look = || -> Option<Vec<Model>> {
            let child = self.command(&["-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose", "--no-session-persistence", "--tools", "", "--setting-sources", "", "--strict-mcp-config"]).stderr(Stdio::null()).spawn().ok()?;
            let mut running = Running { child, files: vec![] };
            let (mut input, output) = (running.child.stdin.take()?, running.child.stdout.take()?);
            input.write_all(b"{\"type\":\"control_request\",\"request_id\":\"models\",\"request\":{\"subtype\":\"initialize\"}}\n").ok()?;
            let (to, said) = mpsc::channel();
            thread::spawn(move || {
                let lines = BufReader::new(output).split(b'\n').map_while(Result::ok);
                let found = lines.filter_map(|l| serde_json::from_slice::<Value>(&l).ok()).find(|m| m["type"] == "control_response");
                let _ = to.send(found);
            });
            let said = said.recv_timeout(Duration::from_secs(30)).ok()??;
            Some(models_in(&said["response"]["response"]))
        };
        look().unwrap_or_default()
    }

    /// Claude Code's own sign-in. It opens the browser itself and ends when that is done.
    fn sign_in(&self, how: &str) -> Result<SignIn, Fault> {
        let how = match how { "console" => "--console", "sso" => "--sso", _ => "--claudeai" };
        let mut child = self.command(&["auth", "login", how]).stdout(Stdio::null()).stderr(Stdio::null()).spawn().map_err(|e| Fault::new("GONE", format!("Couldn’t start Claude Code: {e}")))?;
        let (to, done) = mpsc::channel();
        thread::spawn(move || {
            // It reads a code from here when the browser can't tell it. Closing it would end the sign-in.
            let _open = child.stdin.take();
            let end = Instant::now() + Duration::from_secs(1800);
            let ok = loop {
                match child.try_wait() {
                    Ok(Some(status)) => break status.success(),
                    Ok(None) if Instant::now() < end => thread::sleep(Duration::from_millis(300)),
                    _ => { let _ = child.kill(); break false }
                }
            };
            let _ = to.send(if ok { Ok(()) } else { Err(Fault::new("SIGNED_OUT", "Sign-in did not finish.")) });
        });
        Ok((None, done))
    }

    fn ask(&self, question: &Question, hands: Option<&dyn Hands>, note: &dyn Fn(Note), stop: &Stop) -> Result<Value, Fault> {
        let goes = hands.map_or(Goes::Alone, |h| h.goes());
        let known = matches!(goes, Goes::On(_));
        match self.work(question, hands, note, stop, goes) {
            // Claude Code throws old conversations away. Then a new one is told everything.
            Err(why) if known && why.message.contains("No conversation found") => self.work(question, hands, note, stop, Goes::New),
            answer => answer,
        }
    }

    // Each piece of work runs its own program, which ends when that work is stopped.
    fn stop(&self) {}
}

impl Claude {
    fn work(&self, question: &Question, hands: Option<&dyn Hands>, note: &dyn Fn(Note), stop: &Stop, goes: Goes) -> Result<Value, Fault> {
        stop.check()?;
        let (to, heard) = mpsc::channel();
        let name = hex(&random::<8>());
        let rules = self.cwd.join(format!("{name}.txt"));
        write_whole(&rules, question.instructions.as_bytes())?;
        let mut files = vec![rules.clone()];
        let (rules, schema) = (rules.display().to_string(), question.schema.to_string());
        // With no schema it talks: what it said last is the answer, and what it says before that is for the person too.
        let talks = question.schema.is_null();
        let id = match &goes { Goes::On(id) => id.clone(), _ => uuid() };
        let mut args = vec!["-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose", "--include-partial-messages", "--replay-user-messages",
            // Nothing of its own, and nothing of the person's.
            "--tools", "", "--setting-sources", "", "--strict-mcp-config", "--disable-slash-commands", "--no-chrome", "--permission-mode", "dontAsk",
            "--system-prompt-file", &rules, "--effort", question.effort()];
        if !talks {
            args.extend(["--json-schema", &schema]);
        }
        args.extend(match &goes { Goes::Alone => vec!["--no-session-persistence"], Goes::New => vec!["--session-id", &id], Goes::On(_) => vec!["--resume", &id] });
        if !question.pick.model.is_empty() {
            args.extend(["--model", &question.pick.model]);
        }
        let config = self.cwd.join(format!("{name}.json"));
        let config_path = config.display().to_string();
        let mut _bridge = None;
        if let Some(hands) = hands {
            let (calls, called) = mpsc::channel();
            let bridge = Bridge::open(hands.tools(), calls)?;
            write_whole(&config, bridge.config().to_string().as_bytes())?;
            files.push(config);
            args.extend(["--mcp-config", &config_path, "--allowedTools", "mcp__slop"]);
            _bridge = Some(bridge);
            let to = to.clone();
            thread::spawn(move || called.into_iter().try_for_each(|call| to.send(Heard::Call(call))));
        }
        let child = self.command(&args).spawn().map_err(|e| Fault::new("GONE", format!("Couldn’t start Claude Code: {e}")))?;
        let mut running = Running { child, files };
        let (mut input, output, mut complaints) = (running.child.stdin.take().expect("piped"), running.child.stdout.take().expect("piped"), running.child.stderr.take().expect("piped"));
        let errors = Arc::new(Mutex::new(String::new()));
        let kept = errors.clone();
        thread::spawn(move || {
            let mut bytes = vec![];
            let _ = complaints.by_ref().take(4000).read_to_end(&mut bytes);
            *lock(&kept) = String::from_utf8_lossy(&bytes).trim().into();
            let _ = std::io::copy(&mut complaints, &mut std::io::sink());
        });
        thread::spawn(move || {
            for line in BufReader::new(output).split(b'\n').map_while(Result::ok) {
                let Ok(said) = serde_json::from_slice(&line) else { continue };
                if to.send(Heard::Said(said)).is_err() { return }
            }
            let _ = to.send(Heard::Closed);
        });
        let message = |text: &str, images: &[PathBuf]| {
            let mut content = vec![json!({ "type": "text", "text": text })];
            content.extend(images.iter().filter_map(|path| {
                let data = BASE64_STANDARD.encode(fs::read(path).ok()?);
                Some(json!({ "type": "image", "source": { "type": "base64", "media_type": "image/jpeg", "data": data } }))
            }));
            json!({ "type": "user", "message": { "role": "user", "content": content } }).to_string() + "\n"
        };
        let (say, to_say) = mpsc::channel::<String>();
        // Once `say` is gone this closes the input, which tells Claude Code that nothing more is asked.
        thread::spawn(move || to_say.into_iter().try_for_each(|line| input.write_all(line.as_bytes()).and_then(|()| input.flush())));
        let first_words = question.more.as_ref().filter(|_| matches!(goes, Goes::On(_))).unwrap_or(&question.text);
        let _ = say.send(message(first_words, &question.images));
        // How many messages it has not taken in yet. Those that come at the very end start another round.
        let mut waiting = 1;
        let (mut words, mut text, mut begun) = (String::new(), String::new(), false);
        let (mut written, mut told) = (0, Instant::now());
        // What the context held before this answer, and the model that gives it.
        let (mut before, mut used, mut model) = (0, 0, String::new());
        loop {
            stop.check()?;
            if let Some(steer) = hands.and_then(|h| h.heard()) {
                waiting += 1;
                let _ = say.send(message(&steer.text, &steer.images));
            }
            match heard.recv_timeout(LOOK) {
                Ok(Heard::Call(Call { tool, args, to })) => {
                    if talks && !text.trim().is_empty() {
                        note(Note::Said(std::mem::take(&mut text)));
                    }
                    let _ = to.send(hands.map_or(Err("There are no tools here.".into()), |h| h.call(&tool, &args)));
                    written = 0;
                    note(Note::Thinking);
                }
                Ok(Heard::Said(said)) => match said["type"].as_str().unwrap_or("") {
                    "system" if said["subtype"] == "status" && said["status"] == "compacting" => note(Note::Compacting),
                    "system" if said["subtype"] == "compact_boundary" => note(Note::Compacted),
                    "user" if said["isReplay"] == true => {
                        waiting = (waiting - 1).max(0);
                        if let (false, Goes::New, Some(hands)) = (begun, &goes, hands) {
                            hands.began(&id);
                        }
                        begun = true;
                    }
                    "assistant" if talks && said["parent_tool_use_id"].is_null() => {
                        for more in said["message"]["content"].as_array().into_iter().flatten().filter_map(|c| c["text"].as_str()).filter(|t| !t.trim().is_empty()) {
                            let before = std::mem::replace(&mut text, more.into());
                            if !before.trim().is_empty() {
                                note(Note::Said(before));
                            }
                            note(Note::Words(text.clone()));
                            words.clear();
                        }
                    }
                    "stream_event" => {
                        let (event, delta) = (&said["event"], &said["event"]["delta"]);
                        if event["type"] == "message_start" {
                            let usage = &event["message"]["usage"];
                            before = held(usage) - usage["output_tokens"].as_u64().unwrap_or(0);
                            model = event["message"]["model"].as_str().unwrap_or("").into();
                        }
                        let usage = &event["usage"];
                        if event["type"] == "message_delta" && usage.is_object() {
                            used = before + usage["output_tokens"].as_u64().unwrap_or(0);
                            note(Note::Context { used, most: lock(&self.windows).get(&model).copied() });
                        }
                        if event["type"] == "content_block_start" && event["content_block"]["type"] == "thinking" {
                            note(Note::Thinking);
                        }
                        written += ["text", "partial_json"].iter().filter_map(|k| delta[*k].as_str()).map(|t| t.chars().count()).sum::<usize>();
                        if let Some(more) = delta["text"].as_str().filter(|_| talks) {
                            words += more;
                            if told.elapsed() > Duration::from_millis(150) {
                                told = Instant::now();
                                note(Note::Words(words.clone()));
                            }
                        } else if written > 0 && told.elapsed() > Duration::from_millis(400) {
                            told = Instant::now();
                            note(Note::Written(written));
                        }
                    }
                    "rate_limit_event" => if let Some((name, limit)) = limit_in(&said["rate_limit_info"]) { lock(&self.limits).insert(name, limit); },
                    "result" => {
                        for (name, usage) in said["modelUsage"].as_object().into_iter().flatten() {
                            if let Some(most) = usage["contextWindow"].as_u64().filter(|m| *m > 0) {
                                lock(&self.windows).insert(name.clone(), most);
                            }
                        }
                        if let Some(most) = lock(&self.windows).get(&model).copied().filter(|_| used > 0) {
                            note(Note::Context { used, most: Some(most) });
                        }
                        if said["is_error"] == true || said["subtype"] != "success" {
                            return Err(self.failure(&said));
                        }
                        if waiting > 0 {
                            continue;
                        }
                        if talks {
                            return Ok(json!({ "said": said["result"].as_str().filter(|r| !r.trim().is_empty()).unwrap_or(&text) }));
                        }
                        let answer = if said["structured_output"].is_object() { said["structured_output"].clone() } else { serde_json::from_str(said["result"].as_str().unwrap_or("")).unwrap_or_default() };
                        return if answer.is_object() { Ok(answer) } else { Err(Fault::new("UNREADABLE", "Claude gave an answer that isn’t a game.")) };
                    }
                    _ => {}
                },
                Err(RecvTimeoutError::Timeout) => {}
                Ok(Heard::Closed) | Err(RecvTimeoutError::Disconnected) => {
                    thread::sleep(Duration::from_millis(50)); // for its last words
                    let said = lock(&errors).lines().last().map(|l| format!(": {}", first(l, 300))).unwrap_or_default();
                    return Err(Fault::new("GONE", format!("Claude Code closed unexpectedly{said}.")));
                }
            }
        }
    }
}
