//! Builds a game in steps. Each step asks for one change, checks the code the way Slop does, plays the
//! result and sends what went wrong back. A step that ends up broken is thrown away, so there is always
//! a last working version.
use crate::{
    ai::{PERSISTENT, Pick, Who},
    games::{Game, Held, Plan, Problem, Talk, Version, Wish},
    given,
    project::{self, Project},
    rules,
    util::{Fault, Stop, first, hex, lock, now_millis},
};
use serde::Deserialize;
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::{
    collections::HashSet,
    path::{Path, PathBuf},
};

const MAX_FIXES: usize = 3;
const MAX_VERSIONS: usize = 30;
const DIRECT: &str = "\nAnswer straight away with the JSON object. Use no tools and ask no questions.";

/// How many pictures of its tests a game keeps.
const MOST_SEEN: usize = 120;

/// One question for the AI. The answer is JSON that fits `schema`, or with none, `{"said": its own words}`.
#[derive(Clone, Debug, Default)]
pub struct Question {
    pub instructions: String,
    pub text: String,
    /// What to say instead of `text` in a conversation that already knows the game.
    pub more: Option<String>,
    pub images: Vec<PathBuf>,
    pub schema: Value,
    /// What the work needs, unless the person chose for themselves.
    pub effort: &'static str,
    pub pick: Pick,
}

impl Question {
    pub fn effort(&self) -> &str {
        // One answer without tools has nothing to go on with.
        if self.pick.effort.is_empty() || self.pick.effort == PERSISTENT && self.more.is_none() { self.effort } else { &self.pick.effort }
    }
}

/// What is happening, for the person watching.
#[derive(Clone, Debug, PartialEq)]
pub enum Note {
    Thinking,
    /// What it is thinking about, in a few words of its own.
    Thought(String),
    /// How many characters it has written.
    Written(usize),
    /// What it is saying right now, from the start.
    Words(String),
    /// Something it said on the way, before it went on.
    Said(String),
    Testing,
    /// How much its conversation holds, and how much it can.
    Context { used: u64, most: Option<u64> },
    /// The conversation got long, so the AI sums it up and goes on with that.
    Compacting,
    Compacted,
    /// Which file or picture it is working on.
    Doing(String),
}

/// How a test play went.
#[derive(Clone, Debug, Default)]
pub struct Tested {
    /// 3 for a clean run, 1 if errors were skipped, and 0 if the game stopped or showed nothing.
    pub score: u8,
    pub report: String,
    pub shots: Vec<PathBuf>,
    /// For a full game: its cover and a strip of moving pictures, by the names they are kept under.
    pub pictures: Vec<(&'static str, Vec<u8>)>,
}

/// What a tool gives back.
#[derive(Clone, Debug, Default)]
pub struct Answer {
    pub text: String,
    /// For the AI to look at.
    pub pictures: Vec<PathBuf>,
}

impl From<String> for Answer {
    fn from(text: String) -> Self {
        Self { text, pictures: vec![] }
    }
}

/// Which conversation a piece of work belongs to.
pub enum Goes {
    /// One of its own, which is forgotten afterwards.
    Alone,
    /// A new one, to be kept.
    New,
    On(String),
}

/// What the person says while the AI works.
#[derive(Clone, Debug, Default)]
pub struct Steer {
    pub text: String,
    pub images: Vec<PathBuf>,
    pub wish: Wish,
}

/// What an AI can do while it works on a full game.
pub trait Hands {
    /// The tools as MCP describes them.
    fn tools(&self) -> Value;
    fn call(&self, tool: &str, args: &Value) -> Result<Answer, String>;
    /// The AI made a picture.
    fn picture(&self, bytes: &[u8]);
    fn goes(&self) -> Goes {
        Goes::Alone
    }
    /// The name of a new conversation.
    fn began(&self, _: &str) {}
    fn heard(&self) -> Option<Steer> {
        None
    }
    /// It came too late for the work that was going on.
    fn unheard(&self, _: Steer) {}
}

/// Adds a few words for the person to what the AI must answer. They are not part of the game.
fn with_said(mut schema: Value) -> Value {
    schema["properties"]["said"] = json!({ "type": "string", "description": "One to three short sentences to the player who asked: what is new in the game, and what to try. Plain words, nothing about code." });
    if let Some(required) = schema["required"].as_array_mut() {
        required.push("said".into());
    }
    schema
}

/// A choice the AI makes besides its answer.
fn with(mut schema: Value, name: &str, about: Value) -> Value {
    schema["properties"][name] = about;
    if let Some(required) = schema["required"].as_array_mut() {
        required.push(name.into());
    }
    schema
}

fn take(reply: &mut Value, name: &str) -> Value {
    reply.as_object_mut().and_then(|r| r.shift_remove(name)).unwrap_or_default()
}

/// What kind of game it will be.
#[derive(Deserialize)]
struct Decision {
    size: String,
    screens: String,
    #[serde(default)]
    shape: String,
    said: String,
}

/// What an AI that builds a full game is told about its shape.
fn shaped(shape: &str) -> &'static str {
    if shape == "portrait" {
        "It is a portrait game: design every screen for an upright window, about 9 by 16 and from 360 by 640 up. In a wide window, keep the play area upright in the middle at full height, with a calm background beside it. The play tool shows it in an upright window."
    } else {
        "It is a horizontal game: design it for a wide window, about 16 by 9."
    }
}

fn take_said(reply: &mut Value) -> Option<String> {
    let said = reply.as_object_mut()?.shift_remove("said")?;
    said.as_str().map(|s| first(s.trim(), 600).to_string()).filter(|s| !s.is_empty())
}

