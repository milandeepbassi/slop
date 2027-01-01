//! Slop Maker: makes games for Slop on a person's own computer, with their own ChatGPT or Claude plan.
//!
//! Only `app` draws windows. Everything else runs without them, which is where it is quickest to test.

pub mod ai;
pub mod app;
pub mod bridge;
pub mod claude;
pub mod codex;
pub mod games;
pub mod given;
pub mod maker;
pub mod making;
pub mod pages;
pub mod project;
pub mod rules;
pub mod site;
pub mod system;
pub mod tools;
pub mod update;
pub mod util;
#[cfg_attr(not(feature = "voice"), allow(dead_code))]
pub mod voice;
