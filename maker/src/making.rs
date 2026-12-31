//! Builds a game in steps. Each step asks for one change, checks the code the way Slop does, plays the
//! result and sends what went wrong back. A step that ends up broken is thrown away, so there is always
//! a last working version.
use crate::{
    ai::Who,
    games::{Game, Held, Plan, Problem, Version},
    project::{self, Project},
    rules,
    util::{Fault, Stop, first, lock, now_millis},
};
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
    pub effort: &'static str,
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
    fn ask_partner(&self, _: &Question, _: &dyn Hands, _: &Stop) -> Result<Value, Fault> {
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
        };
        let answer = making.kit.ask_partner(&question, &Worker { making, project: self.project, partner: None }, making.stop).map_err(|why| format!("{name} can’t help now: {} Do it yourself.", why.message))?;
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

    fn change(&self, goal: &str, source: &Value, tested: Option<(&str, &[PathBuf])>, effort: &'static str) -> Result<Value, Fault> {
        let (report, shots) = tested.unwrap_or(("", &[]));
        let mut game = serde_json::Map::new();
        if !report.is_empty() {
            game.insert("report".into(), report.into());
        }
        game.extend(source.as_object().cloned().unwrap_or_default());
        let change = &self.facts["change"];
        self.ask(&Question {
            instructions: format!("{}{}\n{}{DIRECT}", change["instructions"].as_str().unwrap_or(""), self.roomy(), include_str!("../rules/change.md")),
            text: format!("The idea:\n{}\n\nDo this now:\n{goal}\n\nThe game{}:\n{}", json!(self.idea), if report.is_empty() { "" } else { " and its last test report" }, Value::Object(game)),
            images: shots.to_vec(),
            schema: with_said(change["schema"].clone()),
            effort,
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
            reply = self.change(&goal, &now, tested.as_ref().map(|(report, shots)| (report.as_str(), &shots[..])), "medium")?;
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
    fn work(&self, goal: &str, effort: &'static str) -> Result<Option<(Version, Option<String>)>, Fault> {
        let project = self.kit.project()?;
        project.start()?;
        let hands = Worker { making: self, project: &project, partner: self.kit.partner() };
        let (plan, before, asked) = {
            let g = lock(self.game);
            let asked: Vec<String> = g.log.iter().filter(|l| ["you", "step", "said"].contains(&l.kind.as_str())).map(|l| format!("{}: {}", if l.kind == "said" { "Built" } else { "Asked" }, l.text)).collect();
            (g.plan.clone(), g.latest().cloned(), asked[asked.len().saturating_sub(30)..].join("\n"))
        };
        let now = before.as_ref().map(|v| v.source.clone()).unwrap_or(Value::Null);
        let frame = |goal: &str| format!("The idea:\n{}\n\nThe plan:\n{}\n\nWhat has happened so far:\n{asked}\n\nWhat the game is called and how it is described now:\n{now}\n\nThe folder may hold unfinished work on this step. Do this now:\n{goal}", json!(self.idea), json!(plan));
        let mut question = Question {
            instructions: include_str!("../rules/full.md").into(),
            text: frame(goal),
            schema: with_said(serde_json::from_str(include_str!("../rules/full.json")).expect("valid JSON")),
            effort,
            images: vec![],
        };
        let (mut best, mut words) = (None::<Version>, None);
        for turn in 0..=MAX_FIXES {
            let mut reply = self.ask_with(&question, Some(&hands))?;
            let said = take_said(&mut reply);
            words = words.or(said);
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

    fn step(&self, kind: &str, name: &str, goal: &str, effort: &'static str) -> Result<(), Fault> {
        let now = lock(self.game).latest().cloned().ok_or_else(|| Fault::new("FAILED", "There is no version to change."))?;
        self.begin(kind, name)?;
        if self.full() {
            return match self.work(goal, effort)? {
                Some((made, said)) => self.keep(made, name, said),
                None => self.say("skipped", "That didn’t work out, so the last working version stays."),
            };
        }
        let mut reply = self.change(goal, &now.source, Some((&now.report, &now.shots)), effort)?;
        let said = take_said(&mut reply);
        match self.finish(Some(now.source), reply)? {
            Some(made) if made.score >= now.score => self.keep(made, name, said),
            _ => self.say("skipped", "That didn’t work out, so the last working version stays."),
        }
    }

    fn plan(&self) -> Result<Plan, Fault> {
        self.begin("step", "Planning your game")?;
        let (rules, schema) = if self.full() { (include_str!("../rules/plan-full.md"), include_str!("../rules/plan-full.json")) } else { (include_str!("../rules/plan.md"), include_str!("../rules/plan.json")) };
        let instructions = rules.trim_end().replace("{most}", &self.facts["most"].to_string()) + DIRECT;
        let schema = serde_json::from_str(schema).expect("valid JSON");
        let answer = self.ask(&Question { instructions, schema, effort: "high", text: format!("The idea:\n{}", json!(self.idea)), images: vec![] })?;
        serde_json::from_value(answer).map_err(|_| Fault::new("UNREADABLE", "Codex gave an answer that isn’t a plan."))
    }

    fn first(&self, plan: Option<&Plan>) -> Result<(Version, Option<String>), Fault> {
        self.begin("step", "Making the first version")?;
        if self.full() {
            let first = plan.map_or("", |p| p.first.as_str());
            let goal = format!("Build the first version. The steps of the plan come later.\n{first}");
            let made = self.work(&goal, "high")?;
            return made.ok_or_else(|| Fault::new("NO_GAME", "The first version doesn’t work yet. Its files are kept, so trying again goes on from there."));
        }
        let mut rules = rules::first(&self.idea)?;
        let mut question = Question {
            instructions: format!("{}{DIRECT}", rules["instructions"].as_str().unwrap_or("")),
            text: format!("Make a game from this idea:\n{}", json!(self.idea)),
            schema: with_said(rules["schema"].take()),
            effort: "medium",
            images: vec![],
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
        if look(&|g| g.size != "quick" && g.plan.is_none()) {
            let plan = self.plan()?;
            self.kit.change(&mut |g| {
                g.plan = Some(plan.clone());
                g.say("said", plan.pitch.clone());
            })?;
        }
        if look(&|g| g.versions.is_empty()) {
            let plan = lock(self.game).plan.clone();
            let (made, said) = self.first(plan.as_ref())?;
            self.keep(made, "First version", said)?;
        }
        loop {
            self.stop.check()?;
            // What the person asked for goes before the rest of the plan.
            if look(&|g| g.now.is_none() && !g.requests.is_empty()) {
                self.kit.change(&mut |g| if !g.requests.is_empty() { g.now = Some(g.requests.remove(0)) })?;
            }
            let (wish, next, polished, rounds) = {
                let g = lock(self.game);
                (g.now.clone(), g.plan.as_ref().and_then(|p| p.steps.get(g.step).cloned()), g.polished, g.rounds())
            };
            if let Some(wish) = wish {
                let done = self.step("you", &wish, &format!("The player who is making this game asks:\n{}", json!(wish)), "medium");
                // Someone who stopped their own request wants the game as it was.
                if done.is_err() && look(&|g| g.now.is_none() && g.size == "full") {
                    let files = lock(self.game).latest().map(|v| v.files.clone()).unwrap_or_default();
                    self.kit.project()?.restore(&files)?;
                }
                done?;
                self.kit.change(&mut |g| g.now = None)?;
            } else if let Some(step) = next {
                self.step("step", &step.name, &step.goal, "medium")?;
                self.kit.change(&mut |g| g.step += 1)?;
            } else if polished < rounds {
                self.step("step", if polished > 0 { "Final polish" } else { "Playing it and polishing" }, if self.full() { include_str!("../rules/polish-full.md") } else { include_str!("../rules/polish.md") }.trim_end(), "high")?;
                self.kit.change(&mut |g| g.polished += 1)?;
            } else {
                return Ok(());
            }
        }
    }
}
