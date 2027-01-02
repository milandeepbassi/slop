//! What the window can do: make games, change them, and publish them.
mod chat;
mod phone;

use crate::{
    ai::{Ai, EFFORTS, Limit, Model, Pick, Who},
    claude::Claude,
    codex::Codex,
    games::{Game, Games, Held, Published, Version, Wish},
    given,
    making::{self, Hands, Kit, Note, Question, Tested},
    project::{self, Project},
    rules,
    site::Site,
    system, tools,
    update::Updater,
    util::{Fault, Stop, first, lock, now_millis, uuid, write_whole},
    voice,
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
    /// `root` is the folder of a full game. Pictures go into `folder`.
    fn play(&self, recipe: &Value, root: Option<&Path>, folder: &Path, stop: &Stop) -> Result<Tested, Fault>;
    fn quit(&self);
}

#[derive(Clone, Default)]
struct Mind {
    /// "checking", "missing", "downloading", "signed-out", "ready" or "failed".
    state: &'static str,
    plan: Option<String>,
    limits: Vec<Limit>,
    models: Vec<Model>,
    problem: Option<String>,
    ai: Option<Arc<dyn Ai>>,
}

#[derive(Default)]
struct Person {
    username: Option<String>,
    session: Option<String>,
}

/// A code that is on screen, waiting for someone to allow it on Slop.
struct Linking {
    page: String,
    secret: String,
}

pub struct Maker {
    data: PathBuf,
    games: Games,
    all: Mutex<HashMap<String, Held>>,
    running: Mutex<HashMap<String, Stop>>,
    publishing: Mutex<HashSet<String>>,
    person: Mutex<Person>,
    phone: Mutex<phone::Phone>,
    /// What each game's AI is doing right now, for the phone.
    doing: Mutex<HashMap<String, String>>,
    /// Slop is asked for games one time at a time, so none is made twice.
    asking: Mutex<()>,
    minds: [Mutex<Mind>; 2],
    site: Site,
    window: Box<dyn Window>,
    pub updater: Updater,
    linking: Mutex<Option<Linking>>,
    downloading: Stop,
    /// What new games start with.
    pick: Mutex<Pick>,
    /// How much of the voice model is here while it downloads.
    voice: Mutex<Option<f64>>,
    ears: voice::Ears,
}

fn fault(message: &str) -> Fault {
    Fault::new("FAILED", message)
}

fn words(value: &Value, most: usize, files: bool) -> Result<String, Fault> {
    let text = value.as_str().unwrap_or("").trim();
    if text.is_empty() && files {
        return Ok("Use what I added.".into());
    }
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
        "idea": game.idea, "files": game.files, "size": game.size, "lead": Who::from(&game.pick.lead).id(), "model": game.pick.model, "effort": game.pick.effort, "context": game.context, "phone": game.order.is_some(), "plan": game.plan, "step": game.step, "log": game.log[game.log.len().saturating_sub(400)..],
        "requests": game.requests, "problem": game.problem, "unfinished": game.unfinished(), "waits": game.waits,
        "versions": game.versions.iter().map(|v| v.at).collect::<Vec<_>>(), "recipe": last.map(|v| if !v.files.is_empty() { json!({ "full": format!("{}.{}", game.id, v.at) }) } else { v.recipe.clone() }),
        "made": last.map(|v| v.at), "publishedAt": out.map(|p| p.at), "url": out.map(|p| &p.url), "screens": out.map(|p| &p.screens), "meant": game.screens, "shape": if game.size.is_empty() && !game.wants.is_empty() { &game.wants } else { game.shape() },
    });
    if let (Value::Object(seen), Value::Object(more)) = (&mut seen, more) {
        seen.extend(more);
    }
    seen
}

/// Building one game.
struct Work {
    maker: Arc<Maker>,
    game: Held,
    id: String,
}

impl Work {
    fn lead(&self) -> Who {
        Who::from(&lock(&self.game).pick.lead)
    }
}

