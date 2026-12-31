//! Lets Claude Code use the app's tools: a small MCP server on this computer, for one piece of work. Only
//! who knows its key can use it, and nothing outside this computer can reach it.
use crate::{making::Answer, util::{hex, random}};
use base64::{Engine, prelude::BASE64_STANDARD};
use serde_json::{Value, json};
use std::{
    io::{BufRead, BufReader, Read, Write},
    net::{Shutdown, TcpListener, TcpStream},
    sync::{
        Arc,
        atomic::{AtomicBool, Ordering},
        mpsc::{self, Sender},
    },
    thread,
};

const MOST: usize = 4 << 20;

/// A tool to use, what it is given, and where its answer goes.
pub struct Call {
    pub tool: String,
    pub args: Value,
    pub to: Sender<Result<Answer, String>>,
}

pub struct Bridge {
    port: u16,
    key: String,
    over: Arc<AtomicBool>,
}

impl Bridge {
    pub fn open(tools: Value, calls: Sender<Call>) -> std::io::Result<Self> {
        let listener = TcpListener::bind("127.0.0.1:0")?;
        let bridge = Self { port: listener.local_addr()?.port(), key: hex(&random::<24>()), over: Arc::default() };
        let (key, over, tools) = (format!("Bearer {}", bridge.key), bridge.over.clone(), Arc::new(tools));
        thread::spawn(move || {
            for stream in listener.incoming() {
                if over.load(Ordering::SeqCst) { break }
                let Ok(stream) = stream else { continue };
                let (key, tools, calls) = (key.clone(), tools.clone(), calls.clone());
                thread::spawn(move || serve(stream, &key, &tools, &calls));
            }
        });
        Ok(bridge)
    }

    /// What Claude Code needs to find it.
    pub fn config(&self) -> Value {
        json!({ "mcpServers": { "slop": { "type": "http", "url": format!("http://127.0.0.1:{}/mcp", self.port), "headers": { "Authorization": format!("Bearer {}", self.key) } } } })
    }
}

impl Drop for Bridge {
    fn drop(&mut self) {
        self.over.store(true, Ordering::SeqCst);
        // Wakes the thread that listens, so it ends.
        let _ = TcpStream::connect(("127.0.0.1", self.port));
    }
}

fn serve(stream: TcpStream, key: &str, tools: &Value, calls: &Sender<Call>) {
    let mut reader = BufReader::new(stream);
    loop {
        let (mut length, mut known, mut first) = (0, false, String::new());
        if reader.by_ref().take(8192).read_line(&mut first).unwrap_or(0) == 0 { return }
        loop {
            let mut line = String::new();
            if reader.by_ref().take(16384).read_line(&mut line).unwrap_or(0) == 0 { return }
            let Some((name, value)) = line.trim_end().split_once(':') else { break };
            match name.to_ascii_lowercase().as_str() {
                "content-length" => length = value.trim().parse().unwrap_or(MOST + 1),
                "authorization" => known = value.trim() == key,
                _ => {}
            }
        }
        if length > MOST { return }
        let mut body = vec![0; length];
        if reader.read_exact(&mut body).is_err() { return }
        let (status, said) = if !known {
            ("401 Unauthorized", None)
        } else if !first.starts_with("POST ") {
            ("405 Method Not Allowed", None)
        } else {
            match serde_json::from_slice::<Value>(&body) {
                Ok(message) if message["id"].is_null() => ("202 Accepted", None),
                Ok(message) => ("200 OK", Some(reply(&message, tools, calls))),
                Err(_) => ("400 Bad Request", None),
            }
        };
        let text = said.map(|s| s.to_string()).unwrap_or_default();
        if write!(reader.get_mut(), "HTTP/1.1 {status}\r\nContent-Type: application/json\r\nContent-Length: {}\r\n\r\n{text}", text.len()).is_err() { return }
        if !known {
            let _ = reader.get_mut().shutdown(Shutdown::Both);
            return;
        }
    }
}

fn reply(message: &Value, tools: &Value, calls: &Sender<Call>) -> Value {
    let params = &message["params"];
    let result = match message["method"].as_str().unwrap_or("") {
        "initialize" => json!({ "protocolVersion": params["protocolVersion"], "capabilities": { "tools": {} }, "serverInfo": { "name": "slop-maker", "version": "1" } }),
        "ping" => json!({}),
        "tools/list" => json!({ "tools": tools }),
        "tools/call" => {
            let (to, answer) = mpsc::channel();
            let sent = calls.send(Call { tool: params["name"].as_str().unwrap_or("").into(), args: params["arguments"].clone(), to });
            let said = sent.ok().and_then(|()| answer.recv().ok()).unwrap_or(Err("Slop Maker stopped this work.".into()));
            let (error, answer) = match said { Ok(answer) => (false, answer), Err(why) => (true, Answer::from(why)) };
            let mut content = vec![json!({ "type": "text", "text": answer.text })];
            content.extend(answer.pictures.iter().filter_map(|path| {
                let bytes = std::fs::read(path).ok()?;
                let kind = match bytes[..] { [0x89, b'P', ..] => "image/png", [0xff, 0xd8, ..] => "image/jpeg", _ => "image/webp" };
                Some(json!({ "type": "image", "mimeType": kind, "data": BASE64_STANDARD.encode(&bytes) }))
            }));
            json!({ "content": content, "isError": error })
        }
        _ => return json!({ "jsonrpc": "2.0", "id": message["id"], "error": { "code": -32601, "message": "Unknown method" } }),
    };
    json!({ "jsonrpc": "2.0", "id": message["id"], "result": result })
}
