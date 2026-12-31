//! What the window can do: make games, change them, and publish them.
use crate::{
    codex::{Codex, Limit},
    games::{Game, Games, Held},
    making::{self, Kit, Note, Question, Tested},
    site::Site,
    system, tools,
    update::Updater,
    util::{Fault, Stop, lock, now_millis, write_whole},
};
use serde_json::{Value, json};
use std::{
    collections::{HashMap, HashSet},
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
    thread,
    time::Duration,
};

const SITE: &str = "https://slop.tradingstack.co.uk";
const AT_ONCE: usize = 2;

/// What only a window can do.
pub trait Window: Send + Sync {
    fn tell(&self, change: Value);
    /// Plays a game where nobody sees it.
    fn play(&self, recipe: &Value, folder: &Path, stop: &Stop) -> Result<Tested, Fault>;
    fn quit(&self);
}

#[derive(Clone, Default)]
struct Ai {
    /// "checking", "missing", "downloading", "signed-out", "ready" or "failed".
    state: &'static str,
    plan: Option<String>,
    limits: Vec<Limit>,
    problem: Option<String>,
    codex: Option<Arc<Codex>>,
}

#[derive(Default)]
struct Person {
    username: Option<String>,
    session: Option<String>,
}

pub struct Maker {
    data: PathBuf,
    games: Games,
    all: Mutex<HashMap<String, Held>>,
    running: Mutex<HashMap<String, Stop>>,
    publishing: Mutex<HashSet<String>>,
    person: Mutex<Person>,
    ai: Mutex<Ai>,
    site: Site,
    window: Box<dyn Window>,
    pub updater: Updater,
    downloading: Stop,
}

fn fault(message: &str) -> Fault {
    Fault::new("FAILED", message)
}

fn words(value: &Value, most: usize) -> Result<String, Fault> {
    let text = value.as_str().unwrap_or("").trim();
    if text.is_empty() || text.chars().count() > most {
        return Err(fault(&format!("Describe it in 1 to {most} characters.")));
    }
    Ok(text.into())
}

fn brief(game: &Game) -> Value {
    json!({ "id": game.id, "title": game.title(), "state": game.state, "problem": game.problem.is_some(), "created": game.created,
        "changed": game.log.last().map_or(game.created, |l| l.at) })
}

fn view(game: &Game) -> Value {
    let (last, out) = (game.latest(), game.published.as_ref());
    let mut seen = brief(game);
    let more = json!({
        "idea": game.idea, "size": game.size, "plan": game.plan, "step": game.step, "log": game.log[game.log.len().saturating_sub(400)..],
        "requests": game.requests, "problem": game.problem, "unfinished": game.unfinished(), "waits": game.waits,
        "versions": game.versions.iter().map(|v| v.at).collect::<Vec<_>>(), "recipe": last.map(|v| &v.recipe),
        "made": last.map(|v| v.at), "publishedAt": out.map(|p| p.at), "url": out.map(|p| &p.url),
    });
    if let (Value::Object(seen), Value::Object(more)) = (&mut seen, more) {
        seen.extend(more);
    }
    seen
}

/// Building one game.
struct Work {
    maker: Arc<Maker>,
    codex: Arc<Codex>,
    game: Held,
    id: String,
}

impl Kit for Work {
    fn ask(&self, question: &Question, stop: &Stop) -> Result<Value, Fault> {
        let answer = self.codex.ask(question, &|note| self.note(note), stop);
        let maker = self.maker.clone();
        thread::spawn(move || maker.look_at_limits());
        answer
    }
    fn play(&self, recipe: &Value, stop: &Stop) -> Result<Tested, Fault> {
        self.maker.window.play(recipe, &self.maker.games.folder(&self.id)?.join("shots"), stop)
    }
    fn change(&self, change: &mut dyn FnMut(&mut Game)) -> Result<(), Fault> {
        self.maker.change(&self.game, change)
    }
    fn note(&self, note: Note) {
        let mut progress = json!({ "id": self.id });
        match note {
            // It stays in the game's log, so a person can read later how it went.
            Note::Thought(text) => return drop(self.change(&mut |g| g.say("thought", text.clone()))),
            Note::Thinking => progress["thinking"] = true.into(),
            Note::Written(count) => progress["written"] = count.into(),
            Note::Testing => progress["testing"] = true.into(),
        }
        self.maker.window.tell(json!({ "progress": progress }));
    }
}

