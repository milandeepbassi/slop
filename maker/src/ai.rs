//! The two AIs that can make games, each through its own maker's program and the person's own plan.
use crate::{
    making::{Hands, Note, Question},
    tools::Tool,
    util::{Fault, Stop},
};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::sync::mpsc::Receiver;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Who {
    ChatGpt,
    Claude,
}

impl Who {
    pub const ALL: [Who; 2] = [Who::ChatGpt, Who::Claude];
    /// Anything but "claude" is ChatGPT, which games had before there was a choice.
    pub fn from(id: &str) -> Self {
        if id == "claude" { Who::Claude } else { Who::ChatGpt }
    }
    pub fn id(self) -> &'static str {
        match self { Who::ChatGpt => "chatgpt", Who::Claude => "claude" }
    }
    pub fn name(self) -> &'static str {
        match self { Who::ChatGpt => "ChatGPT", Who::Claude => "Claude" }
    }
    pub fn other(self) -> Self {
        match self { Who::ChatGpt => Who::Claude, Who::Claude => Who::ChatGpt }
    }
}

/// A model the person's plan offers, and how hard it can be told to think.
#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct Model {
    pub id: String,
    pub name: String,
    pub about: String,
    pub efforts: Vec<String>,
    /// What the program uses when none is chosen.
    pub usual: bool,
}

/// The model and effort the person chose. Empty ones are left to the program and to the work at hand.
#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(default)]
pub struct Pick {
    pub lead: String,
    pub model: String,
    pub effort: String,
}

/// From quick to thorough. Others hand work to agents of their own, which can't work here.
pub const EFFORTS: [&str; 6] = ["low", "medium", "high", "xhigh", "max", PERSISTENT];
/// One long run that goes on until there is nothing left worth doing. Only for work on a full game.
pub const PERSISTENT: &str = "persistent";

/// How much of the person's plan is used, for one stretch of time.
#[derive(Clone, Debug, PartialEq)]
pub struct Limit {
    pub minutes: i64,
    pub used: i64,
    /// In milliseconds.
    pub resets: Option<i64>,
}

/// When the limits that are used up are over.
pub fn over(limits: &[Limit]) -> Option<i64> {
    limits.iter().filter(|l| l.used >= 100).filter_map(|l| l.resets).max()
}

/// Who is signed in. The plan is not known for every way to sign in.
#[derive(Clone, Debug, PartialEq)]
pub struct Account {
    pub plan: Option<String>,
}

/// What a sign-in gives: a page to open, unless the program opens it itself, and what says when it is done.
pub type SignIn = (Option<String>, Receiver<Result<(), Fault>>);

pub trait Ai: Send + Sync {
    fn tool(&self) -> &Tool;
    /// Who is signed in, or None.
    fn account(&self) -> Result<Option<Account>, Fault>;
    /// How much of the plan is used. Empty when that isn't known.
    fn limits(&self) -> Vec<Limit>;
    /// What can be chosen. Asking costs nothing.
    fn models(&self) -> Vec<Model>;
    fn sign_in(&self, how: &str) -> Result<SignIn, Fault>;
    /// One question, one JSON answer. With `hands`, it can work on a full game before it answers.
    fn ask(&self, question: &Question, hands: Option<&dyn Hands>, note: &dyn Fn(Note), stop: &Stop) -> Result<Value, Fault>;
    fn stop(&self);
}
