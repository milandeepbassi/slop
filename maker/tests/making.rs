//! Builds whole games with Slop's own rules, through the real Codex client and a stand-in for Codex
//! (`test/fake-codex.mjs`, which needs Node.js).
use serde_json::{Value, json};
use slop_maker::{
    ai::{Account, Ai, Limit},
    codex::Codex,
    games::{Game, Games, Held, Wish},
    given,
    making::{Hands, Kit, Note, Question, Tested, build},
    project::Project,
    tools::Tool,
    util::{Fault, Stop, test_folder},
};
use std::sync::{Arc, Mutex, atomic::{AtomicUsize, Ordering}};

fn codex() -> Codex {
    let script = concat!(env!("CARGO_MANIFEST_DIR"), "/test/fake-codex.mjs");
    Codex::new(Tool { program: "node".into(), before: vec![script.into()] }, std::env::temp_dir())
}

type Ask = Box<dyn Fn(usize, &Bench, &Question, &Stop) -> Result<Value, Fault>>;
type Play = Box<dyn Fn(usize) -> Tested>;

struct Bench {
    codex: Codex,
    games: Games,
    game: Held,
    asked: Mutex<Vec<Question>>,
    played: AtomicUsize,
    ask: Ask,
    play: Play,
}

fn good(_: usize) -> Tested {
    Tested { score: 3, report: "No errors.".into(), shots: vec!["a.jpg".into()], ..Default::default() }
}

impl Bench {
    fn new(size: &str) -> Self {
        Self {
            codex: codex(), games: Games::new(test_folder()), game: Arc::new(Mutex::new(Game::new("a tarot reading", size))), asked: Mutex::default(), played: AtomicUsize::new(0),
            ask: Box::new(|_, bench, question, stop| bench.codex.ask(question, None, &|_| {}, stop)), play: Box::new(good),
        }
    }
    fn build(&self) -> Game {
        self.build_until(&Stop::default())
    }
    fn build_until(&self, stop: &Stop) -> Game {
        build(&self.game, self, stop).unwrap();
        self.game.lock().unwrap().clone()
    }
    fn wish(&self, text: &str) {
        self.game.lock().unwrap().requests.push(text.into());
    }
}

impl Kit for Bench {
    fn ask(&self, question: &Question, hands: Option<&dyn Hands>, stop: &Stop) -> Result<Value, Fault> {
        // As the app does.
        let question = &Question { pick: self.game.lock().unwrap().pick.clone(), ..question.clone() };
        let note = |note| if let Note::Said(text) = note { self.games.change(&self.game, |g| g.say("words", text)).unwrap() };
        let count = { let mut asked = self.asked.lock().unwrap(); asked.push(question.clone()); asked.len() };
        if hands.is_some() { self.codex.ask(question, hands, &note, stop) } else { (self.ask)(count, self, question, stop) }
    }
    fn project(&self) -> Result<Project, Fault> {
        Ok(Project::new(&self.games.folder(&self.game.lock().unwrap().id)?))
    }
    fn play(&self, _: &Value, _: Option<&std::path::Path>, _: &Stop) -> Result<Tested, Fault> {
        Ok((self.play)(self.played.fetch_add(1, Ordering::SeqCst) + 1))
    }
    fn change(&self, change: &mut dyn FnMut(&mut Game)) -> Result<(), Fault> {
        self.games.change(&self.game, change)
    }
    fn note(&self, _: Note) {}
}

#[test]
fn the_ai_decides_what_kind_of_game_it_is_and_says_so() {
    for (idea, size, screens) in [("a tarot reading", "quick", "both"), ("a deep tarot story", "big", "both")] {
        let bench = Bench::new("");
        bench.game.lock().unwrap().idea = idea.into();
        let game = bench.build();
        assert_eq!((game.state.as_str(), game.size.as_str(), game.screens.as_str()), ("ready", size, screens));
        assert!(game.log[1].kind == "said" && game.log[1].text.contains("for phones and computers"));
        assert_eq!(game.plan.is_some(), size == "big");
    }
}

#[test]
fn a_person_can_choose_the_shape() {
    // Only full games can be wide, and only the small ones are always upright.
    for (idea, wants, size, shape) in [("a tarot reading", "", "quick", "portrait"), ("a tarot reading", "portrait", "quick", "portrait"), ("a tarot reading", "horizontal", "full", "horizontal"),
        ("a knot in a quiet room", "", "full", "horizontal"), ("a knot in a quiet room", "portrait", "full", "portrait")] {
        let bench = Bench::new("");
        { let mut g = bench.game.lock().unwrap(); (g.idea, g.wants) = (idea.into(), wants.into()); }
        let game = bench.build();
        assert_eq!((game.state.as_str(), game.size.as_str(), game.shape()), ("ready", size, shape), "{idea} {wants} {:?}", game.problem);
        if size == "full" {
            assert!(bench.asked.lock().unwrap().iter().filter(|q| q.text.contains("The plan:")).all(|q| q.text.contains(&format!("It is a {shape} game"))));
            assert_eq!(game.latest().unwrap().shape, shape);
        }
    }
}