impl Maker {
    pub fn new(data: PathBuf, window: Box<dyn Window>) -> Arc<Self> {
        let games = Games::new(data.join("games"));
        let all = games.all().into_iter().map(|g| (g.id.clone(), Arc::new(Mutex::new(g)))).collect();
        let settings: Value = std::fs::read(data.join("settings.json")).ok().and_then(|t| serde_json::from_slice(&t).ok()).unwrap_or_default();
        let session = system::read_secret(&data.join("slop-session"));
        let username = settings["username"].as_str().filter(|_| session.is_some()).map(Into::into);
        // Tests have a Slop of their own.
        let site = Site::new(&std::env::var("SLOP_MAKER_SITE").unwrap_or_else(|_| SITE.into()));
        let _ = std::fs::create_dir_all(data.join("work"));
        Arc::new(Self {
            games, all: Mutex::new(all), running: Mutex::default(), publishing: Mutex::default(), person: Mutex::new(Person { username, session }),
            ai: Mutex::new(Ai { state: "checking", ..Default::default() }), site, window, updater: Updater::new(&data), downloading: Stop::default(), data,
        })
    }

    pub fn state(&self) -> Value {
        let mut games: Vec<Value> = lock(&self.all).values().map(|g| brief(&lock(g))).collect();
        games.sort_by_key(|g| std::cmp::Reverse(g["created"].as_i64()));
        let ai = lock(&self.ai).clone();
        json!({
            "games": games, "username": lock(&self.person).username, "codex": { "state": ai.state, "plan": ai.plan, "problem": ai.problem,
                "limits": ai.limits.iter().map(|l| json!({ "minutes": l.minutes, "used": l.used, "resets": l.resets })).collect::<Vec<_>>() },
            "update": lock(&self.updater.ready).as_ref().map(|u| &u.version),
        })
    }

    fn tell_state(&self) {
        self.window.tell(json!({ "state": self.state() }));
    }

    fn set_ai(&self, state: &'static str, plan: Option<String>, problem: Option<String>) {
        {
            let mut ai = lock(&self.ai);
            (ai.state, ai.plan, ai.problem) = (state, plan, problem);
        }
        self.tell_state();
    }

    fn change<T>(&self, game: &Held, change: impl FnOnce(&mut Game) -> T) -> Result<T, Fault> {
        let result = self.games.change(game, change)?;
        let seen = view(&lock(game));
        self.window.tell(json!({ "game": seen }));
        self.tell_state();
        Ok(result)
    }

    pub fn check_codex(&self) {
        self.set_ai("checking", None, None);
        let Some(tool) = tools::find(&self.data.join("codex")) else { return self.set_ai("missing", None, None) };
        let codex = {
            let mut ai = lock(&self.ai);
            let same = ai.codex.as_ref().filter(|c| c.tool == tool).cloned();
            let codex = same.unwrap_or_else(|| Arc::new(Codex::new(tool, self.data.join("work"))));
            ai.codex = Some(codex.clone());
            codex
        };
        match codex.account() {
            Ok(Some(account)) => {
                self.set_ai("ready", account.plan, None);
                self.look_at_limits();
            }
            Ok(None) => self.set_ai("signed-out", None, None),
            Err(why) => self.set_ai("failed", None, Some(why.message)),
        }
    }

    fn look_at_limits(&self) {
        let Some(codex) = lock(&self.ai).codex.clone() else { return };
        let limits = codex.limits();
        if !limits.is_empty() && std::mem::replace(&mut lock(&self.ai).limits, limits.clone()) != limits {
            self.tell_state();
        }
    }