impl Kit for Work {
    fn ask(&self, question: &Question, hands: Option<&dyn Hands>, stop: &Stop) -> Result<Value, Fault> {
        // The person may have chosen another one since the last piece of work.
        let pick = lock(&self.game).pick.clone();
        let lead = Who::from(&pick.lead);
        let ai = self.maker.ready(lead).ok_or_else(|| Fault::new("GONE", format!("{} isn’t connected.", lead.name())))?;
        let answer = ai.ask(&Question { pick, ..question.clone() }, hands, &|note| self.note(note), stop);
        self.maker.look_soon(lead);
        answer
    }
    fn partner(&self) -> Option<Who> {
        let other = self.lead().other();
        self.maker.ready(other).map(|_| other)
    }
    fn ask_partner(&self, other: Who, question: &Question, hands: &dyn Hands, stop: &Stop) -> Result<Value, Fault> {
        let ai = self.maker.ready(other).ok_or_else(|| Fault::new("GONE", "It isn’t connected."))?;
        // Its conversation is its own, so how much that holds is not shown.
        let answer = ai.ask(question, Some(hands), &|note| if !matches!(note, Note::Context { .. }) { self.note(note) }, stop);
        self.maker.look_soon(other);
        answer
    }
    fn project(&self) -> Result<Project, Fault> {
        Ok(Project::new(&self.maker.games.folder(&self.id)?))
    }
    fn play(&self, recipe: &Value, root: Option<&Path>, stop: &Stop) -> Result<Tested, Fault> {
        // A full game is tried in a window of its own shape.
        let mut recipe = recipe.clone();
        if root.is_some() {
            recipe["shape"] = lock(&self.game).shape().into();
        }
        self.maker.window.play(&recipe, root, &self.maker.games.folder(&self.id)?.join("shots"), stop)
    }
    fn change(&self, change: &mut dyn FnMut(&mut Game)) -> Result<(), Fault> {
        self.maker.change(&self.game, change)
    }
    fn note(&self, note: Note) {
        let doing = match &note {
            Note::Doing(text) => Some(text.to_string()),
            Note::Written(_) | Note::Words(_) => Some("Writing".into()),
            Note::Testing => Some("Playing it to find problems".into()),
            Note::Compacting => Some("Compacting the conversation to make room".into()),
            Note::Context { .. } | Note::Said(_) => None,
            _ => Some("Thinking".into()),
        };
        if let Some(doing) = doing {
            lock(&self.maker.doing).insert(self.id.clone(), doing);
        }
        let mut progress = json!({ "id": self.id });
        match note {
            // It stays in the game's log, so a person can read later how it went.
            Note::Thought(text) => return drop(self.change(&mut |g| g.say("thought", text.clone()))),
            Note::Thinking => progress["thinking"] = true.into(),
            Note::Said(text) => return drop(self.change(&mut |g| g.say("words", first(text.trim(), 4000)))),
            Note::Words(text) => progress["words"] = first(&text, 4000).into(),
            Note::Written(count) => progress["written"] = count.into(),
            Note::Doing(text) => progress["doing"] = text.into(),
            Note::Testing => progress["testing"] = true.into(),
            Note::Compacting => progress["compacting"] = true.into(),
            Note::Compacted => return drop(self.change(&mut |g| g.say("work", "Compacted the conversation to make room"))),
            Note::Context { used, most } => {
                let context = (used, most.or(lock(&self.game).context.and_then(|c| c.1)));
                lock(&self.game).context = Some(context);
                return self.maker.window.tell(json!({ "context": { "id": self.id, "held": context } }));
            }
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
        let pick = serde_json::from_value(settings["pick"].clone()).unwrap_or_default();
        let username = settings["username"].as_str().filter(|_| session.is_some()).map(Into::into);
        // Tests have a Slop of their own.
        let site = Site::new(&std::env::var("SLOP_MAKER_SITE").unwrap_or_else(|_| SITE.into()));
        let _ = std::fs::create_dir_all(data.join("work"));
        Arc::new(Self {
            games, all: Mutex::new(all), running: Mutex::default(), publishing: Mutex::default(), person: Mutex::new(Person { username, session }), phone: Mutex::new(phone::Phone::read(&data)), asking: Mutex::default(), doing: Mutex::default(),
            minds: [(); 2].map(|()| Mutex::new(Mind { state: "checking", ..Default::default() })), site, window, updater: Updater::new(&data), linking: Mutex::default(), downloading: Stop::default(), pick: Mutex::new(pick), voice: Mutex::default(), ears: voice::Ears::new(data.join("voice"), system::hearing()), data,
        })
    }

    pub fn state(&self) -> Value {
        let mut games: Vec<Value> = lock(&self.all).values().map(|g| brief(&lock(g))).collect();
        games.sort_by_key(|g| std::cmp::Reverse(g["created"].as_i64()));
        let mind = |who| {
            let ai = lock(self.mind(who)).clone();
            json!({ "state": ai.state, "plan": ai.plan, "problem": ai.problem, "models": ai.models, "limits": ai.limits.iter().map(|l| json!({ "minutes": l.minutes, "used": l.used, "resets": l.resets })).collect::<Vec<_>>() })
        };
        json!({
            "games": games, "username": lock(&self.person).username, "phone": self.phone_on(), "chatgpt": mind(Who::ChatGpt), "claude": mind(Who::Claude),
            "update": lock(&self.updater.ready).as_ref().map(|u| &u.version), "version": crate::update::VERSION,
            // What a release is made with. Without it, the app may be tried without an account.
            "pick": *lock(&self.pick), "voice": match *lock(&self.voice) { Some(_) => "downloading", None if self.ears.ready() => "ready", None if self.ears.can_get_apple() => "apple", None => "missing" },
        })
    }

    fn tell_state(&self) {
        self.window.tell(json!({ "state": self.state() }));
    }

    fn mind(&self, who: Who) -> &Mutex<Mind> {
        &self.minds[who as usize]
    }

    /// The AI, if it can be used now.
    fn ready(&self, who: Who) -> Option<Arc<dyn Ai>> {
        let mind = lock(self.mind(who));
        mind.ai.clone().filter(|_| mind.state == "ready")
    }

    fn set_ai(&self, who: Who, state: &'static str, plan: Option<String>, problem: Option<String>) {
        {
            let mut ai = lock(self.mind(who));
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

    pub fn check(&self, who: Who) {
        self.set_ai(who, "checking", None, None);
        let found = match who { Who::ChatGpt => tools::find(&self.data.join("codex")), Who::Claude => tools::find_claude() };
        let Some(tool) = found else { return self.set_ai(who, "missing", None, None) };
        let ai = {
            let mut mind = lock(self.mind(who));
            let same = mind.ai.as_ref().filter(|c| *c.tool() == tool).cloned();
            let work = self.data.join("work");
            let ai = same.unwrap_or_else(|| match who { Who::ChatGpt => Arc::new(Codex::new(tool, work)), Who::Claude => Arc::new(Claude::new(tool, work)) });
            mind.ai = Some(ai.clone());
            ai
        };
        match ai.account() {
            Ok(Some(account)) => {
                self.set_ai(who, "ready", account.plan, None);
                let models = ai.models();
                if !models.is_empty() {
                    lock(self.mind(who)).models = models;
                    self.tell_state();
                }
                self.look_at_limits(who);
            }
            Ok(None) => self.set_ai(who, "signed-out", None, None),
            Err(why) => self.set_ai(who, "failed", None, Some(why.message)),
        }
    }

    fn look_at_limits(&self, who: Who) {
        let Some(ai) = lock(self.mind(who)).ai.clone() else { return };
        let limits = ai.limits();
        if !limits.is_empty() && std::mem::replace(&mut lock(self.mind(who)).limits, limits.clone()) != limits {
            self.tell_state();
        }
    }

    fn look_soon(self: &Arc<Self>, who: Who) {
        let maker = self.clone();
        thread::spawn(move || maker.look_at_limits(who));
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

    /// Gives the number of the update that is ready, or nothing if this is the newest version.
    fn check_updates(&self, asked: bool) -> Result<Option<String>, Fault> {
        let before = lock(&self.updater.ready).clone();
        let found = self.updater.check(asked)?;
        if before != *lock(&self.updater.ready) {
            self.tell_state();
        }
        Ok(found)
    }

    /// Looks for updates for as long as the app runs.
    pub fn keep_updated(&self) {
        loop {
            if let Err(why) = self.check_updates(false) {
                eprintln!("[update] {}", why.message);
            }
            thread::sleep(Duration::from_secs(6 * 3600));
        }
    }

    /// Ends all work. Games that were being made can go on next time.
    pub fn close(&self) {
        lock(&self.running).values().for_each(Stop::now);
        self.downloading.now();
        for mind in &self.minds {
            let ai = lock(mind).ai.take();
            if let Some(ai) = ai {
                ai.stop();
            }
        }
    }

    fn find(&self, id: &Value) -> Result<Held, Fault> {
        lock(&self.all).get(id.as_str().unwrap_or("")).cloned().ok_or_else(|| fault("That game is gone."))
    }

    fn start(self: &Arc<Self>, game: &Held) -> Result<(), Fault> {
        let lead = Who::from(&lock(game).pick.lead);
        if self.ready(lead).is_none() {
            return Err(fault(&format!("Connect {} first.", lead.name())));
        }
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
        let work = Work { maker: self.clone(), game: game.clone(), id };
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
            // Someone who is out can't press Continue here.
            let waits = { let g = lock(&work.game); g.order.is_some() && g.state == "paused" && g.problem.as_ref().is_some_and(|p| p.until.is_some()) };
            if waits {
                let _ = work.maker.change(&work.game, |g| g.waits = true);
            }
            let problem = lock(&work.game).problem.as_ref().map(|p| p.code.clone());
            if problem.is_some_and(|code| code == "SIGNED_OUT" || code == "GONE") {
                work.maker.check(work.lead());
            }
            work.maker.tell_state();
        });
        Ok(())
    }

    /// The chosen AI, or the one that is there.
    fn usual(&self) -> Pick {
        let pick = lock(&self.pick).clone();
        let chosen = Who::from(&pick.lead);
        if self.ready(chosen).is_some() || self.ready(chosen.other()).is_none() {
            return Pick { lead: chosen.id().into(), ..pick };
        }
        Pick { lead: chosen.other().id().into(), ..Default::default() }
    }

    fn make(self: &Arc<Self>, idea: &Value, files: &Value, shape: &Value, order: Option<String>) -> Result<Value, Fault> {
        let files = given::read(files)?;
        let mut game = Game::new(&words(idea, 8000, !files.is_empty())?, "");
        (game.pick, game.order) = (self.usual(), order);
        game.wants = shape.as_str().filter(|s| ["portrait", "horizontal"].contains(s)).unwrap_or("").into();
        if self.ready(Who::from(&game.pick.lead)).is_none() {
            return Err(fault("Connect ChatGPT or Claude first."));
        }
        game.files = given::keep(&self.games.folder(&game.id)?, files)?;
        let (id, held) = (game.id.clone(), Arc::new(Mutex::new(game)));
        lock(&self.all).insert(id.clone(), held.clone());
        if let Err(why) = self.start(&held) {
            lock(&self.all).remove(&id);
            let _ = self.games.remove(&id);
            return Err(why);
        }
        Ok(id.into())
    }

    fn ask(self: &Arc<Self>, id: &Value, wish: &Value, files: &Value, later: &Value) -> Result<Value, Fault> {
        let (game, folder) = (self.find(id)?, self.games.folder(id.as_str().unwrap_or(""))?);
        let (mut kept, new) = (given::kept(&folder, files), given::read(files)?);
        let text = words(wish, 8000, !new.is_empty() || !kept.is_empty())?;
        kept.extend(given::keep(&folder, new)?);
        let wish = Wish { text, files: kept, later: later == &Value::Bool(true) };
        // It joins the queue. A game that is being made picks it up after this step.
        self.change(&game, |g| g.requests.push(wish))?;
        self.start(&game)?;
        Ok(view(&lock(&game)))
    }

    /// Chooses the AI, its model and how hard it thinks: for one game, and for new ones from then on. A game
    /// that is being made goes on with it at its next question.
    fn choose(&self, id: &Value, pick: &Value) -> Result<Value, Fault> {
        let who = Who::from(pick["lead"].as_str().unwrap_or(""));
        if self.ready(who).is_none() {
            return Err(fault(&format!("Connect {} first.", who.name())));
        }
        let (model, effort) = (pick["model"].as_str().unwrap_or(""), pick["effort"].as_str().unwrap_or(""));
        let known = model.is_empty() || lock(self.mind(who)).models.iter().any(|m| m.id == model);
        if !known || !(effort.is_empty() || EFFORTS.contains(&effort)) {
            return Err(fault("That model can’t be used now."));
        }
        let pick = Pick { lead: who.id().into(), model: model.into(), effort: effort.into() };
        *lock(&self.pick) = pick.clone();
        self.keep_settings()?;
        self.tell_state();
        if id.is_null() {
            return Ok(Value::Null);
        }
        let game = self.find(id)?;
        self.change(&game, |g| {
            if g.pick.lead != pick.lead {
                (g.problem, g.waits, g.context) = (None, false, None);
            }
            g.pick = pick;
        })?;
        Ok(view(&lock(&game)))
    }

    fn keep_settings(&self) -> Result<(), Fault> {
        let settings = json!({ "username": lock(&self.person).username, "pick": *lock(&self.pick) });
        Ok(write_whole(&self.data.join("settings.json"), settings.to_string().as_bytes())?)
    }

    /// Newer Macs can turn speech into text by themselves.
    pub fn look_for_voice(&self) {
        if self.ears.look() != voice::Apple::Missing {
            self.tell_state();
        }
    }

    fn get_voice(&self) -> Result<(), Fault> {
        if lock(&self.voice).replace(0.0).is_some() {
            return Ok(());
        }
        self.tell_state();
        let progress = |part: f64| {
            let mut shown = lock(&self.voice);
            if shown.is_some_and(|s| part - s > 0.01) {
                *shown = Some(part);
                self.window.tell(json!({ "voice": part }));
            }
        };
        let got = if self.ears.can_get_apple() { self.ears.get_apple() } else { voice::download(&self.data.join("voice"), &progress, &self.downloading) };
        *lock(&self.voice) = None;
        self.tell_state();
        got
    }

    /// A piece of what the person says, and the words so far.
    fn hear(&self, id: &Value, rate: &Value, sound: &Value, last: &Value) -> Result<Value, Fault> {
        use base64::{Engine, prelude::BASE64_STANDARD};
        let sound = BASE64_STANDARD.decode(sound.as_str().unwrap_or("")).map_err(|_| fault("The recording can’t be read."))?;
        let could = self.ears.ready();
        let heard = self.ears.hear(id.as_str().unwrap_or(""), rate.as_u64().unwrap_or(0) as usize, &sound, last == &Value::Bool(true));
        if could && !self.ears.ready() {
            self.tell_state();
        }
        Ok(heard?.into())
    }

    /// A picture the person added to a game.
    pub fn given(&self, id: &str, name: &str) -> Option<Vec<u8>> {
        given::seen(&self.games.folder(id).ok()?, name)
    }

    /// A picture a test took.
    pub fn seen(&self, id: &str, name: &str) -> Option<Vec<u8>> {
        let plain = name.strip_suffix(".jpg")?.bytes().all(|b| b.is_ascii_digit() || b == b'-');
        if plain { std::fs::read(self.games.folder(id).ok()?.join("shots").join(name)).ok() } else { None }
    }

    /// Takes back a request that has not been started. False when it has been.
    fn unask(&self, id: &Value, place: &Value, wish: &Value) -> Result<Value, Fault> {
        let place = place.as_u64().unwrap_or(u64::MAX) as usize;
        let taken = self.change(&self.find(id)?, |g| {
            let there = g.requests.get(place).is_some_and(|r| Some(r.text.as_str()) == wish.as_str());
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
        let files = self.change(&game, |g| {
            if !g.go_back(at.as_i64().unwrap_or(0)) {
                return None;
            }
            g.say("back", "Went back to an earlier version.");
            g.about = g.latest().filter(|v| !v.files.is_empty()).map(|v| v.source.clone()).unwrap_or_default();
            g.latest().filter(|v| !v.files.is_empty()).map(|v| v.files.clone())
        })?;
        if let Some(files) = files {
            Project::new(&self.games.folder(id.as_str().unwrap_or(""))?).restore(&files)?;
        }
        Ok(view(&lock(&game)))
    }

    /// A file of one version of a full game. `game` is its ID and when that version was made.
    pub fn file(&self, game: &str, path: &str) -> Option<Vec<u8>> {
        let (id, at) = game.split_once('.')?;
        let (held, at) = (self.find(&id.into()).ok()?, at.parse::<i64>().ok()?);
        let hash = lock(&held).versions.iter().find(|v| v.at == at)?.files.iter().find(|f| f.path == path)?.hash.clone();
        Project::new(&self.games.folder(id).ok()?).read(&hash)
    }

    fn remove(&self, id: &Value) -> Result<(), Fault> {
        let order = lock(&*self.find(id)?).order.clone();
        let id = id.as_str().unwrap_or("");
        if let Some(stop) = lock(&self.running).get(id) {
            stop.now();
        }
        // A stopping build writes its last lines before the folder goes.
        while lock(&self.running).contains_key(id) {
            thread::sleep(Duration::from_millis(50));
        }
        if let Some(order) = order {
            self.forget_order(order);
        }
        lock(&self.all).remove(id);
        self.games.remove(id)?;
        self.tell_state();
        Ok(())
    }

    fn publish(&self, id: &Value, screens: &Value) -> Result<Value, Fault> {
        let game = self.find(id)?;
        let (username, session) = {
            let person = lock(&self.person);
            person.username.clone().zip(person.session.clone()).ok_or_else(|| Fault::new("NOT_CONNECTED", "Connect your Slop account first."))?
        };
        let (version, before, sent) = {
            let g = lock(&game);
            // A game made under another username is a new game for this one.
            let version = g.latest().cloned().ok_or_else(|| fault("There is no version to publish yet."))?;
            // So is a full game that was a smaller one when it was published: Slop keeps the two apart.
            let mine = g.published.clone().filter(|p| p.username.as_ref() == Some(&username) && p.screens.is_empty() == version.files.is_empty());
            (version, mine, g.sent.clone())
        };
        let id = id.as_str().unwrap_or("").to_string();
        if !lock(&self.publishing).insert(id.clone()) {
            return Err(fault("This game is already being published."));
        }
        let (replaces, remember) = (before.as_ref().map(|p| p.id.as_str()), |sent| self.games.change(&game, |g| g.sent = sent));
        let out = if version.files.is_empty() {
            self.site.publish(&version.source, replaces, sent.as_ref(), &session, &remember)
        } else {
            let screens = if screens == "both" { "both" } else { "desktop" };
            self.games.folder(&id).and_then(|folder| {
                let project = Project::new(&folder);
                self.site.publish_full(&version.source, screens, &project::published(&version.files), replaces, sent.as_ref(), &session, &remember,
                    &|file| project.read(&file.hash), &|there, all| self.window.tell(json!({ "sending": { "id": id, "there": there, "all": all } })))
            })
        };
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

    /// Changes where a published full game can be played, without sending it again.
    fn screens(&self, id: &Value, to: &Value) -> Result<Value, Fault> {
        let game = self.find(id)?;
        let session = lock(&self.person).session.clone().ok_or_else(|| Fault::new("NOT_CONNECTED", "Connect your Slop account first."))?;
        let to = if to == "both" { "both" } else { "desktop" };
        let out = lock(&game).published.clone().ok_or_else(|| fault("Publish the game first."))?;
        self.site.screens(&out.id, to, &session)?;
        self.change(&game, |g| if let Some(out) = &mut g.published { out.screens = to.into() })?;
        Ok(view(&lock(&game)))
    }

    /// A new code to show, and the same as a QR code that opens Slop.
    fn link(&self) -> Result<Value, Fault> {
        let (code, secret) = self.site.link()?;
        let page = format!("{}/#slop-maker={}", self.site.origin, code.replace('-', ""));
        let drawn = qrcodegen::QrCode::encode_text(&page, qrcodegen::QrCodeEcc::Medium).map_err(|_| fault("The code can’t be shown."))?;
        let dark = (0..drawn.size()).flat_map(|y| (0..drawn.size()).map(move |x| (x, y))).filter(|(x, y)| drawn.get_module(*x, *y));
        let path: String = dark.map(|(x, y)| format!("M{x} {y}h1v1h-1z")).collect();
        *lock(&self.linking) = Some(Linking { page, secret });
        Ok(json!({ "code": code, "size": drawn.size(), "path": path }))
    }

    /// Whether someone has allowed the code by now. The page asks this while it shows one.
    fn linked(&self) -> Result<Value, Fault> {
        let Some(secret) = lock(&self.linking).as_ref().map(|l| l.secret.clone()) else { return Ok(Value::Null) };
        let Some((username, session)) = self.site.connect(&secret)? else { return Ok(Value::Null) };
        *lock(&self.linking) = None;
        system::keep_secret(&self.data.join("slop-session"), &session)?;
        *lock(&self.person) = Person { username: Some(username.clone()), session: Some(session) };
        self.keep_settings()?;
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
        self.set_ai(Who::ChatGpt, "downloading", None, None);
        let shown = Mutex::new(0.0);
        let progress = |part: f64| {
            let mut shown = lock(&shown);
            if part - *shown > 0.01 {
                *shown = part;
                self.window.tell(json!({ "download": part }));
            }
        };
        match tools::download(&self.data.join("codex"), &progress, &self.downloading) {
            Ok(()) => self.check(Who::ChatGpt),
            Err(why) => self.set_ai(Who::ChatGpt, "missing", None, Some(why.message)),
        }
    }

    fn sign_in(self: &Arc<Self>, who: Who, how: &str) -> Result<(), Fault> {
        let ai = lock(self.mind(who)).ai.clone().ok_or_else(|| fault(&format!("Set up {} first.", who.name())))?;
        let (page, done) = ai.sign_in(how)?;
        if let Some(page) = page {
            let host = page.strip_prefix("https://").and_then(|p| p.split('/').next()).unwrap_or("");
            if !["openai.com", "chatgpt.com"].iter().any(|ours| host == *ours || host.ends_with(&format!(".{ours}"))) {
                return Err(fault("Codex gave an unexpected sign-in page."));
            }
            system::open(&page);
        }
        let maker = self.clone();
        thread::spawn(move || {
            let _ = done.recv_timeout(Duration::from_secs(1800));
            maker.check(who);
        });
        Ok(())
    }

    fn open_link(&self, kind: &Value, id: &Value) -> Result<(), Fault> {
        match kind.as_str() {
            Some("claude") => system::open("https://code.claude.com/docs/en/setup"),
            // The same page that the QR code opens.
            Some("site") => {
                let page = lock(&self.linking).as_ref().map(|l| l.page.clone());
                system::open(&page.ok_or_else(|| fault("Get a new code first."))?);
            }
            Some("game") => {
                let game = self.find(id)?;
                let page = lock(&game).published.as_ref().map(|p| p.id.clone()).filter(|id| id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-'));
                system::open(&format!("{}/g/{}", self.site.origin, page.ok_or_else(|| fault("That game isn’t on Slop."))?));
            }
            // For adding pictures, sounds and models of one's own.
            Some("folder") => {
                self.find(id)?;
                let project = Project::new(&self.games.folder(id.as_str().unwrap_or(""))?);
                std::fs::create_dir_all(project.root())?;
                system::open(&project.root().display().to_string());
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
            "create" => self.make(arg(0), arg(1), arg(2), None),
            "choose" => self.choose(arg(0), arg(1)),
            "getVoice" => self.get_voice().map(done),
            "hear" => self.hear(arg(0), arg(1), arg(2), arg(3)),
            "unhear" => Ok(done(self.ears.forget(arg(0).as_str().unwrap_or("")))),
            "prepareVoice" => self.ears.prepare().map(done),
            "ask" => self.ask(arg(0), arg(1), arg(2), arg(3)),
            "resume" => self.start(&self.find(arg(0))?).map(done),
            "stop" => self.stop(arg(0)).map(done),
            "unask" => self.unask(arg(0), arg(1), arg(2)),
            "wait" => self.change(&self.find(arg(0))?, |g| g.waits = args.get(1) == Some(&Value::Bool(true))).map(done),
            "back" => self.back(arg(0), arg(1)),
            "remove" => self.remove(arg(0)).map(done),
            "publish" => self.publish(arg(0), arg(1)),
            "screens" => self.screens(arg(0), arg(1)),
            "link" => self.link(),
            "linked" => self.linked(),
            "disconnect" => {
                self.leave_phone();
                self.disconnect().map(done)
            }
            "phone" => self.set_phone(arg(0) == &Value::Bool(true)).map(done),
            "onSlop" => self.on_slop(),
            "bring" => self.bring(arg(0)),
            "check" => Ok(done(self.check(Who::from(arg(0).as_str().unwrap_or(""))))),
            "getCodex" => Ok(done(self.get_codex())),
            "signIn" => self.sign_in(Who::from(arg(0).as_str().unwrap_or("")), arg(1).as_str().unwrap_or("")).map(done),
            "openLink" => self.open_link(arg(0), arg(1)).map(done),
            "checkUpdate" => self.check_updates(true).map(|found| json!(found)).map_err(|why| if why.message.starts_with("This is") { why } else { eprintln!("[update] {}", why.message); fault("Couldn’t check for updates. Check your connection and try again.") }),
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

/// A picture as a page gives it. A game draws these, so look that they are what they say.
pub fn jpeg(picture: &Value) -> Option<Vec<u8>> {
    use base64::{Engine, prelude::BASE64_STANDARD};
    let bytes = BASE64_STANDARD.decode(picture.as_str()?.strip_prefix("data:image/jpeg;base64,")?).ok()?;
    (bytes.starts_with(&[0xff, 0xd8, 0xff]) && bytes.len() <= 4 << 20).then_some(bytes)
}

/// Saves the pictures a test took.
pub fn save_shots(folder: &Path, shots: &Value) -> Vec<PathBuf> {
    let save = |(n, shot): (usize, &Value)| {
        let file = folder.join(format!("{}-{n}.jpg", now_millis()));
        write_whole(&file, &jpeg(shot)?).ok()?;
        Some(file)
    };
    shots.as_array().into_iter().flatten().take(6).enumerate().filter_map(save).collect()
}