#[test]
fn a_request_can_turn_a_small_game_into_a_full_one_and_back() {
    let bench = Bench::new("quick");
    let small = bench.build();
    bench.game.lock().unwrap().requests.push("I want to fly it with my mouse".into());
    let mut game = bench.build();
    assert_eq!((game.state.as_str(), game.size.as_str(), game.screens.as_str()), ("ready", "full", "desktop"), "{:?}", game.problem);
    assert!(!game.latest().unwrap().files.is_empty() && game.now.is_none() && game.requests.is_empty() && !game.unfinished());
    let asked = bench.asked.lock().unwrap();
    let plan = asked.iter().find(|q| q.text.contains("There is a smaller version already")).unwrap();
    assert!(plan.text.contains("fly it with my mouse"));
    assert!(Kit::project(&bench).unwrap().root().join("new/smaller-version.js").exists());
    assert!(game.go_back(small.versions[0].at));
    assert_eq!((game.size.as_str(), game.screens.as_str(), game.unfinished()), ("big", "both", false));
}

#[test]
fn what_a_person_adds_reaches_the_ai_with_the_request() {
    let bench = Bench::new("quick");
    let folder = Kit::project(&bench).unwrap().root().parent().unwrap().to_path_buf();
    let files = given::keep(&folder, vec![("levels.txt".into(), b"three rooms".to_vec())]).unwrap();
    bench.game.lock().unwrap().requests.push(Wish { text: "Use these levels".into(), files: files.clone(), ..Default::default() });
    let game = bench.build();
    assert_eq!(game.log.iter().find(|l| l.kind == "you").unwrap().files, files);
    let asked = bench.asked.lock().unwrap();
    assert_eq!(asked.iter().filter(|q| q.text.contains("three rooms")).count(), 1);
}

fn names(game: &Game) -> Vec<&str> {
    game.versions.iter().map(|v| v.name.as_str()).collect()
}

#[test]
fn a_big_game_is_planned_built_in_steps_and_polished_and_a_bad_step_is_thrown_away() {
    let bench = Bench::new("big");
    let game = bench.build();
    assert_eq!(game.state, "ready", "{:?}", game.problem);
    assert_eq!(names(&game), ["First version", "A darker sky", "Warmer cards", "Playing it and polishing", "Final polish"]);
    let last = game.latest().unwrap();
    let code = last.source["code"].as_str().unwrap();
    assert!(code.contains("#07041a") && code.contains("#ffe2b0") && !code.contains("nowhere") && !code.contains("sparkle"));
    assert!(last.recipe["code"].as_str().unwrap().contains("$slopTick"), "what is played has its loops held");
    assert_eq!(game.log.iter().filter(|l| l.kind == "skipped").count(), 1);
    // Each version comes with a few words for the person, which are not part of the game.
    let said: Vec<_> = game.log.iter().filter(|l| l.kind == "said" && l.version.is_some()).map(|l| (l.text.as_str(), l.version.unwrap())).collect();
    assert_eq!(said[0], ("Draw three cards and read them.", game.versions[0].at));
    assert_eq!(said.len(), game.versions.len());
    assert!(last.source.get("said").is_none() && last.recipe.get("said").is_none());
    let asked = bench.asked.lock().unwrap();
    // Later steps see the pictures of the version they start from.
    assert_eq!(asked.last().unwrap().images, [std::path::PathBuf::from("a.jpg")]);
    assert!(asked.iter().all(|q| !q.instructions.contains("{most}") && q.instructions.ends_with("ask no questions.")));
}

#[test]
fn a_request_goes_before_the_rest_of_the_plan_and_a_finished_game_takes_more() {
    let bench = Bench::new("big");
    bench.wish("a gold table");
    let game = bench.build();
    assert_eq!(names(&game)[1], "a gold table");
    let before = game.versions.len();
    bench.wish("something small");
    let mut game = bench.build();
    assert_eq!((game.versions.len(), game.requests.len()), (before + 1, 0));
    assert!(game.go_back(game.versions[before - 1].at));
    assert_eq!(game.versions.len(), before);
}