    /// Goes on with games that wait for the plan's limit to reset, for as long as the app runs.
    pub fn keep_going(self: &Arc<Self>) {
        loop {
            thread::sleep(Duration::from_secs(20));
            let games: Vec<Held> = lock(&self.all).values().cloned().collect();
            // A minute's grace, as clocks differ.
            let due = |g: &Game| g.state == "paused" && g.waits && g.problem.as_ref().and_then(|p| p.until).is_some_and(|t| now_millis() > t + 60_000);
            for game in games.iter().filter(|g| due(&lock(g))) {
                let _ = self.start(game);
            }
        }
    }

    /// Looks for updates for as long as the app runs.
    pub fn keep_updated(&self) {
        loop {
            if self.updater.check() {
                self.tell_state();
            }
            thread::sleep(Duration::from_secs(6 * 3600));
        }
    }

    /// Ends all work. Games that were being made can go on next time.
    pub fn close(&self) {
        lock(&self.running).values().for_each(Stop::now);
        self.downloading.now();
        let codex = lock(&self.ai).codex.take();
        if let Some(codex) = codex {
            codex.stop();
        }
    }

    fn find(&self, id: &Value) -> Result<Held, Fault> {
        lock(&self.all).get(id.as_str().unwrap_or("")).cloned().ok_or_else(|| fault("That game is gone."))
    }

    fn start(self: &Arc<Self>, game: &Held) -> Result<(), Fault> {
        let codex = {
            let ai = lock(&self.ai);
            ai.codex.clone().filter(|_| ai.state == "ready").ok_or_else(|| fault("Connect ChatGPT first."))?
        };
        let (id, stop) = (lock(game).id.clone(), Stop::default());
        {
            let mut running = lock(&self.running);
            if running.contains_key(&id) {
                return Ok(());
            }
            if running.len() >= AT_ONCE {
                return Err(fault("Two games are already being made. Wait for one to finish, or stop it."));
            }
            running.insert(id.clone(), stop.clone());
        }
        let work = Work { maker: self.clone(), codex, game: game.clone(), id };
        thread::spawn(move || {
            let _awake = system::Awake::new();
            loop {
                if let Err(why) = making::build(&work.game, &work, &stop) {
                    eprintln!("[maker] {}", why.message);
                }
                // A request may have come in while the last line was written.
                let mut running = lock(&work.maker.running);
                let more = { let g = lock(&work.game); g.state == "ready" && !g.requests.is_empty() };
                if !more {
                    running.remove(&work.id);
                    break;
                }
            }
            let problem = lock(&work.game).problem.as_ref().map(|p| p.code.clone());
            if problem.is_some_and(|code| code == "SIGNED_OUT" || code == "GONE") {
                work.maker.check_codex();
            }
            work.maker.tell_state();
        });
        Ok(())
    }

    fn create(self: &Arc<Self>, idea: &Value, size: &Value) -> Result<Value, Fault> {
        let game = Game::new(&words(idea, 2000)?, if size == "quick" { "quick" } else { "big" });
        let (id, held) = (game.id.clone(), Arc::new(Mutex::new(game)));
        lock(&self.all).insert(id.clone(), held.clone());
        if let Err(why) = self.start(&held) {
            lock(&self.all).remove(&id);
            return Err(why);
        }
        Ok(id.into())
    }

    fn ask(self: &Arc<Self>, id: &Value, wish: &Value) -> Result<Value, Fault> {
        let (game, wish) = (self.find(id)?, words(wish, 1000)?);
        // It joins the queue. A game that is being made picks it up after this step.
        self.change(&game, |g| g.requests.push(wish))?;
        self.start(&game)?;
        Ok(view(&lock(&game)))
    }

    /// Takes back a request that has not been started. False when it has been.
    fn unask(&self, id: &Value, place: &Value, wish: &Value) -> Result<Value, Fault> {
        let place = place.as_u64().unwrap_or(u64::MAX) as usize;
        let taken = self.change(&self.find(id)?, |g| {
            let there = g.requests.get(place).is_some_and(|r| Some(r.as_str()) == wish.as_str());
            if there {
                g.requests.remove(place);
            }
            there
        })?;
        Ok(taken.into())
    }