/// What building needs from the rest of the app.
pub trait Kit {
    fn ask(&self, question: &Question, hands: Option<&dyn Hands>, stop: &Stop) -> Result<Value, Fault>;
    /// Plays a game from the feed. For a full one, `root` is its folder and `recipe` holds the steps to take.
    fn play(&self, recipe: &Value, root: Option<&Path>, stop: &Stop) -> Result<Tested, Fault>;
    fn project(&self) -> Result<Project, Fault>;
    /// The other AI, if the person has connected it too and it can be used now.
    fn partner(&self) -> Option<Who> {
        None
    }
    fn ask_partner(&self, _: Who, _: &Question, _: &dyn Hands, _: &Stop) -> Result<Value, Fault> {
        Err(Fault::new("FAILED", "There is no other AI here."))
    }
    fn change(&self, change: &mut dyn FnMut(&mut Game)) -> Result<(), Fault>;
    fn note(&self, note: Note);
}

/// What came of a piece of work on a full game.
enum Worked {
    Made(Box<Version>, Option<String>),
    /// Nothing was left to keep: a question was answered, or the player has the version already.
    Said(Option<String>),
    Nothing,
}

fn no_first() -> Fault {
    Fault::new("NO_GAME", "The first version doesn’t work yet. Its files are kept, so trying again goes on from there.")
}

struct Making<'a> {
    kit: &'a dyn Kit,
    stop: &'a Stop,
    game: &'a Held,
    idea: String,
    facts: Value,
}

/// Works until the game is ready, someone stops it, or it cannot go on. The game says which.
pub fn build(game: &Held, kit: &dyn Kit, stop: &Stop) -> Result<(), Fault> {
    kit.change(&mut |g| (g.state, g.problem, g.waits) = ("working".into(), None, false))?;
    let work = || {
        let idea = lock(game).idea.clone();
        Making { kit, stop, game, idea, facts: rules::facts()? }.all()
    };
    match work() {
        Ok(()) => kit.change(&mut |g| {
            g.state = "ready".into();
            g.say("done", "Your game is ready to play.");
        }),
        Err(fault) => {
            let stopped = stop.check().is_err() || fault.code == "STOPPED";
            kit.change(&mut |g| {
                // Someone who stops their own request has nothing left to continue.
                g.state = if stopped && !g.unfinished() { "ready" } else { "paused" }.into();
                g.problem = (!stopped).then(|| Problem { code: fault.code.clone(), message: fault.message.clone(), until: fault.until });
                if stopped { g.say("stopped", "Stopped.") } else { g.say("problem", fault.message.clone()) }
            })
        }
    }
}

/// The hands of an AI that works on a full game.
struct Worker<'a> {
    making: &'a Making<'a>,
    project: &'a Project,
    /// The other AI, which can be asked for help. One that helps can't pass its work on again.
    partner: Option<Who>,
    /// Whether it leads the game, and so has the game's own conversation.
    leads: bool,
}

/// The tools only the AI that leads has.
fn leading() -> [Value; 2] {
    let mut about: Value = serde_json::from_str(include_str!("../rules/full.json")).expect("valid JSON");
    about = with(about, "screens", json!({ "type": "string", "enum": ["desktop", "both"], "description": "Where it is meant to be played: desktop for computers only, both for phones too. Keep it as it is unless the player asks" }));
    about["properties"]["shape"] = json!({ "type": "string", "enum": ["portrait", "horizontal"], "description": "Leave this out, unless the player asks for the other shape: portrait is upright, horizontal is wide. Then set it first, and lay every screen out again for it" });
    [json!({ "name": "describe_game", "description": "Sets what the game is called and how its page describes it. Needed once, before the first version, and again when something in it is no longer right.", "inputSchema": about }),
        json!({ "name": "share_version", "description": "Tests the game as it is now and, if it works, gives it to the player as a new version to play while you go on. Says how the test went.",
            "inputSchema": { "type": "object", "properties": { "said": { "type": "string", "description": "One to three short sentences to the player: what is new, and what to try. Plain words, nothing about code" } }, "required": ["said"], "additionalProperties": false } })]
}

/// Changes when the AI would have to be told about other tools.
fn print() -> String {
    hex(&Sha256::digest(json!([project::tools(), leading()]).to_string().as_bytes()))[..16].into()
}

/// What the AI did with a tool, in a few words, and the change itself.
fn deed(tool: &str, args: &Value, text: &str) -> Option<(String, Option<String>)> {
    let word = |name: &str| first(args[name].as_str().unwrap_or(""), 120);
    let lines = |mark: &str, name: &str| args[name].as_str().unwrap_or("").lines().take(40).map(|l| format!("{mark} {}", first(l, 200))).collect::<Vec<_>>().join("\n");
    Some(match tool {
        "list_files" => ("Looked through the files".into(), None),
        "read_file" => (format!("Read {}", word("path")), None),
        "search_files" => (format!("Searched for “{}”", first(word("text"), 60)), None),
        "write_file" => (format!("Wrote {}{}", word("path"), text.rsplit_once(", ").map(|(_, n)| format!(", {}", n.trim_end_matches('.'))).unwrap_or_default()), Some(lines("+", "text"))),
        "edit_file" => (format!("Changed {}", word("path")), Some(format!("{}\n{}", lines("-", "find"), lines("+", "replace")))),
        "move_file" => (format!("Moved {} to {}", word("from"), word("to")), None),
        "delete_file" => (format!("Deleted {}", word("path")), None),
        "look_at" => (format!("Looked at {}", word("path")), None),
        "place_picture" => (format!("Put a picture in {}", word("to")), None),
        _ => return None,
    })
}

