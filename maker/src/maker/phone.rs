//! Games that are started on a phone, on Slop, and made here with the person's own plan. The app asks
//! Slop for them, so nothing can reach this computer by itself. It comes with the Slop account, and the
//! person can switch it off.
use super::*;
use std::collections::BTreeMap;

const EVERY: Duration = Duration::from_secs(25);

#[derive(Default)]
pub(super) struct Phone {
    on: bool,
    /// Tells Slop which computer took a game.
    id: String,
    /// Orders whose games were deleted here, for Slop to forget.
    gone: Vec<String>,
    /// Orders that could not be published, and why.
    failed: BTreeMap<String, String>,
}

impl Phone {
    pub(super) fn read(data: &Path) -> Self {
        let kept: Value = std::fs::read(data.join("phone.json")).ok().and_then(|t| serde_json::from_slice(&t).ok()).unwrap_or_default();
        let gone = kept["gone"].as_array().into_iter().flatten().filter_map(|id| id.as_str().map(Into::into)).collect();
        Self { on: kept["on"] != false, id: kept["id"].as_str().map_or_else(uuid, Into::into), gone, failed: BTreeMap::new() }
    }
    fn write(&self, data: &Path) -> Result<(), Fault> {
        Ok(write_whole(&data.join("phone.json"), json!({ "on": self.on, "id": self.id, "gone": self.gone }).to_string().as_bytes())?)
    }
}

/// How a game is going, as the phone shows it.
fn report(order: &str, game: &Game, failed: Option<&String>) -> Value {
    let out = game.published.as_ref();
    let state = match game.state.as_str() {
        "paused" if game.unfinished() => "paused",
        "ready" | "paused" if out.is_some_and(|p| Some(p.at) == game.latest().map(|v| v.at)) => "published",
        "ready" | "paused" => "ready",
        _ => "making",
    };
    let doing = game.log.iter().rev().find(|l| ["step", "you"].contains(&l.kind.as_str())).map(|l| l.text.clone());
    let note = match state {
        "making" => doing,
        "paused" => Some(match &game.problem {
            Some(p) if p.until.is_some() && game.waits => "Your plan has reached its limit. It goes on when that resets.".into(),
            Some(p) => p.message.clone(),
            None => "Paused in Slop Maker.".into(),
        }),
        _ => failed.cloned(),
    };
    let mut said = json!({ "id": order, "state": state, "title": first(game.title(), 60), "note": first(&note.unwrap_or_default(), 200), "screens": game.screens });
    if let Some(out) = out {
        said["game"] = out.id.clone().into();
    }
    if failed.is_some() {
        said["tried"] = true.into();
    }
    said
}

impl Maker {
    pub(super) fn phone_on(&self) -> bool {
        lock(&self.phone).on
    }

    pub(super) fn phone_id(&self) -> String {
        lock(&self.phone).id.clone()
    }

    /// Asks Slop for games for as long as the app runs.
    pub fn keep_phone(self: &Arc<Self>) {
        loop {
            if let Err(why) = self.ask_phone() {
                eprintln!("[phone] {}", why.message);
            }
            thread::sleep(EVERY);
        }
    }

    /// Switches it on or off.
    pub(super) fn set_phone(self: &Arc<Self>, on: bool) -> Result<(), Fault> {
        if on && lock(&self.person).session.is_none() {
            return Err(Fault::new("NOT_CONNECTED", "Connect your Slop account first."));
        }
        {
            let mut phone = lock(&self.phone);
            phone.on = on;
            phone.write(&self.data)?;
        }
        if on { self.ask_phone()? } else { self.leave_phone() }
        self.tell_state();
        Ok(())
    }

    /// Tells the phone not to count on this computer.
    pub(super) fn leave_phone(&self) {
        let session = lock(&self.person).session.clone();
        if let Some(session) = session {
            let _ = self.site.phone(&json!({ "id": lock(&self.phone).id.clone(), "off": true }), &session);
        }
    }

    pub(super) fn forget_order(&self, order: String) {
        let mut phone = lock(&self.phone);
        phone.gone.push(order);
        let _ = phone.write(&self.data);
    }

    fn orders(&self) -> HashMap<String, Held> {
        lock(&self.all).values().filter_map(|g| lock(g).order.clone().map(|order| (order, g.clone()))).collect()
    }

