//! OpenAI's real Codex, downloaded the way the app does, with a stand-in for the model. It uses no account
//! or plan, but needs the internet: cargo test --test real -- --ignored
use serde_json::{Value, json};
use slop_maker::{ai::Ai, codex::Codex, making::{Answer, Goes, Hands, Note, Question, Steer}, tools, util::{Stop, test_folder}};
use std::{
    fs,
    io::{BufRead, BufReader, Read, Write},
    net::TcpListener,
    sync::{Arc, Mutex},
    thread,
};

/// Answers every question with `{"ok":true}`, and keeps what it was asked. If there is a tool `play`, it uses that first.
fn model() -> (u16, Arc<Mutex<Vec<Value>>>) {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let (port, asked) = (listener.local_addr().unwrap().port(), Arc::new(Mutex::new(vec![])));
    let kept = asked.clone();
    thread::spawn(move || {
        for stream in listener.incoming().flatten() {
            let kept = kept.clone();
            thread::spawn(move || {
                let mut reader = BufReader::new(stream);
                let (mut head, mut length) = (String::new(), 0);
                while reader.read_line(&mut head).unwrap_or(0) > 2 {
                    if let Some(n) = head.lines().last().and_then(|l| l.to_lowercase().strip_prefix("content-length:").map(str::to_string)) {
                        length = n.trim().parse().unwrap();
                    }
                }
                let mut body = vec![0; length];
                reader.read_exact(&mut body).unwrap();
                let (kind, text) = if head.starts_with("POST") {
                    let body: Value = serde_json::from_slice(&body).unwrap();
                    let all = body.to_string();
                    let play = all.contains("Plays the game") && !all.contains("It ran well");
                    let schema = body["text"]["format"]["schema"].clone();
                    // A message that comes in while a tool runs reaches it before the result. It then waits for that, as Codex tells it to.
                    let runs = body["input"].as_array().into_iter().flatten().filter_map(|i| i["output"].as_str()).last().and_then(|o| o.split("Script running with cell ID ").nth(1)).and_then(|o| o.lines().next()).map(str::to_string);
                    kept.lock().unwrap().push(body);
                    // This model writes code that uses the tools.
                    let talks = schema.is_null();
                    let item = if let Some(cell) = runs.as_ref().filter(|_| play) { json!({ "type": "function_call", "id": "w1", "call_id": "w1", "name": "wait", "arguments": json!({ "cell_id": cell }).to_string() }) } else if play { json!({ "type": "custom_tool_call", "id": "c1", "call_id": "c1", "name": "exec", "input": "text(await tools.play({}))" }) } else { json!({ "type": "message", "role": "assistant", "id": "m1", "content": [{ "type": "output_text", "text": if talks { "All done" } else { "{\"ok\":true}" } }] }) };
                    let mut events = vec![
                        json!({ "type": "response.created", "response": { "id": "r1" } }),
                        json!({ "type": "response.output_item.done", "output_index": 0, "item": item }),
                        json!({ "type": "response.completed", "response": { "id": "r1", "usage": { "input_tokens": 1, "output_tokens": 1, "total_tokens": 2 } } }),
                    ];
                    if talks && play && runs.is_none() {
                        events.insert(1, json!({ "type": "response.output_item.done", "output_index": 0, "item": { "type": "message", "role": "assistant", "id": "m0", "phase": "commentary", "content": [{ "type": "output_text", "text": "Let me try it" }] } }));
                        events[2]["output_index"] = 1.into();
                    }
                    ("text/event-stream", events.iter().map(|e| format!("event: {}\ndata: {e}\n\n", e["type"].as_str().unwrap())).collect::<String>())
                } else {
                    ("application/json", r#"{"data":[],"models":[]}"#.into())
                };
                let _ = write!(reader.get_mut(), "HTTP/1.1 200 OK\r\nContent-Type: {kind}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{text}", text.len());
            });
        }
    });
    (port, asked)
}

struct One(std::path::PathBuf);

impl Hands for One {
    fn tools(&self) -> Value {
        json!([{ "name": "play", "description": "Plays the game", "inputSchema": { "type": "object", "properties": {} } }])
    }
    fn call(&self, tool: &str, _: &Value) -> Result<Answer, String> {
        assert_eq!(tool, "play");
        Ok(Answer { text: "It ran well".into(), pictures: vec![self.0.clone()] })
    }
    fn picture(&self, _: &[u8]) {}
}

/// Keeps the name of its conversation, and has something to say once the game was played.
#[derive(Default)]
struct Talker {
    id: Mutex<Option<String>>,
    said: Mutex<Option<&'static str>>,
    unheard: Mutex<usize>,
}

impl Hands for Talker {
    fn tools(&self) -> Value {
        One("".into()).tools()
    }
    fn call(&self, _: &str, _: &Value) -> Result<Answer, String> {
        *self.said.lock().unwrap() = Some("Make it STORMY");
        Ok("It ran well".to_string().into())
    }
    fn picture(&self, _: &[u8]) {}
    fn goes(&self) -> Goes {
        self.id.lock().unwrap().clone().map_or(Goes::New, Goes::On)
    }
    fn began(&self, id: &str) {
        *self.id.lock().unwrap() = Some(id.into());
    }
    fn heard(&self) -> Option<Steer> {
        self.said.lock().unwrap().take().map(|text| Steer { text: text.into(), ..Default::default() })
    }
    fn unheard(&self, _: Steer) {
        *self.unheard.lock().unwrap() += 1;
    }
}

/// A conversation goes on, takes in what is said while it works, and starts again when it was thrown away.
fn talks(ai: &dyn Ai, asked: &Mutex<Vec<Value>>, effort: &'static str) {
    let (hands, notes) = (Talker::default(), Mutex::new(vec![]));
    let question = Question { instructions: "Only these rules.".into(), text: "EVERYTHING about the game".into(), more: Some("ONLY THE NEWS".into()), effort, ..Default::default() };
    let ask = || ai.ask(&question, Some(&hands), &|note| if let Note::Said(text) = note { notes.lock().unwrap().push(text) }, &Stop::default()).unwrap();
    let last = || asked.lock().unwrap().last().unwrap().to_string();
    assert_eq!(ask(), json!({ "said": "All done" }));
    assert_eq!(*notes.lock().unwrap(), ["Let me try it"]);
    assert!(last().contains("Make it STORMY") && last().contains("EVERYTHING") && *hands.unheard.lock().unwrap() == 0);
    let first = hands.id.lock().unwrap().clone();
    assert!(first.is_some());
    assert_eq!(ask(), json!({ "said": "All done" }));
    assert!(last().contains("Make it STORMY") && last().contains("ONLY THE NEWS") && last().contains("Only these rules."), "it remembers");
    assert_eq!(*hands.id.lock().unwrap(), first);
    *hands.id.lock().unwrap() = Some("01900000-0000-7000-8000-000000000000".into());
    assert_eq!(ask(), json!({ "said": "All done" }));
    assert!(last().contains("EVERYTHING") && !last().contains("ONLY THE NEWS"), "a new one is told everything");
}

#[test]
#[ignore = "downloads Codex"]
fn the_real_codex_answers_with_none_of_the_persons_tools() {
    let dir = test_folder();
    let (own, home, work) = (dir.join("codex"), dir.join("home"), dir.join("work"));
    fs::create_dir_all(&home).unwrap();
    fs::create_dir_all(&work).unwrap();
    tools::download(&own, &|_| {}, &Stop::default()).unwrap();
    let version = fs::read_dir(&own).unwrap().flatten().next().unwrap().path();
    let tool = tools::Tool { program: version.join("bin").join(if cfg!(windows) { "codex.exe" } else { "codex" }), before: vec![] };
    // Safe here: this is the only test in the file.
    unsafe { std::env::set_var("CODEX_HOME", &home) };
    assert_eq!(Codex::new(tool.clone(), work.clone()).account(), Ok(None), "a new Codex is signed out");
    let (port, asked) = model();
    let config = format!("model=\"gpt-6.3-astra\"\nmodel_provider=\"mock\"\n[model_providers.mock]\nname=\"mock\"\nbase_url=\"http://127.0.0.1:{port}/v1\"\nwire_api=\"responses\"\nsupports_websockets=false\n[mcp_servers.mine]\ncommand=\"no-such-program\"\n");
    fs::write(home.join("config.toml"), config).unwrap();
    let codex = Codex::new(tool, work);
    assert!(codex.account().unwrap().is_some());
    let schema = json!({ "type": "object", "properties": { "ok": { "type": "boolean" } }, "required": ["ok"], "additionalProperties": false });
    let question = Question { instructions: "Only these rules.".into(), text: "Hello".into(), schema: schema.clone(), effort: "low", ..Default::default() };
    assert_eq!(codex.ask(&question, None, &|_| {}, &Stop::default()).unwrap(), json!({ "ok": true }));
    let first = asked.lock().unwrap().len();
    assert_eq!(codex.ask(&question, Some(&One(dir.join("seen.jpg"))), &|_| {}, &Stop::default()).unwrap(), json!({ "ok": true }));
    talks(&codex, &asked, "persistent");
    let asked = asked.lock().unwrap();
    assert!(asked.last().unwrap().to_string().contains("You are now in persistent mode"));
    let last = asked[first + 1].to_string();
    assert!(asked.len() > first && last.contains("It ran well") && last.contains("seen.jpg"), "it uses the app's tools");
    assert!(!asked[first].to_string().contains("### `exec_command"), "still no shell");
    assert_eq!(asked[0]["text"]["format"]["schema"], schema);
    let sent = asked[0].to_string();
    assert!(sent.contains("Only these rules."));
    // What it could use to touch this computer or the web is not offered.
    for name in ["exec_command", "shell_command", "web_search", "view_image", "mcp__mine"] {
        assert!(!sent.contains(&format!("### `{name}")) && !sent.contains(&format!("\"name\":\"{name}")), "{name} is on");
    }
    codex.stop();
    let _ = fs::remove_dir_all(dir);
}
