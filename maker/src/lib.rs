//! Slop Maker: makes games for Slop on a person's own computer, with their own ChatGPT plan.
//!
//! Only `app` draws windows. Everything else runs without them, which is where it is quickest to test.

pub mod app;
pub mod codex;
pub mod games;
pub mod maker;
pub mod making;
pub mod pages;
pub mod rules;
pub mod site;
pub mod system;
pub mod tools;
pub mod update;
pub mod util;