impl Worker<'_> {
    /// Has the other AI do a piece of the work, in the same folder and with the same tools.
    fn delegate(&self, partner: Who, args: &Value) -> Result<Answer, String> {
        let task = args["task"].as_str().map(str::trim).filter(|t| !t.is_empty()).ok_or("task is missing.")?;
        let (making, name) = (self.making, partner.name());
        let _ = making.say("work", &format!("Asked {name}: {}", first(task.lines().next().unwrap_or(""), 160)));
        let question = Question {
            instructions: format!("{}{}", include_str!("../rules/full.md"), include_str!("../rules/helper.md")),
            text: format!("The idea of the game:\n{}\n\nWhat you are asked to do:\n{task}", json!(making.idea)),
            images: vec![],
            schema: json!({ "type": "object", "properties": { "report": { "type": "string", "description": "What you did or found, for the one who asked, in at most 600 words" } }, "required": ["report"], "additionalProperties": false }),
            effort: "medium",
            ..Default::default()
        };
        let answer = making.kit.ask_partner(partner, &question, &Worker { making, project: self.project, partner: None, leads: false }, making.stop).map_err(|why| format!("{name} can’t help now: {} Do it yourself.", why.message))?;
        let _ = making.say("work", &format!("{name} answered"));
        Ok(first(answer["report"].as_str().unwrap_or("It gave no report."), 8000).to_string().into())
    }
}

impl Hands for Worker<'_> {
    fn tools(&self) -> Value {
        let mut tools = project::tools();
        if let (true, Some(list)) = (self.leads, tools.as_array_mut()) {
            list.extend(leading());
        }
        if let (Some(partner), Some(list)) = (self.partner, tools.as_array_mut()) {
            let extra = if partner == Who::ChatGpt { " It can also make pictures, which then appear in new/." } else { "" };
            list.push(json!({ "name": "delegate", "description": format!("Asks {}, another AI, to do a piece of work in this folder with the same tools, waits for it, and gives its report.{extra}", partner.name()),
                "inputSchema": { "type": "object", "properties": { "task": { "type": "string", "description": "Everything it needs to know: what to do, which files matter, and what to report. It has not seen this conversation" } }, "required": ["task"], "additionalProperties": false } }));
        }
        tools
    }

    fn call(&self, tool: &str, args: &Value) -> Result<Answer, String> {
        let kit = self.making.kit;
        if let ("delegate", Some(partner)) = (tool, self.partner) {
            return self.delegate(partner, args);
        }
        if self.leads && tool == "describe_game" {
            return self.describe(args);
        }
        if self.leads && tool == "share_version" {
            return self.making.share(self.project, args).map_err(|f| f.message);
        }
        if tool != "play" {
            if let Some(path) = ["path", "to"].iter().find_map(|n| args[*n].as_str()) {
                kit.note(Note::Doing(format!("{} {}", if tool == "read_file" { "Reading" } else { "Working on" }, first(path, 80))));
            }
            let text = self.project.call(tool, args)?;
            if let Some((what, more)) = deed(tool, args, &text) {
                let _ = kit.change(&mut |g| g.did(&what, more.clone()));
            }
            let pictures = if tool == "look_at" { vec![self.project.root().join(&text)] } else { vec![] };
            return Ok(Answer { text, pictures });
        }
        kit.note(Note::Testing);
        let steps = json!({ "full": true, "steps": args["steps"] });
        let Tested { score, report, shots, .. } = kit.play(&steps, Some(self.project.root()), self.making.stop).map_err(|f| f.message)?;
        let _ = self.making.played(if score >= 3 { "Tried it out: no problems" } else { "Tried it out and found problems" }, &shots);
        let size = self.project.problem().map(|p| format!("\n{p}")).unwrap_or_default();
        Ok(Answer { text: format!("{report}{size}\n{}", if shots.is_empty() { "No pictures." } else { "The pictures are in order." }), pictures: shots })
    }

    fn picture(&self, bytes: &[u8]) {
        if let Ok(name) = self.project.add_picture(bytes) {
            let _ = self.making.say("work", "Made a picture");
            self.making.kit.note(Note::Doing(format!("Made {name}")));
        }
    }

    fn goes(&self) -> Goes {
        if !self.leads {
            return Goes::Alone;
        }
        let g = lock(self.making.game);
        g.talk.as_ref().filter(|t| t.lead == Who::from(&g.pick.lead).id() && t.tools == print()).map_or(Goes::New, |t| Goes::On(t.id.clone()))
    }

    fn began(&self, id: &str) {
        let _ = self.making.kit.change(&mut |g| g.talk = Some(Talk { lead: Who::from(&g.pick.lead).id().into(), id: id.into(), tools: print(), at: g.latest().map(|v| v.at), stale: false }));
    }

    fn heard(&self) -> Option<Steer> {
        if !self.leads || !lock(self.making.game).requests.iter().any(|w| !w.later) {
            return None;
        }
        let mut wish = None;
        self.making.kit.change(&mut |g| {
            if let Some(place) = g.requests.iter().position(|w| !w.later) {
                let now = g.requests.remove(place);
                g.say("you", now.text.clone());
                if let Some(line) = g.log.last_mut() {
                    line.files = now.files.clone();
                }
                wish = Some(now);
            }
        }).ok()?;
        let wish = wish?;
        let (words, images) = self.making.given(&wish.files).unwrap_or_default();
        let text = format!("The player says, while you work:\n{}{words}\n\nTake it into account now, then finish what you were doing. If it is a question, answer it in a few words first.", json!(wish.text));
        Some(Steer { text, images, wish })
    }

    fn unheard(&self, steer: Steer) {
        let _ = self.making.kit.change(&mut |g| {
            if g.log.last().is_some_and(|l| l.kind == "you" && l.text == steer.wish.text) {
                g.log.pop();
            }
            g.requests.insert(0, steer.wish.clone());
        });
    }
}

