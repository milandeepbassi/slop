//! The two AIs that can make games, each through its own maker's program and the person's own plan.
use crate::{
    making::{Hands, Note, Question},
    tools::Tool,
    util::{Fault, Stop},
};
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
    fn sign_in(&self, how: &str) -> Result<SignIn, Fault>;
    /// One question, one JSON answer. With `hands`, it can work on a full game before it answers.
    fn ask(&self, question: &Question, hands: Option<&dyn Hands>, note: &dyn Fn(Note), stop: &Stop) -> Result<Value, Fault>;
    fn stop(&self);
}
