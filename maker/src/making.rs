//! Builds a game in steps. Each step asks for one change, checks the code the way Slop does, plays the
//! result and sends what went wrong back. A step that ends up broken is thrown away, so there is always
//! a last working version.
use crate::{
    ai::{Pick, Who},
    games::{Game, Held, Plan, Problem, Version, Wish},
    given,
    project::{self, Project},
    rules,
    util::{Fault, Stop, first, lock, now_millis},
};
use serde::Deserialize;
use serde_json::{Value, json};
use std::{
    collections::HashSet,
    path::{Path, PathBuf},
};

const MAX_FIXES: usize = 3;
const MAX_VERSIONS: usize = 30;
const DIRECT: &str = "\nAnswer straight away with the JSON object. Use no tools and ask no questions.";

/// One question for the AI. The answer is JSON that fits `schema`.
#[derive(Clone, Debug, Default)]
pub struct Question {
    pub instructions: String,
    pub text: String,
    pub images: Vec<PathBuf>,
    pub schema: Value,
    /// What the work needs, unless the person chose for themselves.
    pub effort: &'static str,
    pub pick: Pick,
}

impl Question {
    pub fn effort(&self) -> &str {
        if self.pick.effort.is_empty() { self.effort } else { &self.pick.effort }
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

/// What an AI can do while it works on a full game.
pub trait Hands {
    /// The tools as MCP describes them.
    fn tools(&self) -> Value;
    fn call(&self, tool: &str, args: &Value) -> Result<Answer, String>;
    /// The AI made a picture.
    fn picture(&self, bytes: &[u8]);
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
    said: String,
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
}

impl Worker<'_> {
    /// Has the other AI do a piece of the work, in the same folder and with the same tools.
    fn delegate(&self, partner: Who, args: &Value) -> Result<Answer, String> {
        let task = args["task"].as_str().map(str::trim).filter(|t| !t.is_empty()).ok_or("task is missing.")?;
        let (making, name) = (self.making, partner.name());
        let _ = making.say("work", &format!("Asked {name}: {}", first(task.lines().next().unwrap_or(""), 160)));
        let question = Question {
            instructions: format!("{}\n{}", include_str!("../rules/full.md"), include_str!("../rules/helper.md")),
            text: format!("The idea of the game:\n{}\n\nWhat you are asked to do:\n{task}", json!(making.idea)),
            images: vec![],
            schema: json!({ "type": "object", "properties": { "report": { "type": "string", "description": "What you did or found, for the one who asked, in at most 600 words" } }, "required": ["report"], "additionalProperties": false }),
            effort: "medium",
            ..Default::default()
        };
        let answer = making.kit.ask_partner(partner, &question, &Worker { making, project: self.project, partner: None }, making.stop).map_err(|why| format!("{name} can’t help now: {} Do it yourself.", why.message))?;
        let _ = making.say("work", &format!("{name} answered"));
        Ok(first(answer["report"].as_str().unwrap_or("It gave no report."), 8000).to_string().into())
    }
}

impl Hands for Worker<'_> {
    fn tools(&self) -> Value {
        let mut tools = project::tools();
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
        if tool != "play" {
            if let Some(path) = ["path", "to"].iter().find_map(|n| args[*n].as_str()) {
                kit.note(Note::Doing(format!("{} {}", if tool == "read_file" { "Reading" } else { "Working on" }, first(path, 80))));
            }
            let text = self.project.call(tool, args)?;
            let pictures = if tool == "look_at" { vec![self.project.root().join(&text)] } else { vec![] };
            return Ok(Answer { text, pictures });
        }
        kit.note(Note::Testing);
        let steps = json!({ "full": true, "steps": args["steps"] });
        let Tested { score, report, shots, .. } = kit.play(&steps, Some(self.project.root()), self.making.stop).map_err(|f| f.message)?;
        let _ = self.making.say("work", if score >= 3 { "Tried it out: no problems" } else { "Tried it out and found problems" });
        let size = self.project.problem().map(|p| format!("\n{p}")).unwrap_or_default();
        Ok(Answer { text: format!("{report}{size}\n{}", if shots.is_empty() { "No pictures." } else { "The pictures are in order." }), pictures: shots })
    }

    fn picture(&self, bytes: &[u8]) {
        if let Ok(name) = self.project.add_picture(bytes) {
            let _ = self.making.say("work", "Made a picture");
            self.making.kit.note(Note::Doing(format!("Made {name}")));
        }
    }
}

