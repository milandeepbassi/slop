//! The games on this computer. Each is a folder with one JSON file and its test pictures.
use crate::ai::Pick;
use crate::project;
use crate::util::{Fault, first, lock, now_millis, uuid, write_whole};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{
    fs,
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
};

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Step {
    pub name: String,
    pub goal: String,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Plan {
    pub title: String,
    pub pitch: String,
    pub first: String,
    pub steps: Vec<Step>,
}

/// A version that worked.
#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(default)]
pub struct Version {
    /// As the AI wrote it, which is what it goes on from and what is published.
    pub source: Value,
    /// As it is played.
    pub recipe: Value,
    /// The files of a full game.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub files: Vec<project::Held>,
    /// The shape of a full game: "portrait" or "horizontal".
    #[serde(skip_serializing_if = "String::is_empty")]
    pub shape: String,
    /// 3 for a clean run, 1 when it skipped errors.
    pub score: u8,
    pub report: String,
    pub shots: Vec<PathBuf>,
    pub name: String,
    pub at: i64,
}

const MOST_MORE: usize = 40;
const MOST_DID: usize = 1500;

/// Something the person asked for, with the names of the files they added to it.
#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(default)]
pub struct Wish {
    pub text: String,
    pub files: Vec<String>,
    /// It waits until the work that is going on is done, instead of joining it.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub later: bool,
}

impl From<&str> for Wish {
    fn from(text: &str) -> Self {
        Self { text: text.into(), ..Default::default() }
    }
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Line {
    pub kind: String,
    pub text: String,
    #[serde(default)]
    pub at: i64,
    /// The version this work ended in, by when it was made.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub version: Option<i64>,
    /// What the person added to a request.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub files: Vec<String>,
    /// The pictures a test took, by their names in the game's folder.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub shots: Vec<String>,
    /// More about it, for who opens it: what was taken out of a file and what was put in.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub more: Option<String>,
}

/// The conversation an AI keeps about a full game. It holds the words, this only its name.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Talk {
    pub lead: String,
    pub id: String,
    /// What tools it was told about. With others, a new one is needed.
    pub tools: String,
    /// The version it knows as the last one.
    pub at: Option<i64>,
    /// Whether the folder was put back since its last work, so that files differ from what it remembers.
    #[serde(default)]
    pub stale: bool,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Problem {
    pub code: String,
    pub message: String,
    /// When a plan's limit resets, in milliseconds.
    #[serde(default)]
    pub until: Option<i64>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Published {
    pub id: String,
    pub title: String,
    pub url: String,
    #[serde(default)]
    pub username: Option<String>,
    /// For a full game: "desktop", or "both" when it is for phones too.
    #[serde(default)]
    pub screens: String,
    /// Which version it was.
    #[serde(default)]
    pub at: i64,
}

/// An attempt to publish whose answer never came.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Sent {
    pub id: String,
    pub print: String,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(default)]
pub struct Game {
    pub id: String,
    pub idea: String,
    /// The names of the files that came with the idea.
    pub files: Vec<String>,
    /// "full", "big" or "quick", and empty until the AI has decided.
    pub size: String,
    /// Where it is meant to be played: "desktop" or "both".
    pub screens: String,
    /// The shape the player chose for it: "portrait", "horizontal", or empty to leave it to the AI.
    pub wants: String,
    /// The shape it has, or empty until that is known.
    pub shape: String,
    /// The AI that makes it. A `lead` of "chatgpt" or "claude".
    #[serde(flatten)]
    pub pick: Pick,
    /// What a full game is called and how it is described, as the AI last said.
    #[serde(skip_serializing_if = "Value::is_null")]
    pub about: Value,
    pub talk: Option<Talk>,
    /// How much its last conversation held, and how much it could.
    pub context: Option<(u64, Option<u64>)>,
    pub created: i64,
    pub plan: Option<Plan>,
    /// How many of the plan's steps are done.
    pub step: usize,
    pub polished: usize,
    /// What the person asked for that has not been started.
    pub requests: Vec<Wish>,
    /// The request that is being worked on.
    pub now: Option<Wish>,
    /// Go on without being asked once the plan's limit resets.
    pub waits: bool,
    pub versions: Vec<Version>,
    pub log: Vec<Line>,
    /// "waiting", "working", "ready" or "paused".
    pub state: String,
    pub problem: Option<Problem>,
    pub published: Option<Published>,
    pub sent: Option<Sent>,
    /// What Slop calls it, if it was started on a phone.
    pub order: Option<String>,
}

impl Game {
    pub fn new(idea: &str, size: &str) -> Self {
        Self { id: uuid(), idea: idea.into(), size: size.into(), created: now_millis(), state: "waiting".into(), ..Default::default() }
    }
    pub fn latest(&self) -> Option<&Version> {
        self.versions.last()
    }
    pub fn title(&self) -> &str {
        let made = self.latest().and_then(|v| v.source["title"].as_str());
        made.or(self.plan.as_ref().map(|p| p.title.as_str())).unwrap_or_else(|| first(&self.idea, 40))
    }
    /// "portrait" or "horizontal". Games from before this could be chosen are upright when small, and wide when full.
    pub fn shape(&self) -> &str {
        match self.shape.as_str() {
            "" if self.size == "full" => "horizontal",
            "" => "portrait",
            shape => shape,
        }
    }
    pub fn say(&mut self, kind: &str, text: impl Into<String>) {
        self.log.push(Line { kind: kind.into(), text: text.into(), at: now_millis(), version: None, files: vec![], shots: vec![], more: None });
    }
    /// A small thing the AI did. There can be thousands, so the same again is one line, and old ones lose their details.
    pub fn did(&mut self, text: &str, more: Option<String>) {
        if self.log.last().is_some_and(|l| l.kind == "did" && l.text == text && l.more.is_none() && more.is_none()) {
            return;
        }
        self.say("did", text);
        if let Some(line) = self.log.last_mut() {
            line.more = more;
        }
        if let Some(old) = self.log.iter_mut().rev().filter(|l| l.more.is_some()).nth(MOST_MORE) {
            old.more = None;
        }
        if self.log.iter().filter(|l| l.kind == "did").count() > MOST_DID {
            let first = self.log.iter().position(|l| l.kind == "did").unwrap_or(0);
            self.log.remove(first);
        }
    }
    /// Makes an earlier version the latest again.
    pub fn go_back(&mut self, at: i64) -> bool {
        let Some(place) = self.versions.iter().position(|v| v.at == at) else { return false };
        self.versions.truncate(place + 1);
        // From before it became a full game. That game's plan is no longer its own.
        if self.size == "full" && self.versions[place].files.is_empty() {
            self.size = "big".into();
            self.screens = "both".into();
            self.shape = "portrait".into();
            self.step = 0;
            self.polished = self.rounds();
            if let Some(plan) = &mut self.plan {
                plan.steps.clear();
            }
        }
        if !self.versions[place].shape.is_empty() {
            self.shape = self.versions[place].shape.clone();
        }
        true
    }
    /// Whether there is a first version, of the kind of game it is now.
    pub fn begun(&self) -> bool {
        self.latest().is_some_and(|v| self.size != "full" || !v.files.is_empty())
    }
    pub fn rounds(&self) -> usize {
        if self.size != "quick" { 2 } else { 1 }
    }
    /// Whether there is still something to do.
    pub fn unfinished(&self) -> bool {
        let steps = self.plan.as_ref().map_or(0, |p| p.steps.len());
        !self.begun() || self.now.is_some() || !self.requests.is_empty() || self.step < steps || self.polished < self.rounds()
    }
}

/// One game, which its build and the person's clicks both change.
pub type Held = Arc<Mutex<Game>>;

pub struct Games {
    root: PathBuf,
}

fn valid(id: &str) -> bool {
    id.len() == 36 && id.bytes().all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b) || b == b'-')
}