    fn stop(&self, id: &Value) -> Result<(), Fault> {
        let game = self.find(id)?;
        if let Some(stop) = lock(&self.running).get(id.as_str().unwrap_or("")).cloned() {
            // Someone who stops a request no longer wants it. The plan's own steps can go on later.
            lock(&game).now = None;
            stop.now();
        }
        Ok(())
    }

    fn back(&self, id: &Value, at: &Value) -> Result<Value, Fault> {
        let game = self.find(id)?;
        if lock(&self.running).contains_key(id.as_str().unwrap_or("")) {
            return Err(fault("Stop the game first."));
        }
        self.change(&game, |g| {
            if g.go_back(at.as_i64().unwrap_or(0)) {
                g.say("back", "Went back to an earlier version.");
            }
        })?;
        Ok(view(&lock(&game)))
    }

    fn remove(&self, id: &Value) -> Result<(), Fault> {
        self.find(id)?;
        let id = id.as_str().unwrap_or("");
        if let Some(stop) = lock(&self.running).get(id) {
            stop.now();
        }
        // A stopping build writes its last lines before the folder goes.
        while lock(&self.running).contains_key(id) {
            thread::sleep(Duration::from_millis(50));
        }
        lock(&self.all).remove(id);
        self.games.remove(id)?;
        self.tell_state();
        Ok(())
    }

    fn publish(&self, id: &Value) -> Result<Value, Fault> {
        let game = self.find(id)?;
        let (username, session) = {
            let person = lock(&self.person);
            person.username.clone().zip(person.session.clone()).ok_or_else(|| Fault::new("NOT_CONNECTED", "Connect your Slop account first."))?
        };
        let (version, before, sent) = {
            let g = lock(&game);
            // A game made under another username is a new game for this one.
            let mine = g.published.clone().filter(|p| p.username.as_ref() == Some(&username));
            (g.latest().cloned().ok_or_else(|| fault("There is no version to publish yet."))?, mine, g.sent.clone())
        };
        let id = id.as_str().unwrap_or("").to_string();
        if !lock(&self.publishing).insert(id.clone()) {
            return Err(fault("This game is already being published."));
        }
        let out = self.site.publish(&version.source, before.as_ref().map(|p| p.id.as_str()), sent.as_ref(), &session, &|sent| self.games.change(&game, |g| g.sent = sent));
        lock(&self.publishing).remove(&id);
        match out {
            Ok(mut out) => {
                (out.username, out.at) = (Some(username.clone()), version.at);
                self.change(&game, |g| {
                    g.say("published", format!("{}{} as @{username}.", if before.is_some() { "Published the new version of " } else { "Published " }, out.title));
                    g.published = Some(out);
                })?;
                Ok(view(&lock(&game)))
            }
            Err(why) => {
                if why.code == "PROFILE_REQUIRED" {
                    self.disconnect()?;
                }
                Err(why)
            }
        }
    }

    fn connect(&self, code: &Value) -> Result<Value, Fault> {
        let (username, session) = self.site.connect(code.as_str().unwrap_or(""))?;
        write_whole(&self.data.join("settings.json"), json!({ "username": username }).to_string().as_bytes())?;
        system::keep_secret(&self.data.join("slop-session"), &session)?;
        *lock(&self.person) = Person { username: Some(username.clone()), session: Some(session) };
        self.tell_state();
        Ok(username.into())
    }

    fn disconnect(&self) -> Result<(), Fault> {
        *lock(&self.person) = Person::default();
        let _ = std::fs::remove_file(self.data.join("slop-session"));
        self.tell_state();
        Ok(())
    }

    fn get_codex(&self) {
        self.set_ai("downloading", None, None);
        let shown = Mutex::new(0.0);
        let progress = |part: f64| {
            let mut shown = lock(&shown);
            if part - *shown > 0.01 {
                *shown = part;
                self.window.tell(json!({ "download": part }));
            }
        };
        match tools::download(&self.data.join("codex"), &progress, &self.downloading) {
            Ok(()) => self.check_codex(),
            Err(why) => self.set_ai("missing", None, Some(why.message)),
        }
    }

