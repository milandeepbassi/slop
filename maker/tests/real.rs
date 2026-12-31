//! OpenAI's real Codex, downloaded the way the app does, with a stand-in for the model. It uses no account
//! or plan, but needs the internet: cargo test --test real -- --ignored
use serde_json::{Value, json};
use slop_maker::{ai::Ai, codex::Codex, making::Question, tools, util::{Stop, test_folder}};
use std::{
    fs,
    io::{BufRead, BufReader, Read, Write},
    net::TcpListener,
    sync::{Arc, Mutex},
    thread,
};

/// Answers every question with `{"ok":true}`, and keeps what it was asked.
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
                    kept.lock().unwrap().push(serde_json::from_slice(&body).unwrap());
                    let item = json!({ "type": "message", "role": "assistant", "id": "m1", "content": [{ "type": "output_text", "text": "{\"ok\":true}" }] });
                    let events = [
                        json!({ "type": "response.created", "response": { "id": "r1" } }),
                        json!({ "type": "response.output_item.done", "output_index": 0, "item": item }),
                        json!({ "type": "response.completed", "response": { "id": "r1", "usage": { "input_tokens": 1, "output_tokens": 1, "total_tokens": 2 } } }),
                    ];
                    ("text/event-stream", events.map(|e| format!("event: {}\ndata: {e}\n\n", e["type"].as_str().unwrap())).concat())
                } else {
                    ("application/json", r#"{"data":[],"models":[]}"#.into())
                };
                let _ = write!(reader.get_mut(), "HTTP/1.1 200 OK\r\nContent-Type: {kind}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{text}", text.len());
            });
        }
    });
    (port, asked)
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
    let question = Question { instructions: "Only these rules.".into(), text: "Hello".into(), schema: schema.clone(), effort: "low", images: vec![] };
    assert_eq!(codex.ask(&question, None, &|_| {}, &Stop::default()).unwrap(), json!({ "ok": true }));
    let asked = asked.lock().unwrap();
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