    fn ask_phone(self: &Arc<Self>) -> Result<(), Fault> {
        let _alone = lock(&self.asking);
        let session = lock(&self.person).session.clone();
        let Some(session) = session.filter(|_| self.phone_on()) else { return Ok(()) };
        let able = Who::ALL.into_iter().any(|who| self.ready(who).is_some());
        let (id, gone, failed) = {
            let phone = lock(&self.phone);
            (phone.id.clone(), phone.gone.iter().take(50).cloned().collect::<Vec<_>>(), phone.failed.clone())
        };
        let mine = self.orders();
        let free = AT_ONCE.saturating_sub(lock(&self.running).len());
        let mut games: Vec<(i64, Value)> = mine.iter().map(|(order, g)| { let g = lock(g); (g.created, report(order, &g, failed.get(order))) }).collect();
        // Slop takes 16 KB at most, so only the newest.
        games.sort_by_key(|(created, _)| std::cmp::Reverse(*created));
        let games: Vec<Value> = games.into_iter().take(25).map(|(_, g)| g).collect();
        let said = match self.site.phone(&json!({ "id": id, "able": able, "take": free, "games": games, "gone": gone }), &session) {
            Err(why) if why.code == "PROFILE_REQUIRED" => return self.disconnect(),
            said => said?,
        };
        {
            let mut phone = lock(&self.phone);
            phone.failed.retain(|order, _| !failed.contains_key(order));
            if !gone.is_empty() {
                phone.gone.retain(|order| !gone.contains(order));
                phone.write(&self.data)?;
            }
        }
        // It may have been switched off, or the account changed, in the meantime.
        if !self.phone_on() || lock(&self.person).session.as_ref() != Some(&session) {
            return Ok(());
        }
        let Some(orders) = said["orders"].as_array() else { return Err(fault("Slop gave an unexpected answer.")) };
        for (order, game) in &mine {
            if !orders.iter().any(|o| o["id"] == order.as_str()) {
                // The person took it back on the phone. What there is of the game stays here.
                self.stop(&lock(game).id.clone().into())?;
                self.change(game, |g| g.order = None)?;
            }
        }
        for order in orders {
            let Some(id) = order["id"].as_str() else { continue };
            match (mine.get(id), order["state"].as_str()) {
                // A game that was deleted here a moment ago is not made again.
                (None, Some("making")) if !lock(&self.phone).gone.iter().any(|g| g == id) => {
                    if let Err(why) = self.make(&order["idea"], &Value::Null, &Value::Null, Some(id.into())) {
                        eprintln!("[phone] {}", why.message);
                    }
                }
                (Some(game), Some("publish")) => {
                    let (maker, order, game, screens) = { let g = lock(game); (self.clone(), id.to_string(), g.id.clone(), g.screens.clone()) };
                    if !lock(&self.publishing).contains(&game) {
                        thread::spawn(move || {
                            if let Err(why) = maker.publish(&game.into(), &screens.into()) {
                                lock(&maker.phone).failed.insert(order, why.message);
                            }
                            let _ = maker.ask_phone();
                        });
                    }
                }
                _ => {}
            }
        }
        Ok(())
    }

    /// Games that were made on Slop itself and are not here yet.
    pub(super) fn on_slop(&self) -> Result<Value, Fault> {
        let name = lock(&self.person).username.clone().ok_or_else(|| Fault::new("NOT_CONNECTED", "Connect your Slop account first."))?;
        let here: HashSet<String> = lock(&self.all).values().filter_map(|g| lock(g).published.as_ref().map(|p| p.id.clone())).collect();
        let all = self.site.get("/api/games")?;
        let mine = |g: &&Value| g["owner"] == name.as_str() && g["source"] == "ai" && g["screens"].is_null() && g["id"].as_str().is_some_and(|id| !here.contains(id));
        Ok(all["games"].as_array().into_iter().flatten().filter(mine).map(|g| json!({ "id": g["id"], "title": g["title"] })).collect())
    }

    /// Brings a game that was made on Slop here, to go on with it. Publishing it later replaces it there.
    pub(super) fn bring(&self, id: &Value) -> Result<Value, Fault> {
        let listed = self.on_slop()?;
        let found = listed.as_array().into_iter().flatten().find(|g| &g["id"] == id).ok_or_else(|| fault("That game isn’t one of yours on Slop."))?;
        let (id, title) = (id.as_str().unwrap_or(""), found["title"].as_str().unwrap_or("Your game"));
        let mut made = rules::open(&self.site.get(&format!("/api/games/{id}/recipe"))?["recipe"])?;
        if made["recipe"].is_null() {
            return Err(fault("This game was made in an older way, so it can’t be changed here. Describe it as a new game instead."));
        }
        made["source"]["title"] = title.into();
        let mut game = Game::new(&format!("{title}. {}", made["source"]["description"].as_str().unwrap_or("")), "quick");
        game.say("step", "Brought it from Slop");
        game.say("said", "This is your game as it is on Slop. Ask for a change, and publish when you like it.");
        let at = now_millis();
        (game.pick, game.screens) = (self.usual(), "both".into());
        (game.state, game.polished) = ("ready".into(), game.rounds());
        game.versions.push(Version { source: made["source"].take(), recipe: made["recipe"].take(), score: 3, name: "From Slop".into(), at, ..Default::default() });
        game.published = Some(Published { id: id.into(), title: title.into(), url: format!("{}/g/{id}", self.site.origin), username: lock(&self.person).username.clone(), screens: String::new(), at });
        let (key, held) = (game.id.clone(), Arc::new(Mutex::new(game)));
        self.change(&held, |_| ())?;
        lock(&self.all).insert(key.clone(), held);
        self.tell_state();
        Ok(key.into())
    }
}
