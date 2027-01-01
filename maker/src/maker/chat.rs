//! The conversations, on the person's phone. Slop gets the names of the games, and a whole conversation
//! only while the person has it open there. What they say on the phone is done here as if it was typed here.
use super::*;

const MOST_CHATS: usize = 40;
/// Slop takes 16 KB at most.
const MOST_BYTES: usize = 11_000;

/// How a game is listed. `print` leaves out what changes all the time.
fn brief_chat(game: &Game) -> (Value, String) {
    let title = first(game.title(), 60);
    let print = format!("{}\n{title}\n{}\n{}\n{:?}", game.id, game.state, game.problem.is_some(), game.order);
    let said = json!({ "id": game.id, "title": title, "state": game.state, "problem": game.problem.is_some(), "changed": game.log.last().map_or(game.created, |l| l.at), "order": game.order });
    (said, print)
}

fn line(kind: &str, text: &str, at: i64, files: &[String]) -> Value {
    let most = if ["thought", "work"].contains(&kind) { 400 } else { 2000 };
    let mut text = first(text, most).to_string();
    if text.chars().count() == most {
        text.push('…');
    }
    let mut said = json!({ "kind": kind, "text": text, "at": at });
    if !files.is_empty() {
        said["files"] = files.iter().take(10).map(|f| Value::from(first(f, 80))).collect();
    }
    said
}

/// The conversation as a phone shows it: what was said, and of the work only what is going on now.
fn whole_chat(game: &Game, doing: Option<&String>) -> Value {
    let mut lines = vec![line("you", &game.idea, game.created, &game.files)];
    let mut work: Vec<Value> = vec![];
    for l in &game.log {
        match l.kind.as_str() {
            "thought" | "work" => work.push(line(&l.kind, &l.text, l.at, &[])),
            // The phone knows only those two.
            "did" | "words" => work.push(line("work", &l.text, l.at, &[])),
            "again" => {}
            kind => {
                work.clear();
                lines.push(line(kind, &l.text, l.at, &l.files));
            }
        }
    }
    if game.state == "working" {
        lines.extend(work.split_off(work.len().saturating_sub(5)));
    }
    let requests: Vec<&str> = game.requests.iter().take(20).map(|w| first(&w.text, 300)).collect();
    let out = game.published.as_ref();
    let mut said = json!({
        "title": first(game.title(), 60), "state": game.state, "doing": doing.filter(|_| game.state == "working"), "screens": game.screens,
        "requests": requests, "plan": game.plan.as_ref().map(|p| json!({ "steps": p.steps.iter().take(12).map(|s| first(&s.name, 120)).collect::<Vec<_>>(), "done": game.step })),
        "problem": game.problem.as_ref().map(|p| json!({ "message": first(&p.message, 300), "until": p.until })), "waits": game.waits, "unfinished": game.unfinished(),
        "made": game.latest().is_some(), "published": out.is_some_and(|p| Some(p.at) == game.latest().map(|v| v.at)), "game": out.map(|p| &p.id),
    });
    // The newest lines that fit.
    let mut room = MOST_BYTES.saturating_sub(said.to_string().len());
    let fits = lines.iter().rev().take(300).take_while(|l| { let size = l.to_string().len() + 1; let fits = size <= room; room = room.saturating_sub(size); fits }).count();
    said["earlier"] = (fits < lines.len()).into();
    said["lines"] = lines.split_off(lines.len() - fits).into();
    said
}

/// What Slop has been told, so it only hears what is new.
#[derive(Default)]
struct Told {
    session: String,
    list: Vec<String>,
    /// The list as the phone last saw it, with the times.
    fresh: Option<Value>,
    chats: HashMap<String, Value>,
    looks: bool,
    watching: Vec<String>,
    /// Requests that wait here, such as for another game to finish.
    held: Vec<String>,
}

type Done = Arc<Mutex<Vec<Value>>>;

impl Maker {
    /// Keeps the conversations on the phone up to date for as long as the app runs.
    pub fn keep_chats(self: &Arc<Self>) {
        let (mut told, done, mut seen) = (Told::default(), Done::default(), HashSet::new());
        loop {
            let session = lock(&self.person).session.clone().filter(|_| self.phone_on());
            let Some(session) = session else {
                told = Told::default();
                thread::sleep(Duration::from_secs(2));
                continue;
            };
            if told.session != session {
                told = Told { session, ..Default::default() };
            }
            if let Err(why) = self.talk(&mut told, &done, &mut seen) {
                eprintln!("[chat] {}", why.message);
                // Slop may have lost what it knew, or never got it.
                told = Told::default();
                thread::sleep(Duration::from_secs(if why.code == "RATE_LIMIT" { 120 } else { 10 }));
            }
        }
    }

