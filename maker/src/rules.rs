//! Slop's own rules for games: what the AI is told, and what code may do. They are the site's files,
//! `server/gen`, run by a small JavaScript engine inside the app, so the two always agree.
use crate::util::Fault;
use rquickjs::{
    CatchResultExt, Context, Function, Module, Runtime,
    loader::{BuiltinLoader, BuiltinResolver},
};
use serde_json::{Value, json};
use std::thread;

macro_rules! site {
    ($($name:literal),+) => { [$((concat!("server/gen/", $name), include_str!(concat!("../../server/gen/", $name)))),+] };
}
const FILES: [(&str, &str); 7] = site!("craft.mjs", "edits.mjs", "acorn.mjs", "vector.mjs", "three-names.mjs", "examples.mjs", "players.mjs");

fn run(name: &str, input: &str) -> Result<String, String> {
    let (mut names, mut loader) = (BuiltinResolver::default(), BuiltinLoader::default());
    for (name, text) in FILES {
        names.add_module(name);
        loader.add_module(name, text);
    }
    let runtime = Runtime::new().map_err(|e| e.to_string())?;
    runtime.set_max_stack_size(12 << 20);
    runtime.set_loader(names, loader);
    let context = Context::full(&runtime).map_err(|e| e.to_string())?;
    context.with(|js| {
        let work = || {
            Module::evaluate(js.clone(), "maker/rules/rules.mjs", include_str!("../rules/rules.mjs"))?.finish::<()>()?;
            js.globals().get::<_, Function>("answer")?.call::<_, String>((name, input))
        };
        work().catch(&js).map_err(|e| e.to_string())
    })
}

/// Reading a long game goes deep, so this has a thread with room for it.
fn call(name: &'static str, input: Value) -> Result<Value, Fault> {
    let work = thread::Builder::new().stack_size(16 << 20).spawn(move || run(name, &input.to_string()));
    let said = work.map_err(|e| e.to_string()).and_then(|t| t.join().unwrap_or_else(|_| Err("it stopped".into())));
    said.and_then(|text| serde_json::from_str(&text).map_err(|e| e.to_string())).map_err(|why| Fault::new("FAILED", format!("Slop’s rules could not be read: {why}")))
}

/// How long a game may be (`most`), and the instructions and answer format for changing one.
pub fn facts() -> Result<Value, Fault> {
    call("facts", json!({}))
}

/// The instructions and answer format for a first version.
pub fn first(idea: &str) -> Result<Value, Fault> {
    call("first", json!({ "idea": idea }))
}

/// Puts a reply on top of the current source, if there is one, and checks the result.
/// Gives `source`, and either `recipe` or `problem`.
pub fn check(source: Option<&Value>, reply: &Value) -> Result<Value, Fault> {
    call("check", json!({ "source": source, "reply": reply }))
}

/// A game as Slop stores it, turned back into what the AI goes on from. Without `recipe` it can't be.
pub fn open(recipe: &Value) -> Result<Value, Fault> {
    call("open", json!({ "recipe": recipe }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn slops_own_rules_run_here() {
        let facts = facts().unwrap();
        assert_eq!(facts["most"], 60_000);
        assert!(facts["change"]["schema"]["properties"]["edits"].is_object());
        assert!(first("a tarot reading").unwrap()["instructions"].as_str().unwrap().len() > 1000);
        let open = open(&json!({ "layout": "old" })).unwrap();
        assert!(open["recipe"].is_null());
        let bad = check(None, &json!({ "title": "x", "code": "return {" })).unwrap();
        assert!(bad["problem"].as_str().is_some() && bad["recipe"].is_null(), "{bad}");
    }
}