impl Worker<'_> {
    fn describe(&self, args: &Value) -> Result<Answer, String> {
        let (mut about, schema) = (args.clone(), &leading()[0]["inputSchema"]);
        for name in schema["required"].as_array().into_iter().flatten().filter_map(Value::as_str) {
            let allowed = schema["properties"][name]["enum"].as_array();
            let fits = about[name].as_str().is_some_and(|v| !v.trim().is_empty() && allowed.is_none_or(|a| a.iter().any(|one| one == v)));
            if !fits {
                return Err(format!("{name} is missing or can’t be that."));
            }
        }
        let (screens, shape) = (take(&mut about, "screens"), take(&mut about, "shape"));
        self.making.kit.change(&mut |g| {
            g.about = about.clone();
            g.screens = screens.as_str().unwrap_or("desktop").into();
            if let Some(shape) = shape.as_str().filter(|s| ["portrait", "horizontal"].contains(s)) {
                g.shape = shape.into();
            }
        }).map_err(|f| f.message)?;
        Ok("Saved.".to_string().into())
    }
}

impl Making<'_> {
    fn say(&self, kind: &str, text: &str) -> Result<(), Fault> {
        self.kit.change(&mut |g| g.say(kind, text))
    }

    /// Says how a test went, with its pictures.
    fn played(&self, text: &str, shots: &[PathBuf]) -> Result<(), Fault> {
        let names: Vec<String> = shots.iter().take(8).filter_map(|p| Some(p.file_name()?.to_str()?.to_string())).collect();
        // The versions' own are still needed, for the AI to see.
        let needed: Vec<PathBuf> = lock(self.game).versions.iter().flat_map(|v| v.shots.clone()).collect();
        let mut old: Vec<PathBuf> = std::fs::read_dir(self.folder()?.join("shots")).into_iter().flatten().flatten().map(|e| e.path()).filter(|p| !needed.contains(p)).collect();
        old.sort();
        for path in old.iter().take(old.len().saturating_sub(MOST_SEEN)) {
            let _ = std::fs::remove_file(path);
        }
        self.kit.change(&mut |g| {
            g.say("work", text);
            if let Some(line) = g.log.last_mut() {
                line.shots = names.clone();
            }
        })
    }

    /// Plays a full game as it is in its folder.
    fn test(&self, project: &Project) -> Result<Tested, Fault> {
        self.kit.note(Note::Testing);
        let mut tested = self.kit.play(&json!({ "full": true }), Some(project.root()), self.stop)?;
        self.stop.check()?;
        let missing = lock(self.game).about.is_null().then(|| "The game has no name yet. Use describe_game.".to_string());
        if let Some(problem) = project.problem().or(missing) {
            (tested.score, tested.report) = (0, problem);
        }
        self.played(match tested.score { 0 => "Played it: it isn’t right yet", 3.. => "Played it: no problems", _ => "Played it: there were errors" }, &tested.shots)?;
        Ok(tested)
    }

    fn version(&self, project: &Project, tested: &Tested) -> Result<Version, Fault> {
        let (source, shape) = { let g = lock(self.game); (g.about.clone(), g.shape().to_string()) };
        Ok(Version { source, shape, files: project.snapshot(&tested.pictures)?, score: tested.score, report: tested.report.clone(), shots: tested.shots.clone(), ..Default::default() })
    }

    /// Gives the player a version while the AI goes on.
    fn share(&self, project: &Project, args: &Value) -> Result<Answer, Fault> {
        let tested = self.test(project)?;
        let answer = |text: String| Answer { text, pictures: tested.shots.clone() };
        if tested.score < 3 {
            return Ok(answer(format!("The player did not get it, because the test found this:\n{}", tested.report)));
        }
        let said = first(args["said"].as_str().unwrap_or("").trim(), 600).to_string();
        self.keep(self.version(project, &tested)?, "While it was being made", Some(said).filter(|s| !s.is_empty()))?;
        Ok(answer(format!("The player can play it now.\n{}", tested.report)))
    }

    /// Whether the players would get the same files as in that version.
    fn same(&self, project: &Project, version: &Version) -> Result<bool, Fault> {
        let about = |files: &[project::Held]| -> Vec<(String, String)> { project::published(files).into_iter().filter(|f| ![project::COVER, project::CLIP].contains(&f.path.as_str())).map(|f| (f.path, f.hash)).collect() };
        Ok(about(&project.snapshot(&[])?) == about(&version.files) && lock(self.game).about == version.source)
    }

    /// Starts a piece of work, or carries on with the one that was interrupted.
    fn begin(&self, kind: &str, text: &str) -> Result<(), Fault> {
        self.kit.change(&mut |g| {
            let last = g.log.iter().rev().find(|l| ["step", "you", "said", "skipped", "back"].contains(&l.kind.as_str()));
            if last.is_some_and(|l| l.kind == kind && l.text == text) { g.say("again", "Carried on.") } else { g.say(kind, text) }
        })
    }

    fn ask(&self, question: &Question) -> Result<Value, Fault> {
        self.stop.check()?;
        // One unreadable answer is worth another try. A limit or a sign-in is not.
        self.ask_with(question, None)
    }

    fn ask_with(&self, question: &Question, hands: Option<&dyn Hands>) -> Result<Value, Fault> {
        match self.kit.ask(question, hands, self.stop) {
            Err(fault) if fault.code == "UNREADABLE" => self.kit.ask(question, hands, self.stop),
            answer => answer,
        }
    }

    fn roomy(&self) -> String {
        let most = self.facts["most"].as_u64().unwrap_or(60_000) - 4000;
        format!("\n\n{}", include_str!("../rules/roomy.md").replace("{most}", &most.to_string()))
    }

    /// The folder of the game itself.
    fn folder(&self) -> Result<PathBuf, Fault> {
        let project = self.kit.project()?;
        Ok(project.root().parent().map(Path::to_path_buf).unwrap_or_default())
    }

    /// What the person added, as the AI can take it in: words for the message, and pictures.
    fn given(&self, files: &[String]) -> Result<(String, Vec<PathBuf>), Fault> {
        if files.is_empty() { Ok(Default::default()) } else { Ok(given::show(&self.folder()?, files)) }
    }

    /// With a `wish`, the AI may also say that the game has to become a larger one.
    fn change(&self, goal: &str, source: &Value, tested: Option<(&str, &[PathBuf])>, effort: &'static str, wish: Option<&Wish>) -> Result<Value, Fault> {
        let (report, shots) = tested.unwrap_or(("", &[]));
        let mut game = serde_json::Map::new();
        if !report.is_empty() {
            game.insert("report".into(), report.into());
        }
        game.extend(source.as_object().cloned().unwrap_or_default());
        let change = &self.facts["change"];
        let (words, pictures) = self.given(wish.map_or(&[], |w| &w.files))?;
        let mut schema = with_said(change["schema"].clone());
        if wish.is_some() {
            schema = with(schema, "outgrows", json!({ "type": "boolean", "description": "Whether what the player asks needs a larger kind of game" }));
            schema = with(schema, "only_asks", json!({ "type": "boolean", "description": "Whether the player only asks something, so that the game stays as it is" }));
        }
        self.ask(&Question {
            instructions: format!("{}{}\n{}{}{DIRECT}", change["instructions"].as_str().unwrap_or(""), self.roomy(), include_str!("../rules/change.md"), if wish.is_some() { include_str!("../rules/grow.md") } else { "" }),
            text: format!("The idea:\n{}\n\nDo this now:\n{goal}{words}\n\nThe game{}:\n{}", json!(self.idea), if report.is_empty() { "" } else { " and its last test report" }, Value::Object(game)),
            images: shots.iter().cloned().chain(pictures).collect(),
            schema,
            effort,
            ..Default::default()
        })
    }

    /// Turns a reply into a tested version, sending mistakes back a few times. Gives the best working one.
    fn finish(&self, base: Option<Value>, mut reply: Value) -> Result<Option<Version>, Fault> {
        let (mut source, mut best) = (base, None::<Version>);
        take_said(&mut reply);
        for turn in 0.. {
            let mut checked = rules::check(source.as_ref(), &reply)?;
            let (now, problem) = (checked["source"].take(), checked["problem"].as_str().map(str::to_string));
            self.say("work", if problem.is_some() { "Wrote it, with a mistake in the code" } else { "Wrote it" })?;
            let mut tested = None;
            if problem.is_none() {
                self.kit.note(Note::Testing);
                let Tested { score, report, shots, .. } = self.kit.play(&checked["recipe"], None, self.stop)?;
                self.stop.check()?;
                self.say("work", match score { 0 => "Played it: it stopped or showed nothing", 3.. => "Played it: no problems", _ => "Played it: there were errors" })?;
                tested = Some((report.clone(), shots.clone()));
                if score > 0 && best.as_ref().is_none_or(|b| score >= b.score) {
                    best = Some(Version { source: now.clone(), recipe: checked["recipe"].take(), score, report, shots, ..Default::default() });
                }
                if score >= 3 {
                    break;
                }
            }
            if turn >= MAX_FIXES {
                break;
            }
            let goal = match &problem {
                Some(problem) => format!("Your last change was rejected before anyone could play it. {problem}.\nCorrect that mistake and any other you find. Change nothing else."),
                None => "An automatic test played the game and found problems. Find the cause of each one, fix it, and look for the same mistake elsewhere. Change nothing else.".into(),
            };
            self.say("work", "Fixing it")?;
            reply = self.change(&goal, &now, tested.as_ref().map(|(report, shots)| (report.as_str(), &shots[..])), "medium", None)?;
            take_said(&mut reply);
            source = Some(now);
        }
        Ok(best)
    }

    fn keep(&self, version: Version, name: &str, said: Option<String>) -> Result<(), Fault> {
        self.kit.change(&mut |g| {
            // A version is known by its time, so no two may share one.
            let at = now_millis().max(g.versions.last().map_or(0, |v| v.at + 1));
            g.versions.push(Version { name: name.into(), at, ..version.clone() });
            g.say("said", said.clone().unwrap_or_else(|| "Done.".into()));
            if let Some(line) = g.log.last_mut() {
                line.version = Some(at);
            }
            if let Some(talk) = &mut g.talk {
                talk.at = Some(at);
            }
            // Old code is only needed for going back.
            if g.versions.len() > MAX_VERSIONS {
                g.versions.remove(1);
            }
        })?;
        if self.full() {
            let needed: HashSet<String> = lock(self.game).versions.iter().flat_map(|v| &v.files).map(|f| f.hash.clone()).collect();
            self.kit.project()?.tidy(&needed);
        }
        Ok(())
    }

    fn full(&self) -> bool {
        lock(self.game).size == "full"
    }

    /// Lets the AI work on a full game's folder until it says it is done, tests the result, and sends what
    /// went wrong back a few times. The best version that works is then in the folder.
    fn work(&self, goal: &str, effort: &'static str, files: &[String]) -> Result<Worked, Fault> {
        let project = self.kit.project()?;
        project.start()?;
        given::bring(&self.folder()?, &project)?;
        let (words, pictures) = self.given(files)?;
        let hands = Worker { making: self, project: &project, partner: self.kit.partner(), leads: true };
        if lock(self.game).about.is_null() {
            // From before games kept this themselves.
            self.kit.change(&mut |g| if let Some(v) = g.versions.last().filter(|v| !v.files.is_empty()) { g.about = v.source.clone() })?;
        }
        let (plan, before, asked, screens, shape, about, knows) = {
            let g = lock(self.game);
            let asked: Vec<String> = g.log.iter().filter(|l| ["you", "step", "said"].contains(&l.kind.as_str())).map(|l| format!("{}: {}", if l.kind == "said" { "Built" } else { "Asked" }, l.text)).collect();
            // One from when it was a smaller game has no files to go back to.
            let before = g.latest().filter(|v| !v.files.is_empty()).cloned();
            (g.plan.clone(), before, asked[asked.len().saturating_sub(30)..].join("\n"), g.screens.clone(), shaped(g.shape()), g.about.clone(), g.talk.as_ref().and_then(|t| t.at.filter(|_| !t.stale)))
        };
        let plays = if screens == "both" { "computers, and phones by touch too: touch controls that only show on a touch screen, a layout that also fits a small screen held upright or sideways, and lighter effects there" } else { "computers, with a keyboard, a mouse and a large screen" };
        // What has happened to the folder that the conversation doesn't know of.
        let folder = match &before {
            Some(v) if !self.same(&project, v)? => "The folder holds work that isn’t in a version yet. Go on from it.\n",
            Some(v) if knows != Some(v.at) => "The folder was put back to the last version that works, so files may differ from what you remember. Read them again before you change them.\n",
            _ => "",
        };
        // Said during this work before it was interrupted. The AI may not have got to it.
        let also = {
            let g = lock(self.game);
            let since = g.log.iter().rposition(|l| ["said", "skipped", "back"].contains(&l.kind.as_str())).map_or(0, |n| n + 1);
            let said: Vec<&str> = g.log[since..].iter().filter(|l| ["you", "step"].contains(&l.kind.as_str())).skip(1).filter(|l| l.kind == "you").map(|l| l.text.as_str()).collect();
            if said.is_empty() { String::new() } else { format!("\n\nWhile this was being worked on before, the player also said:\n{}", json!(said)) }
        };
        let goal = format!("{goal}{also}");
        let mut question = Question {
            instructions: format!("{}{}", include_str!("../rules/full.md"), include_str!("../rules/talk.md")),
            text: format!("The idea:\n{}\n\nThe plan:\n{}\n\nWhat has happened so far:\n{asked}\n\nWhat the game is called and how it is described now:\n{about}\n\nIt is played on {plays}. {shape} Files the player adds are in new/.\n\nThe folder may hold unfinished work on this step. Do this now:\n{goal}{words}", json!(self.idea), json!(plan)),
            more: Some(format!("{folder}Do this now:\n{goal}{words}")),
            effort,
            images: pictures,
            ..Default::default()
        };
        let (mut best, mut said) = (None::<Version>, None);
        for turn in 0..=MAX_FIXES {
            let mut reply = self.ask_with(&question, Some(&hands))?;
            if turn == 0 {
                self.kit.change(&mut |g| if let Some(talk) = &mut g.talk { talk.stale = false })?;
            }
            said = said.or(reply.as_object_mut().and_then(|r| r.shift_remove("said")).and_then(|s| Some(first(s.as_str()?.trim(), 4000).to_string())).filter(|s| !s.is_empty()));
            // It may only have answered a question, or the player has its work already.
            let latest = lock(self.game).latest().filter(|v| !v.files.is_empty()).cloned();
            if let Some(latest) = latest.filter(|_| turn == 0) {
                if self.same(&project, &latest)? {
                    self.know()?;
                    return Ok(Worked::Said(said));
                }
            }
            let tested = self.test(&project)?;
            if tested.score > 0 && best.as_ref().is_none_or(|b| tested.score >= b.score) {
                best = Some(self.version(&project, &tested)?);
            }
            if tested.score >= 3 || turn == MAX_FIXES {
                break;
            }
            self.say("work", "Fixing it")?;
            let found = format!("That work is done, but a final test found this:\n{}\nFind the cause, fix it, and look for the same mistake elsewhere.", tested.report);
            question.text = format!("{}\n\n{found}", question.text);
            question.more = Some(found);
            question.images = tested.shots;
        }
        // What is in the folder is always the latest version that works.
        let latest = lock(self.game).latest().filter(|v| !v.files.is_empty()).cloned();
        let kept = best.filter(|b| latest.as_ref().is_none_or(|v| b.score >= v.score));
        if let Some(good) = kept.as_ref().or(latest.as_ref()) {
            let stale = !self.same(&project, good)?;
            project.restore(&good.files)?;
            self.kit.change(&mut |g| {
                g.about = good.source.clone();
                if let Some(talk) = &mut g.talk {
                    talk.stale = stale;
                }
            })?;
        }
        Ok(match kept { Some(made) => Worked::Made(Box::new(made), said), None => Worked::Nothing })
    }

    /// The conversation knows the latest version.
    fn know(&self) -> Result<(), Fault> {
        self.kit.change(&mut |g| {
            let at = g.latest().map(|v| v.at);
            if let Some(talk) = &mut g.talk {
                talk.at = at;
            }
        })
    }

    /// The whole plan at once, in one conversation that goes on until the AI has nothing left to improve.
    fn long_run(&self) -> Result<(), Fault> {
        self.begin("step", "Making your game in one long run")?;
        let (files, begun, smaller) = { let g = lock(self.game); (if g.begun() { vec![] } else { g.files.clone() }, g.begun(), self.smaller(&g)) };
        let goal = format!("{}{}", include_str!("../rules/long.md").trim_end(), if begun { "\nPart of this is done already. See what is there and go on." } else { "" }) + &self.bring_smaller(smaller)?;
        match self.work(&goal, "high", &files)? {
            Worked::Made(made, said) => self.keep(*made, "One long run", said)?,
            Worked::Said(said) => self.kit.change(&mut |g| g.say("said", said.clone().unwrap_or_else(|| "Done.".into())))?,
            Worked::Nothing if lock(self.game).begun() => self.say("skipped", "The last changes didn’t work out, so the last working version stays.")?,
            Worked::Nothing => return Err(no_first()),
        }
        self.kit.change(&mut |g| {
            g.step = g.plan.as_ref().map_or(0, |p| p.steps.len());
            g.polished = g.rounds();
        })
    }

    /// The code of the smaller game this one replaces, if it does.
    fn smaller(&self, game: &Game) -> Option<String> {
        game.latest().filter(|v| v.files.is_empty()).and_then(|v| v.source["code"].as_str().map(str::to_string))
    }

    fn bring_smaller(&self, code: Option<String>) -> Result<String, Fault> {
        let Some(code) = code else { return Ok(String::new()) };
        crate::util::write_whole(&self.kit.project()?.root().join("new/smaller-version.js"), code.as_bytes())?;
        Ok("\nnew/smaller-version.js is the code of the smaller version this game replaces. It was written for another engine, so take over what made it fun, not the code.".into())
    }

    fn step(&self, kind: &str, name: &str, goal: &str, effort: &'static str, wish: Option<&Wish>) -> Result<(), Fault> {
        let now = lock(self.game).latest().cloned().ok_or_else(|| Fault::new("FAILED", "There is no version to change."))?;
        self.begin(kind, name)?;
        if let Some(wish) = wish.filter(|w| !w.files.is_empty()) {
            self.kit.change(&mut |g| if let Some(line) = g.log.last_mut().filter(|l| l.kind == kind) { line.files = wish.files.clone() })?;
        }
        if self.full() {
            return match self.work(goal, effort, wish.map_or(&[], |w| &w.files))? {
                Worked::Made(made, said) => self.keep(*made, name, said),
                Worked::Said(said) => self.say("said", said.as_deref().unwrap_or("Done.")),
                Worked::Nothing => self.say("skipped", "That didn’t work out, so the last working version stays."),
            };
        }
        let mut reply = self.change(goal, &now.source, Some((&now.report, &now.shots)), effort, wish)?;
        let said = take_said(&mut reply);
        if take(&mut reply, "only_asks") == true {
            return self.say("said", said.as_deref().unwrap_or("Done."));
        }
        if take(&mut reply, "outgrows") == true {
            return self.kit.change(&mut |g| {
                g.say("said", said.clone().unwrap_or_else(|| "That needs a larger game, so I’m building it again for computers.".into()));
                let upright = g.wants == "portrait";
                (g.size, g.screens, g.plan, g.step, g.polished) = ("full".into(), if upright { "both" } else { "desktop" }.into(), None, 0, 0);
                g.shape = if upright { "portrait" } else { "horizontal" }.into();
            });
        }
        match self.finish(Some(now.source), reply)? {
            Some(made) if made.score >= now.score => self.keep(made, name, said),
            _ => self.say("skipped", "That didn’t work out, so the last working version stays."),
        }
    }

    fn persistent(&self) -> bool {
        lock(self.game).pick.effort == PERSISTENT
    }

    /// Has the AI say what kind of game it will be, and where it is played.
    fn decide(&self) -> Result<(), Fault> {
        self.begin("step", "Working out what to make")?;
        let (words, images) = self.given(&lock(self.game).files.clone())?;
        let wants = lock(self.game).wants.clone();
        let chose = match wants.as_str() {
            "portrait" => "\n\nThe player chose a portrait game, held upright. Any size can be that.",
            "horizontal" => "\n\nThe player chose a horizontal game, so its size is full.",
            _ => "",
        };
        let answer = self.ask(&Question {
            instructions: include_str!("../rules/decide.md").trim_end().to_string() + DIRECT, schema: serde_json::from_str(include_str!("../rules/decide.json")).expect("valid JSON"),
            text: format!("The idea:\n{}{words}{chose}{}", json!(self.idea), if self.persistent() { "\n\nThe player chose to have the AI work on it for a long time, so its size is full." } else { "" }), images, effort: "low", ..Default::default()
        })?;
        let Decision { mut size, screens, shape, said } = serde_json::from_value(answer).map_err(|_| Fault::new("UNREADABLE", "The AI gave an answer that can’t be used."))?;
        // A long run needs a game with room to grow, and only full games can be wide.
        if self.persistent() || wants == "horizontal" {
            size = "full".into();
        }
        self.kit.change(&mut |g| {
            g.size = if ["full", "quick"].contains(&size.as_str()) { size.clone() } else { "big".into() };
            g.screens = if g.size == "full" && screens != "both" { "desktop" } else { "both" }.into();
            let upright = g.size != "full" || if wants.is_empty() { shape == "portrait" } else { wants == "portrait" };
            g.shape = if upright { "portrait" } else { "horizontal" }.into();
            g.say("said", first(said.trim(), 600));
        })
    }

    fn plan(&self) -> Result<Plan, Fault> {
        self.begin("step", "Planning your game")?;
        let (rules, schema) = if self.full() { (include_str!("../rules/plan-full.md"), include_str!("../rules/plan-full.json")) } else { (include_str!("../rules/plan.md"), include_str!("../rules/plan.json")) };
        let instructions = rules.trim_end().replace("{most}", &self.facts["most"].to_string()) + DIRECT;
        let schema = serde_json::from_str(schema).expect("valid JSON");
        let (files, smaller, asked, screens, shape) = {
            let g = lock(self.game);
            (g.files.clone(), g.latest().map(|v| json!({ "title": v.source["title"], "description": v.source["description"], "controls": v.source["controls"] })), g.log.iter().filter(|l| l.kind == "you").map(|l| l.text.clone()).collect::<Vec<_>>(), g.screens.clone(), shaped(g.shape()))
        };
        let (words, images) = self.given(&files)?;
        let mut text = format!("The idea:\n{}{words}", json!(self.idea));
        if self.full() {
            text += if screens == "both" { "\n\nIt has to play well on phones by touch too." } else { "\n\nIt is for computers only." };
            text += &format!(" {shape}");
        }
        // It was a smaller game until the person asked for more than that could be.
        if let Some(smaller) = smaller {
            text += &format!("\n\nThere is a smaller version already, which this game replaces. Keep its spirit and its name:\n{smaller}\n\nWhat the player asked for since:\n{}", json!(asked));
        }
        let answer = self.ask(&Question { instructions, schema, effort: "high", text, images, ..Default::default() })?;
        serde_json::from_value(answer).map_err(|_| Fault::new("UNREADABLE", "The AI gave an answer that isn’t a plan."))
    }

    /// Nothing, if the player was given the first version while it was being made.
    fn first(&self, plan: Option<&Plan>) -> Result<Option<(Version, Option<String>)>, Fault> {
        self.begin("step", "Making the first version")?;
        if self.full() {
            let first = plan.map_or("", |p| p.first.as_str());
            let (files, smaller) = { let g = lock(self.game); (g.files.clone(), self.smaller(&g)) };
            let goal = format!("Build the first version. The steps of the plan come later.\n{first}") + &self.bring_smaller(smaller)?;
            return match self.work(&goal, "high", &files)? {
                Worked::Made(made, said) => Ok(Some((*made, said))),
                Worked::Said(said) if lock(self.game).begun() => self.say("said", said.as_deref().unwrap_or("Done.")).map(|()| None),
                Worked::Nothing if lock(self.game).begun() => self.say("skipped", "The last changes didn’t work out, so the last working version stays.").map(|()| None),
                _ => Err(no_first()),
            };
        }
        let mut rules = rules::first(&self.idea)?;
        let (words, images) = self.given(&lock(self.game).files.clone())?;
        let mut question = Question {
            instructions: format!("{}{DIRECT}", rules["instructions"].as_str().unwrap_or("")),
            text: format!("Make a game from this idea:\n{}{words}", json!(self.idea)),
            schema: with_said(rules["schema"].take()),
            effort: "medium",
            images,
            ..Default::default()
        };
        if let Some(plan) = plan {
            question.instructions = format!("{}{}{DIRECT}", rules["instructions"].as_str().unwrap_or(""), self.roomy());
            question.text += &format!("\n\nThe plan:\n{}\n\nBuild only the first version now. The steps come later.", json!(plan));
        }
        for _ in 0..2 {
            let mut reply = self.ask(&question)?;
            let said = take_said(&mut reply);
            if let Some(made) = self.finish(None, reply)? {
                return Ok(Some((made, said)));
            }
        }
        Err(Fault::new("NO_GAME", "No version of this game worked. Try describing it another way."))
    }

    fn all(&self) -> Result<(), Fault> {
        let look = |what: &dyn Fn(&Game) -> bool| what(&lock(self.game));
        if look(&|g| g.size.is_empty()) {
            self.decide()?;
        }
        loop {
            self.stop.check()?;
            if look(&|g| g.size != "quick" && !g.begun() && g.plan.is_none()) {
                let plan = self.plan()?;
                self.kit.change(&mut |g| {
                    g.plan = Some(plan.clone());
                    g.say("said", plan.pitch.clone());
                })?;
            }
            let long = || self.persistent() && look(&|g| g.size == "full");
            if look(&|g| !g.begun()) && long() {
                self.long_run()?;
                continue;
            }
            if look(&|g| !g.begun()) {
                let plan = lock(self.game).plan.clone();
                if let Some((made, said)) = self.first(plan.as_ref())? {
                    self.keep(made, "First version", said)?;
                }
            }
            // What the person asked for goes before the rest of the plan.
            if look(&|g| g.now.is_none() && !g.requests.is_empty()) {
                self.kit.change(&mut |g| if !g.requests.is_empty() { g.now = Some(g.requests.remove(0)) })?;
            }
            let (wish, next, polished, rounds) = {
                let g = lock(self.game);
                (g.now.clone(), g.plan.as_ref().and_then(|p| p.steps.get(g.step).cloned()), g.polished, g.rounds())
            };
            if let Some(wish) = wish {
                let done = self.step("you", &wish.text, &format!("The player who is making this game asks:\n{}", json!(wish.text)), "medium", Some(&wish));
                // Someone who stopped their own request wants the game as it was.
                if done.is_err() && look(&|g| g.now.is_none() && g.size == "full") {
                    let good = lock(self.game).latest().cloned().unwrap_or_default();
                    self.kit.project()?.restore(&good.files)?;
                    self.kit.change(&mut |g| {
                        g.about = good.source.clone();
                        if let Some(talk) = &mut g.talk {
                            talk.at = None;
                        }
                    })?;
                }
                done?;
                self.kit.change(&mut |g| g.now = None)?;
            } else if long() && (next.is_some() || polished < rounds) {
                self.long_run()?;
            } else if let Some(step) = next {
                self.step("step", &step.name, &step.goal, "medium", None)?;
                self.kit.change(&mut |g| g.step += 1)?;
            } else if polished < rounds {
                self.step("step", if polished > 0 { "Final polish" } else { "Playing it and polishing" }, if self.full() { include_str!("../rules/polish-full.md") } else { include_str!("../rules/polish.md") }.trim_end(), "high", None)?;
                self.kit.change(&mut |g| g.polished += 1)?;
            } else {
                return Ok(());
            }
        }
    }
}