impl Making<'_> {
    fn say(&self, kind: &str, text: &str) -> Result<(), Fault> {
        self.kit.change(&mut |g| g.say(kind, text))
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
    /// went wrong back a few times. Gives the best version that works, whose files are then in the folder.
    fn work(&self, goal: &str, effort: &'static str, files: &[String]) -> Result<Option<(Version, Option<String>)>, Fault> {
        let project = self.kit.project()?;
        project.start()?;
        given::bring(&self.folder()?, &project)?;
        let (words, pictures) = self.given(files)?;
        let hands = Worker { making: self, project: &project, partner: self.kit.partner() };
        let (plan, before, asked, screens) = {
            let g = lock(self.game);
            let asked: Vec<String> = g.log.iter().filter(|l| ["you", "step", "said"].contains(&l.kind.as_str())).map(|l| format!("{}: {}", if l.kind == "said" { "Built" } else { "Asked" }, l.text)).collect();
            (g.plan.clone(), g.latest().cloned(), asked[asked.len().saturating_sub(30)..].join("\n"), g.screens.clone())
        };
        let now = before.as_ref().map(|v| json!({ "title": v.source["title"], "description": v.source["description"], "controls": v.source["controls"], "category": v.source["category"], "accent": v.source["accent"] })).unwrap_or(Value::Null);
        // One from when it was a smaller game has no files to go back to.
        let before = before.filter(|v| !v.files.is_empty());
        let plays = if screens == "both" { "computers, and phones by touch too: touch controls that only show on a touch screen, a layout that also fits a small screen held upright or sideways, and lighter effects there" } else { "computers, with a keyboard, a mouse and a large screen" };
        let frame = |goal: &str| format!("The idea:\n{}\n\nThe plan:\n{}\n\nWhat has happened so far:\n{asked}\n\nWhat the game is called and how it is described now:\n{now}\n\nIt is played on {plays}. Files the player adds are in new/.\n\nThe folder may hold unfinished work on this step. Do this now:\n{goal}{words}", json!(self.idea), json!(plan));
        let mut question = Question {
            instructions: include_str!("../rules/full.md").into(),
            text: frame(goal),
            schema: with(with_said(serde_json::from_str(include_str!("../rules/full.json")).expect("valid JSON")), "screens",
                json!({ "type": "string", "enum": ["desktop", "both"], "description": format!("Where it is meant to be played: desktop for computers only, both for phones too. It is {} now. Change that only if the player asked for it", if screens == "both" { "both" } else { "desktop" }) })),
            effort,
            images: pictures,
            ..Default::default()
        };
        let (mut best, mut words) = (None::<Version>, None);
        for turn in 0..=MAX_FIXES {
            let mut reply = self.ask_with(&question, Some(&hands))?;
            let said = take_said(&mut reply);
            words = words.or(said);
            let screens = take(&mut reply, "screens");
            if let Some(screens) = screens.as_str() {
                self.kit.change(&mut |g| g.screens = screens.into())?;
            }
            self.kit.note(Note::Testing);
            let mut tested = self.kit.play(&json!({ "full": true }), Some(project.root()), self.stop)?;
            self.stop.check()?;
            if let Some(problem) = project.problem() {
                (tested.score, tested.report) = (0, problem);
            }
            let Tested { score, report, shots, pictures } = tested;
            self.say("work", match score { 0 => "Played it: it stopped, showed nothing or is too big", 3.. => "Played it: no problems", _ => "Played it: there were errors" })?;
            if score > 0 && best.as_ref().is_none_or(|b| score >= b.score) {
                best = Some(Version { source: reply, files: project.snapshot(&pictures)?, score, report: report.clone(), shots: shots.clone(), ..Default::default() });
            }
            if score >= 3 || turn == MAX_FIXES {
                break;
            }
            self.say("work", "Fixing it")?;
            question.text = frame(&format!("{goal}\n\nThat work is done, but a final test found this:\n{report}\nFind the cause, fix it, and look for the same mistake elsewhere."));
            question.images = shots;
        }
        // What is in the folder is always the latest version that works.
        let kept = best.as_ref().filter(|b| before.as_ref().is_none_or(|v| b.score >= v.score));
        if let Some(files) = kept.or(before.as_ref()).map(|v| &v.files) {
            project.restore(files)?;
        }
        Ok(kept.cloned().map(|v| (v, words)))
    }

    fn step(&self, kind: &str, name: &str, goal: &str, effort: &'static str, wish: Option<&Wish>) -> Result<(), Fault> {
        let now = lock(self.game).latest().cloned().ok_or_else(|| Fault::new("FAILED", "There is no version to change."))?;
        self.begin(kind, name)?;
        if let Some(wish) = wish.filter(|w| !w.files.is_empty()) {
            self.kit.change(&mut |g| if let Some(line) = g.log.last_mut().filter(|l| l.kind == kind) { line.files = wish.files.clone() })?;
        }
        if self.full() {
            return match self.work(goal, effort, wish.map_or(&[], |w| &w.files))? {
                Some((made, said)) => self.keep(made, name, said),
                None => self.say("skipped", "That didn’t work out, so the last working version stays."),
            };
        }
        let mut reply = self.change(goal, &now.source, Some((&now.report, &now.shots)), effort, wish)?;
        let said = take_said(&mut reply);
        if take(&mut reply, "outgrows") == true {
            return self.kit.change(&mut |g| {
                g.say("said", said.clone().unwrap_or_else(|| "That needs a larger game, so I’m building it again for computers.".into()));
                (g.size, g.screens, g.plan, g.step, g.polished) = ("full".into(), "desktop".into(), None, 0, 0);
            });
        }
        match self.finish(Some(now.source), reply)? {
            Some(made) if made.score >= now.score => self.keep(made, name, said),
            _ => self.say("skipped", "That didn’t work out, so the last working version stays."),
        }
    }

    /// Has the AI say what kind of game it will be, and where it is played.
    fn decide(&self) -> Result<(), Fault> {
        self.begin("step", "Working out what to make")?;
        let (words, images) = self.given(&lock(self.game).files.clone())?;
        let answer = self.ask(&Question {
            instructions: include_str!("../rules/decide.md").trim_end().to_string() + DIRECT, schema: serde_json::from_str(include_str!("../rules/decide.json")).expect("valid JSON"),
            text: format!("The idea:\n{}{words}", json!(self.idea)), images, effort: "low", ..Default::default()
        })?;
        let Decision { size, screens, said } = serde_json::from_value(answer).map_err(|_| Fault::new("UNREADABLE", "The AI gave an answer that can’t be used."))?;
        self.kit.change(&mut |g| {
            g.size = if ["full", "quick"].contains(&size.as_str()) { size.clone() } else { "big".into() };
            g.screens = if g.size == "full" && screens != "both" { "desktop" } else { "both" }.into();
            g.say("said", first(said.trim(), 600));
        })
    }

    fn plan(&self) -> Result<Plan, Fault> {
        self.begin("step", "Planning your game")?;
        let (rules, schema) = if self.full() { (include_str!("../rules/plan-full.md"), include_str!("../rules/plan-full.json")) } else { (include_str!("../rules/plan.md"), include_str!("../rules/plan.json")) };
        let instructions = rules.trim_end().replace("{most}", &self.facts["most"].to_string()) + DIRECT;
        let schema = serde_json::from_str(schema).expect("valid JSON");
        let (files, smaller, asked, screens) = {
            let g = lock(self.game);
            (g.files.clone(), g.latest().map(|v| json!({ "title": v.source["title"], "description": v.source["description"], "controls": v.source["controls"] })), g.log.iter().filter(|l| l.kind == "you").map(|l| l.text.clone()).collect::<Vec<_>>(), g.screens.clone())
        };
        let (words, images) = self.given(&files)?;
        let mut text = format!("The idea:\n{}{words}", json!(self.idea));
        if self.full() {
            text += if screens == "both" { "\n\nIt has to play well on phones by touch too." } else { "\n\nIt is for computers only." };
        }
        // It was a smaller game until the person asked for more than that could be.
        if let Some(smaller) = smaller {
            text += &format!("\n\nThere is a smaller version already, which this game replaces. Keep its spirit and its name:\n{smaller}\n\nWhat the player asked for since:\n{}", json!(asked));
        }
        let answer = self.ask(&Question { instructions, schema, effort: "high", text, images, ..Default::default() })?;
        serde_json::from_value(answer).map_err(|_| Fault::new("UNREADABLE", "The AI gave an answer that isn’t a plan."))
    }

    fn first(&self, plan: Option<&Plan>) -> Result<(Version, Option<String>), Fault> {
        self.begin("step", "Making the first version")?;
        if self.full() {
            let first = plan.map_or("", |p| p.first.as_str());
            let (files, smaller) = { let g = lock(self.game); (g.files.clone(), g.latest().filter(|v| v.files.is_empty()).and_then(|v| v.source["code"].as_str().map(str::to_string))) };
            let mut goal = format!("Build the first version. The steps of the plan come later.\n{first}");
            if let Some(code) = smaller {
                crate::util::write_whole(&self.kit.project()?.root().join("new/smaller-version.js"), code.as_bytes())?;
                goal += "\nnew/smaller-version.js is the code of the smaller version this game replaces. It was written for another engine, so take over what made it fun, not the code.";
            }
            let made = self.work(&goal, "high", &files)?;
            return made.ok_or_else(|| Fault::new("NO_GAME", "The first version doesn’t work yet. Its files are kept, so trying again goes on from there."));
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
                return Ok((made, said));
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
            if look(&|g| !g.begun()) {
                let plan = lock(self.game).plan.clone();
                let (made, said) = self.first(plan.as_ref())?;
                self.keep(made, "First version", said)?;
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
                    let files = lock(self.game).latest().map(|v| v.files.clone()).unwrap_or_default();
                    self.kit.project()?.restore(&files)?;
                }
                done?;
                self.kit.change(&mut |g| g.now = None)?;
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