    fn sign_in(self: &Arc<Self>) -> Result<(), Fault> {
        let codex = lock(&self.ai).codex.clone().ok_or_else(|| fault("Set up Codex first."))?;
        let (page, done) = codex.sign_in()?;
        let host = page.strip_prefix("https://").and_then(|p| p.split('/').next()).unwrap_or("");
        if !["openai.com", "chatgpt.com"].iter().any(|ours| host == *ours || host.ends_with(&format!(".{ours}"))) {
            return Err(fault("Codex gave an unexpected sign-in page."));
        }
        system::open(&page);
        let maker = self.clone();
        thread::spawn(move || {
            let _ = done.recv_timeout(Duration::from_secs(1800));
            maker.check_codex();
        });
        Ok(())
    }

    fn open_link(&self, kind: &Value, id: &Value) -> Result<(), Fault> {
        match kind.as_str() {
            Some("site") => system::open(&self.site.origin),
            Some("game") => {
                let game = self.find(id)?;
                let page = lock(&game).published.as_ref().map(|p| p.id.clone()).filter(|id| id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-'));
                system::open(&format!("{}/g/{}", self.site.origin, page.ok_or_else(|| fault("That game isn’t on Slop."))?));
            }
            _ => {}
        }
        Ok(())
    }

    /// Something the window asks for. This can take a while.
    pub fn act(self: &Arc<Self>, name: &str, args: &[Value]) -> Result<Value, Fault> {
        let arg = |n: usize| args.get(n).unwrap_or(&Value::Null);
        let done = |()| Value::Null;
        match name {
            "state" => Ok(self.state()),
            "game" => Ok(view(&lock(&*self.find(arg(0))?))),
            "create" => self.create(arg(0), arg(1)),
            "ask" => self.ask(arg(0), arg(1)),
            "resume" => self.start(&self.find(arg(0))?).map(done),
            "stop" => self.stop(arg(0)).map(done),
            "unask" => self.unask(arg(0), arg(1), arg(2)),
            "wait" => self.change(&self.find(arg(0))?, |g| g.waits = args.get(1) == Some(&Value::Bool(true))).map(done),
            "back" => self.back(arg(0), arg(1)),
            "remove" => self.remove(arg(0)).map(done),
            "publish" => self.publish(arg(0)),
            "connect" => self.connect(arg(0)),
            "disconnect" => self.disconnect().map(done),
            "checkCodex" => Ok(done(self.check_codex())),
            "getCodex" => Ok(done(self.get_codex())),
            "signIn" => self.sign_in().map(done),
            "openLink" => self.open_link(arg(0), arg(1)).map(done),
            "update" => {
                self.updater.install(true)?;
                self.window.quit();
                Ok(Value::Null)
            }
            _ => Err(fault("Slop Maker can’t do that.")),
        }
    }
}

/// How long a test may take before the game counts as stuck.
pub const TEST_LIMIT: Duration = Duration::from_secs(95);

/// Saves the pictures a test took.
pub fn save_shots(folder: &Path, shots: &Value) -> Vec<PathBuf> {
    use base64::{Engine, prelude::BASE64_STANDARD};
    let save = |(n, shot): (usize, &Value)| {
        let bytes = BASE64_STANDARD.decode(shot.as_str()?.strip_prefix("data:image/jpeg;base64,")?).ok()?;
        // A game draws these, so look that they are what they say.
        if !bytes.starts_with(&[0xff, 0xd8, 0xff]) || bytes.len() > 4 << 20 {
            return None;
        }
        let file = folder.join(format!("{}-{n}.jpg", now_millis()));
        write_whole(&file, &bytes).ok()?;
        Some(file)
    };
    shots.as_array().into_iter().flatten().take(4).enumerate().filter_map(save).collect()
}