    fn talk(self: &Arc<Self>, told: &mut Told, done: &Done, seen: &mut HashSet<String>) -> Result<(), Fault> {
        let id = self.phone_id();
        let mut news = json!({ "id": id });
        let mut list: Vec<(Value, String)> = lock(&self.all).values().map(|g| brief_chat(&lock(g))).collect();
        list.sort_by_key(|(chat, _)| std::cmp::Reverse(chat["changed"].as_i64()));
        list.truncate(MOST_CHATS);
        let (fresh, mut prints): (Vec<Value>, Vec<String>) = list.into_iter().unzip();
        let fresh = Value::from(fresh);
        prints.sort();
        if told.fresh.is_none() || told.list != prints || told.looks && told.fresh.as_ref() != Some(&fresh) {
            news["chats"] = fresh.clone();
            (told.list, told.fresh) = (prints, Some(fresh));
        }
        for id in told.watching.clone() {
            let Ok(game) = self.find(&id.as_str().into()) else { continue };
            let body = whole_chat(&lock(&game), lock(&self.doing).get(&id));
            if told.chats.get(&id) != Some(&body) {
                // Each goes by itself, as Slop limits a request's size.
                if !news["chats"].is_null() || !news["chat"].is_null() {
                    self.site.desk(&news, &told.session)?;
                    news = json!({ "id": news["id"] });
                }
                news["chat"] = json!({ "id": id, "body": body });
                told.chats.insert(id, body);
            }
        }
        let sent: Vec<Value> = lock(done).iter().take(20).cloned().collect();
        news["done"] = sent.clone().into();
        let known: Vec<&String> = seen.iter().chain(&told.held).collect();
        news["told"] = json!({ "look": told.looks, "watching": told.watching, "asks": known });
        let said = self.site.desk(&news, &told.session)?;
        lock(done).retain(|d| !sent.contains(d));
        for one in &sent {
            seen.remove(one["id"].as_str().unwrap_or(""));
        }
        // It may have been switched off, or the account changed, in the meantime.
        if !self.phone_on() || lock(&self.person).session.as_ref() != Some(&told.session) {
            return Ok(());
        }
        told.looks = said["look"] == true;
        told.watching = said["watching"].as_array().into_iter().flatten().filter_map(|id| id.as_str().map(Into::into)).collect();
        told.held.clear();
        for ask in said["asks"].as_array().ok_or_else(|| fault("Slop gave an unexpected answer."))? {
            let Some(key) = ask["id"].as_str().filter(|key| !seen.contains(*key)) else { continue };
            // Two games are being made already, so this one waits there until one is done.
            if ["say", "resume"].contains(&ask["kind"].as_str().unwrap_or("")) && self.is_full(ask["chat"].as_str().unwrap_or("")) {
                told.held.push(key.into());
                continue;
            }
            seen.insert(key.into());
            let (maker, done, ask) = (self.clone(), done.clone(), ask.clone());
            let slow = ask["kind"] == "publish";
            let work = move || {
                let error = maker.answer_phone(&ask).err().map(|why| why.message);
                lock(&done).push(json!({ "id": ask["id"], "error": error }));
            };
            // Publishing can take minutes. The others keep their order.
            if slow {
                thread::spawn(work);
            } else {
                work();
            }
        }
        Ok(())
    }

    fn is_full(&self, id: &str) -> bool {
        let running = lock(&self.running);
        running.len() >= AT_ONCE && !running.contains_key(id)
    }

    fn answer_phone(self: &Arc<Self>, ask: &Value) -> Result<(), Fault> {
        let (id, kind) = (&ask["chat"], ask["kind"].as_str().unwrap_or(""));
        let game = self.find(id)?;
        let lead = Who::from(&lock(&game).pick.lead);
        if ["say", "resume"].contains(&kind) && self.ready(lead).is_none() {
            return Err(fault(&format!("{} isn’t connected in Slop Maker.", lead.name())));
        }
        match kind {
            "say" => self.ask(id, &ask["text"], &Value::Null, &Value::Null).map(|_| ()),
            "resume" => self.start(&game),
            "stop" => self.stop(id),
            "publish" => {
                let screens = { let g = lock(&game); g.published.as_ref().map(|p| p.screens.clone()).filter(|s| !s.is_empty()).unwrap_or_else(|| g.screens.clone()) };
                self.publish(id, &screens.into()).map(|_| ())
            }
            _ => Err(fault("Update Slop Maker to do that from your phone.")),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_long_conversation_keeps_its_newest_lines_and_the_work_going_on_now() {
        let mut game = Game::new("A lighthouse", "big");
        for n in 0..200 {
            game.say("you", format!("Wish {n} {}", "é".repeat(100)));
            game.say("work", "Wrote it");
            game.say("said", format!("Did {n}"));
        }
        game.say("you", "x".repeat(5000));
        for n in 0..8 {
            game.say("work", format!("Work {n}"));
        }
        game.state = "working".into();
        let body = whole_chat(&game, Some(&"Writing".into()));
        assert!(body.to_string().len() <= MOST_BYTES + 100, "{}", body.to_string().len());
        let lines = body["lines"].as_array().unwrap();
        assert_eq!((body["earlier"].as_bool(), body["doing"].as_str()), (Some(true), Some("Writing")));
        assert_eq!(lines.last().unwrap()["text"], "Work 7");
        assert_eq!(lines.iter().filter(|l| l["kind"] == "work").count(), 5);
        assert!(lines.iter().any(|l| l["text"].as_str().unwrap().starts_with("xxx")));
        game.state = "ready".into();
        assert!(whole_chat(&game, None)["lines"].as_array().unwrap().iter().all(|l| l["kind"] != "work"));
    }
}
