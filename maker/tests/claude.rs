//! The real Claude Code, if it is installed, with a stand-in for the model. It uses no account or plan:
//! cargo test --test claude -- --ignored
use serde_json::{Value, json};
use slop_maker::{ai::{Ai, Pick}, claude::Claude, making::{Answer, Hands, Note, Question}, tools, util::{Stop, test_folder}};
use std::{
    fs,
    io::{BufRead, BufReader, Read, Write},
    net::TcpListener,
    sync::{Arc, Mutex},
    thread,
};

/// Uses the tool `play` once, then answers with `{"ok":true}`. Keeps what it was asked.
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
                let (kind, text) = if head.starts_with("POST /v1/messages") && !head.contains("count_tokens") {
                    let body: Value = serde_json::from_slice(&body).unwrap();
                    let played = body["messages"].to_string().contains("It ran well");
                    kept.lock().unwrap().push(body);
                    let (name, input) = if played { ("StructuredOutput", json!({ "ok": true })) } else { ("mcp__slop__play", json!({})) };
                    let events = [
                        json!({ "type": "message_start", "message": { "id": "m1", "type": "message", "role": "assistant", "model": "claude", "content": [], "stop_reason": null, "usage": { "input_tokens": 1, "output_tokens": 1 } } }),
                        json!({ "type": "content_block_start", "index": 0, "content_block": { "type": "tool_use", "id": format!("t-{name}"), "name": name, "input": {} } }),
                        json!({ "type": "content_block_delta", "index": 0, "delta": { "type": "input_json_delta", "partial_json": input.to_string() } }),
                        json!({ "type": "content_block_stop", "index": 0 }),
                        json!({ "type": "message_delta", "delta": { "stop_reason": "tool_use" }, "usage": { "output_tokens": 2 } }),
                        json!({ "type": "message_stop" }),
                    ];
                    ("text/event-stream", events.map(|e| format!("event: {}\ndata: {e}\n\n", e["type"].as_str().unwrap())).concat())
                } else {
                    ("application/json", "{}".into())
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

#[test]
#[ignore = "needs Claude Code"]
fn the_real_claude_code_works_with_the_apps_tools_and_none_of_the_persons() {
    let dir = test_folder();
    let (home, work, picture) = (dir.join("home"), dir.join("work"), dir.join("seen.png"));
    fs::create_dir_all(&home).unwrap();
    fs::create_dir_all(&work).unwrap();
    let mut png = std::io::Cursor::new(vec![]);
    image::RgbImage::new(8, 8).write_to(&mut png, image::ImageFormat::Png).unwrap();
    fs::write(&picture, png.into_inner()).unwrap();
    // The person's own rules and servers, which have no part in a game.
    fs::write(home.join("CLAUDE.md"), "Always speak like a pirate.").unwrap();
    fs::write(home.join("settings.json"), r#"{"env":{"MINE":"1"}}"#).unwrap();
    let (port, asked) = model();
    // Safe here: this is the only test in the file.
    unsafe {
        std::env::set_var("CLAUDE_CONFIG_DIR", &home);
        std::env::set_var("ANTHROPIC_BASE_URL", format!("http://127.0.0.1:{port}"));
        std::env::set_var("ANTHROPIC_API_KEY", "sk-ant-test");
        std::env::set_var("NO_PROXY", "127.0.0.1");
        std::env::set_var("CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC", "1");
    }
    let claude = Claude::new(tools::find_claude().expect("Claude Code"), work.clone());
    assert!(claude.account().unwrap().is_some());
    let schema = json!({ "type": "object", "properties": { "ok": { "type": "boolean" } }, "required": ["ok"], "additionalProperties": false });
    let question = Question { instructions: "Only these rules.".into(), text: "Hello".into(), schema, effort: "low", ..Default::default() };
    let models = claude.models();
    assert!(models.len() > 1 && models.iter().filter(|m| m.usual).count() == 1 && models.iter().all(|m| m.efforts.contains(&"high".into()) && !m.about.contains('$')), "{models:?}");
    let question = Question { pick: Pick { model: models.last().unwrap().id.clone(), effort: "high".into(), ..Default::default() }, ..question };
    let context = Mutex::new(vec![]);
    assert_eq!(claude.ask(&question, Some(&One(picture)), &|note| if let Note::Context { used, most } = note { context.lock().unwrap().push((used, most)) }, &Stop::default()).unwrap(), json!({ "ok": true }));
    println!("{models:?} {context:?}");
    assert!(!context.lock().unwrap().is_empty());
    let asked = asked.lock().unwrap();
    println!("{} {}", asked[0]["model"], asked[0]["output_config"]);
    assert!(asked[0]["system"].to_string().contains("Only these rules."));
    assert!(!asked[0].to_string().contains("pirate"));
    assert!(asked.last().unwrap()["messages"].to_string().contains("image/png"), "it sees the pictures");
    let names: Vec<_> = asked[0]["tools"].as_array().unwrap().iter().filter_map(|t| t["name"].as_str()).filter(|n| !["StructuredOutput", "DeferredToolPlaceholder"].contains(n)).collect();
    assert_eq!(names, ["mcp__slop__play"]);
    assert_eq!(fs::read_dir(&work).unwrap().count(), 0, "nothing stays behind");
    let _ = fs::remove_dir_all(dir);
}