#[test]
fn a_limit_pauses_the_game_and_continuing_picks_up_where_it_stopped() {
    let mut bench = Bench::new("big");
    bench.ask = Box::new(|count, bench, question, stop| if count == 4 { Err(Fault::new("LIMIT", "Limit reached")) } else { bench.codex.ask(question, None, &|_| {}, stop) });
    let game = bench.build();
    assert_eq!((game.state.as_str(), game.problem.unwrap().code.as_str(), game.versions.len()), ("paused", "LIMIT", 1));
    // As it is after a restart.
    bench.game = Arc::new(Mutex::new(bench.games.all().remove(0)));
    let game = bench.build();
    assert_eq!((game.state.as_str(), &names(&game)[..2]), ("ready", &["First version", "A darker sky"][..]));
    // The step it was on carries on, and does not start a second time in the conversation.
    assert_eq!(game.log.iter().filter(|l| l.kind == "step" && l.text == "A darker sky").count(), 1);
    assert_eq!(game.log.iter().filter(|l| l.kind == "again").count(), 1);
}

#[test]
fn a_version_that_plays_worse_never_replaces_a_clean_one() {
    let mut bench = Bench::new("quick");
    bench.play = Box::new(|count| if count == 1 { good(1) } else { Tested { score: 1, report: "Error after 3 seconds".into(), ..Default::default() } });
    let game = bench.build();
    assert_eq!((game.state.as_str(), game.versions.len()), ("ready", 1));
}

#[test]
fn stopping_keeps_what_is_there() {
    let mut bench = Bench::new("big");
    let stop = Stop::default();
    let now = stop.clone();
    bench.play = Box::new(move |_| { now.now(); good(1) });
    let game = bench.build_until(&stop);
    assert_eq!((game.state.as_str(), game.problem.is_none()), ("paused", true));
}

#[test]
fn codex_answers_with_json_and_says_who_is_signed_in() {
    let codex = codex();
    assert_eq!(codex.account(), Ok(Some(Account { plan: Some("plus".into()) })));
    let (page, done) = codex.sign_in("").unwrap();
    assert!(page.unwrap().starts_with("https://auth.openai.com/"));
    assert_eq!(done.recv().unwrap(), Ok(()));
    let question = Question { schema: json!({ "properties": { "steps": {} } }), effort: "low", ..Default::default() };
    assert_eq!(codex.ask(&question, None, &|_| {}, &Stop::default()).unwrap()["title"], "Velvet Tarot");
    let models = codex.models();
    assert_eq!(models.iter().map(|m| (m.name.as_str(), m.usual, m.efforts.len())).collect::<Vec<_>>(), [("GPT-Big", true, 5), ("GPT-Small", false, 2)]);
    let context = Mutex::new(vec![]);
    codex.ask(&question, None, &|note| if matches!(note, Note::Context { .. } | Note::Compacting | Note::Compacted) { context.lock().unwrap().push(note) }, &Stop::default()).unwrap();
    assert_eq!(*context.lock().unwrap(), [Note::Compacting, Note::Compacted, Note::Context { used: 48_200, most: Some(400_000) }]);
    let thoughts = Mutex::new(vec![]);
    codex.ask(&question, None, &|note| if let Note::Thought(text) = note { thoughts.lock().unwrap().push(text) }, &Stop::default()).unwrap();
    assert_eq!(*thoughts.lock().unwrap(), ["Looking at the table"]);
    assert_eq!(codex.limits(), [Limit { minutes: 60, used: 42, resets: Some(4_102_444_800_000) }]);
    let why = codex.ask(&Question { text: "over the limit".into(), ..question.clone() }, None, &|_| {}, &Stop::default()).unwrap_err();
    assert_eq!((why.code.as_str(), why.until), ("LIMIT", Some(4_102_444_800_000)));
    let stop = Stop::default();
    let stopper = stop.clone();
    assert_eq!(codex.ask(&question, None, &|note| if matches!(note, Note::Written(_)) { stopper.now() }, &stop).unwrap_err().code, "STOPPED");
    assert_eq!(codex.ask(&question, None, &|_| {}, &stop).unwrap_err().code, "STOPPED");
    // It starts again after it was closed.
    codex.stop();
    assert!(codex.account().is_ok());
    let missing = Codex::new(Tool { program: "no-such-codex".into(), before: vec![] }, std::env::temp_dir());
    assert_eq!(missing.account().unwrap_err().code, "GONE");
}

