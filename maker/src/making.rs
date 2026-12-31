//! Builds a game in steps. Each step asks for one change, checks the code the way Slop does, plays the
//! result and sends what went wrong back. A step that ends up broken is thrown away, so there is always
//! a last working version.
use crate::{
    games::{Game, Held, Plan, Problem, Version},
    rules,
    util::{Fault, Stop, first, lock, now_millis},
};
use serde_json::{Value, json};
use std::path::PathBuf;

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
}

/// How a test play went.
#[derive(Clone, Debug, Default)]
pub struct Tested {
    /// 3 for a clean run, 1 if errors were skipped, and 0 if the game stopped or showed nothing.
    pub score: u8,
    pub report: String,
    pub shots: Vec<PathBuf>,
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
    fn ask(&self, question: &Question, stop: &Stop) -> Result<Value, Fault>;
    fn play(&self, recipe: &Value, stop: &Stop) -> Result<Tested, Fault>;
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
        match self.kit.ask(question, self.stop) {
            Err(fault) if fault.code == "UNREADABLE" => self.kit.ask(question, self.stop),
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
                let Tested { score, report, shots } = self.kit.play(&checked["recipe"], self.stop)?;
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
        })
    }

    fn step(&self, kind: &str, name: &str, goal: &str, effort: &'static str) -> Result<(), Fault> {
        let now = lock(self.game).latest().cloned().ok_or_else(|| Fault::new("FAILED", "There is no version to change."))?;
        self.begin(kind, name)?;
        let mut reply = self.change(goal, &now.source, Some((&now.report, &now.shots)), effort)?;
        let said = take_said(&mut reply);
        match self.finish(Some(now.source), reply)? {
            Some(made) if made.score >= now.score => self.keep(made, name, said),
            _ => self.say("skipped", "That didn’t work out, so the last working version stays."),
        }
    }

    fn plan(&self) -> Result<Plan, Fault> {
        self.begin("step", "Planning your game")?;
        let instructions = include_str!("../rules/plan.md").trim_end().replace("{most}", &self.facts["most"].to_string()) + DIRECT;
        let schema = serde_json::from_str(include_str!("../rules/plan.json")).expect("valid JSON");
        let answer = self.ask(&Question { instructions, schema, effort: "high", text: format!("The idea:\n{}", json!(self.idea)), images: vec![] })?;
        serde_json::from_value(answer).map_err(|_| Fault::new("UNREADABLE", "Codex gave an answer that isn’t a plan."))
    }

    fn first(&self, plan: Option<&Plan>) -> Result<(Version, Option<String>), Fault> {
        self.begin("step", "Making the first version")?;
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
        if look(&|g| g.size == "big" && g.plan.is_none()) {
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
                self.step("you", &wish, &format!("The player who is making this game asks:\n{}", json!(wish)), "medium")?;
                self.kit.change(&mut |g| g.now = None)?;
            } else if let Some(step) = next {
                self.step("step", &step.name, &step.goal, "medium")?;
                self.kit.change(&mut |g| g.step += 1)?;
            } else if polished < rounds {
                self.step("step", if polished > 0 { "Final polish" } else { "Playing it and polishing" }, include_str!("../rules/polish.md").trim_end(), "high")?;
                self.kit.change(&mut |g| g.polished += 1)?;
            } else {
                return Ok(());
            }
        }
    }
}