impl Games {
    pub fn new(root: PathBuf) -> Self {
        Self { root }
    }

    pub fn folder(&self, id: &str) -> Result<PathBuf, Fault> {
        if valid(id) { Ok(self.root.join(id)) } else { Err(Fault::new("FAILED", "Unknown game")) }
    }

    /// Changes a game and saves it before anyone else can change it again.
    pub fn change<T>(&self, game: &Held, change: impl FnOnce(&mut Game) -> T) -> Result<T, Fault> {
        let mut game = lock(game);
        let result = change(&mut game);
        let text = serde_json::to_vec(&*game).map_err(std::io::Error::other)?;
        write_whole(&self.folder(&game.id)?.join("game.json"), &text)?;
        Ok(result)
    }

    pub fn all(&self) -> Vec<Game> {
        let read = |dir: &Path| {
            let mut game: Game = serde_json::from_slice(&fs::read(dir.join("game.json")).ok()?).ok()?;
            // The app closed while it was working.
            if game.state == "working" {
                game.state = "paused".into();
            }
            Some(game)
        };
        fs::read_dir(&self.root).into_iter().flatten().flatten().filter(|e| e.file_name().to_str().is_some_and(valid)).filter_map(|e| read(&e.path())).collect()
    }

    pub fn remove(&self, id: &str) -> Result<(), Fault> {
        match fs::remove_dir_all(self.folder(id)?) {
            Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(e.into()),
            _ => Ok(()),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn games_survive_a_restart_and_one_being_made_comes_back_paused() {
        let dir = crate::util::test_folder();
        let games = Games::new(dir.clone());
        let game = Arc::new(Mutex::new(Game { state: "working".into(), ..Game::new("x", "big") }));
        games.change(&game, |g| g.idea = "y".into()).unwrap();
        let found = games.all();
        assert_eq!((found.len(), found[0].idea.as_str(), found[0].state.as_str()), (1, "y", "paused"));
        assert!(games.folder("../x").is_err());
        games.remove(&found[0].id).unwrap();
        assert!(games.all().is_empty());
        fs::remove_dir_all(dir).unwrap();
    }
}