#[test]
fn a_full_game_is_a_folder_and_a_step_that_breaks_it_is_undone() {
    let mut bench = Bench::new("full");
    // The app's own window looks at the folder in test/app.mjs. Here, a game that calls `nowhere` is broken.
    let folder = Kit::project(&bench).unwrap().root().to_path_buf();
    let main = folder.join("src/main.js");
    let look = main.clone();
    bench.play = Box::new(move |_| if std::fs::read_to_string(&look).unwrap().contains("nowhere") { Tested { report: "nowhere is not defined".into(), ..Default::default() } } else { good(1) });
    let mut game = bench.build();
    assert_eq!(game.state, "ready", "{:?}", game.problem);
    assert_eq!(names(&game), ["First version", "A darker sky", "Warmer cards", "Playing it and polishing", "Final polish"]);
    assert_eq!(game.title(), "Knot Works");
    let text = std::fs::read_to_string(&main).unwrap();
    assert!(!text.contains("#204060") && !text.contains("nowhere"));
    let first: Vec<_> = game.versions[0].files.iter().map(|f| f.path.as_str()).collect();
    assert_eq!(first, ["art/panel.jpg", "index.html", "lib/three.js", "notes.md", "src/main.js", "src/speed.js"]);
    assert!(game.log.iter().any(|l| l.text == "Made a picture"));
    // After the broken step, the conversation is told that the folder isn't as it left it.
    let told: Vec<_> = bench.asked.lock().unwrap().iter().filter_map(|q| q.more.clone()).filter(|m| m.contains("was put back")).collect();
    assert_eq!(told.len(), 1, "{told:?}");
    let at = game.versions[0].at;
    assert!(game.go_back(at));
    Kit::project(&bench).unwrap().restore(&game.versions[0].files).unwrap();
    assert!(std::fs::read_to_string(&main).unwrap().contains("#204060"));
}

#[test]
fn a_full_game_is_one_conversation_that_answers_questions_and_can_be_steered() {
    let mut bench = Bench::new("full");
    let game = bench.build();
    let talk = game.talk.clone().unwrap();
    assert_eq!((talk.lead.as_str(), talk.at), ("chatgpt", Some(game.latest().unwrap().at)));
    // What it says and does on the way is there to read.
    assert!(game.log.iter().any(|l| l.kind == "words" && l.text == "I’ll look at the knot first."));
    let change = game.log.iter().find(|l| l.kind == "did" && l.text == "Changed src/main.js").unwrap();
    assert!(change.more.as_ref().unwrap().starts_with("- Color('#204060')\n+ "), "{:?}", change.more);
    assert!(game.log.iter().any(|l| l.shots == ["a.jpg"]));
    // A question changes nothing.
    bench.wish("why is it a knot?");
    let asked = bench.build();
    assert_eq!((asked.versions.len(), asked.state.as_str(), asked.talk.as_ref().unwrap()), (game.versions.len(), "ready", &talk));
    assert_eq!(asked.log.iter().rev().find(|l| l.kind == "said").unwrap().text, "It is a knot because you asked for one.");
    // What is said during the work reaches it at once, unless it was meant for later.
    let (held, told) = (bench.game.clone(), AtomicUsize::new(0));
    bench.play = Box::new(move |n| {
        if told.fetch_add(1, Ordering::SeqCst) == 0 {
            held.lock().unwrap().requests = vec![Wish { text: "After that, rest".into(), later: true, ..Default::default() }, "Make it silver".into()];
        }
        good(n)
    });
    bench.wish("turn it faster");
    let steered = bench.build();
    let said: Vec<_> = steered.log.iter().filter(|l| ["you", "said"].contains(&l.kind.as_str())).map(|l| l.text.as_str()).collect();
    let place = said.iter().position(|t| *t == "turn it faster").unwrap();
    assert_eq!((said[place + 1], said[place + 3]), ("Make it silver", "After that, rest"));
    assert!(said[place + 2].contains("I heard: The player says, while you work") && said[place + 2].contains("Make it silver"));
    // After a restart the conversation is gone here, so a new one is told everything.
    bench.codex = codex();
    bench.wish("once more");
    let again = bench.build();
    assert_eq!((again.state.as_str(), again.versions.len()), ("ready", steered.versions.len() + 1), "{:?}", again.problem);
}

#[test]
fn a_first_version_the_player_was_given_early_counts() {
    let bench = Bench::new("full");
    bench.game.lock().unwrap().idea = "a knot, and share it early".into();
    let game = bench.build();
    assert_eq!(game.state, "ready", "{:?}", game.problem);
    assert_eq!(names(&game)[..2], ["While it was being made", "A darker sky"]);
}

#[test]
fn a_persistent_run_makes_the_whole_plan_at_once_and_shares_versions_on_the_way() {
    let bench = Bench::new("");
    bench.game.lock().unwrap().pick.effort = "persistent".into();
    let game = bench.build();
    assert_eq!((game.state.as_str(), game.size.as_str(), game.unfinished()), ("ready", "full", false), "{:?}", game.problem);
    assert_eq!(names(&game), ["While it was being made", "One long run"]);
    let asked = bench.asked.lock().unwrap();
    assert_eq!(asked.iter().map(|q| q.effort()).collect::<Vec<_>>(), ["low", "high", "persistent"]);
}
