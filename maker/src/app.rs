//! The window, and the hidden one that games are tested in.
use crate::{
    ai::Who,
    maker::{Maker, TEST_LIMIT, Window, jpeg, save_shots},
    making::Tested,
    pages::{ORIGIN, full_page, page},
    project,
    system,
    util::{Fault, LOOK, Stop, hex, lock, random},
};
use serde_json::{Value, json};
use std::{
    collections::HashMap,
    path::{Path, PathBuf},
    sync::{
        Arc, Mutex, OnceLock,
        mpsc::{self, RecvTimeoutError, Sender},
    },
    thread,
    time::{Duration, Instant},
};
use tao::{
    dpi::LogicalSize,
    event::{Event, WindowEvent},
    event_loop::{ControlFlow, EventLoopBuilder, EventLoopProxy, EventLoopWindowTarget},
    window::{Theme, Window as Frame, WindowBuilder},
};
use wry::{
    WebContext, WebView, WebViewBuilder,
    http::{Request, Response},
};

enum Ui {
    /// Something changed that the page shows.
    Tell(String),
    /// Open a hidden window for this test, or close it.
    Test(String),
    Tested(String),
    #[cfg_attr(not(windows), allow(dead_code))]
    Show,
    Quit,
}

/// A game being tested: what its page asks for, and where it says how that went.
struct Job {
    recipe: String,
    /// The folder of a full game.
    root: Option<PathBuf>,
    wide: bool,
    to: Sender<Value>,
}

struct Shared {
    proxy: Mutex<EventLoopProxy<Ui>>,
    jobs: Mutex<HashMap<String, Job>>,
    /// Held by the one test that runs. Each uses the graphics card.
    turn: Mutex<()>,
}

impl Shared {
    fn send(&self, what: Ui) {
        let _ = lock(&self.proxy).send_event(what);
    }
}

struct Desk(Arc<Shared>);

impl Window for Desk {
    fn tell(&self, change: Value) {
        self.0.send(Ui::Tell(change.to_string()));
    }

    fn quit(&self) {
        self.0.send(Ui::Quit);
    }

    fn play(&self, recipe: &Value, root: Option<&Path>, folder: &Path, stop: &Stop) -> Result<Tested, Fault> {
        let _turn = loop {
            stop.check()?;
            match self.0.turn.try_lock() {
                Ok(turn) => break turn,
                Err(std::sync::TryLockError::Poisoned(turn)) => break turn.into_inner(),
                Err(_) => thread::sleep(LOOK),
            }
        };
        #[cfg(feature = "drive")]
        let began = Instant::now();
        let (token, (to, said)) = (hex(&random::<16>()), mpsc::channel());
        lock(&self.0.jobs).insert(token.clone(), Job { recipe: recipe.to_string(), root: root.map(Into::into), wide: root.is_some() && recipe["shape"] != "portrait", to });
        self.0.send(Ui::Test(token.clone()));
        let wait = |limit: Duration| {
            let end = Instant::now() + limit;
            loop {
                stop.check()?;
                match said.recv_timeout(LOOK) {
                    Ok(value) => return Ok(Some(value)),
                    Err(RecvTimeoutError::Timeout) if Instant::now() < end => {}
                    Err(_) => return Ok(None),
                }
            }
        };
        let result = wait(if root.is_some() { TEST_LIMIT + Duration::from_secs(30) } else { TEST_LIMIT }).and_then(|result| {
            // A game that never yields blocks its page, which then says nothing.
            let Some(result) = result else { return Ok(Tested { report: "The game did not respond. A loop may never end.".into(), ..Default::default() }) };
            if let Some(why) = result["failed"].as_str() {
                return Err(Fault::new("FAILED", format!("The game could not be tested: {why}")));
            }
            let score = result["score"].as_u64().unwrap_or(0).min(3) as u8;
            if root.is_some() {
                let pictures = [(project::COVER, &result["cover"]), (project::CLIP, &result["clip"])].into_iter().filter_map(|(name, p)| Some((name, jpeg(p)?))).collect();
                return Ok(Tested { score, report: result["report"].as_str().unwrap_or("").chars().take(6000).collect(), shots: save_shots(folder, &result["shots"]), pictures });
            }
            let shots = if score > 0 { wait(Duration::from_secs(90))?.map(|s| save_shots(folder, &s["shots"])).unwrap_or_default() } else { vec![] };
            Ok(Tested { score, report: result["report"].as_str().unwrap_or("").chars().take(1000).collect(), shots, ..Default::default() })
        });
        #[cfg(feature = "drive")]
        eprintln!("[test] after {:.1} s: {result:?}", began.elapsed().as_secs_f32());
        lock(&self.0.jobs).remove(&token);
        self.0.send(Ui::Tested(token));
        result
    }
}

fn reply(status: u16, kind: &str, body: Vec<u8>) -> Response<Vec<u8>> {
    Response::builder().status(status).header("Content-Type", kind).header("Cache-Control", "no-store").header("X-Content-Type-Options", "nosniff").body(body).expect("a plain reply")
}

/// Answers what a page asks for.
fn answer(maker: &Arc<Maker>, shared: &Shared, token: &str, request: &Request<Vec<u8>>) -> Response<Vec<u8>> {
    let (path, post) = (request.uri().path(), request.method() == "POST");
    let missing = || reply(404, "text/plain", b"Not found".to_vec());
    if let Some(id) = path.strip_prefix("/test/") {
        let jobs = lock(&shared.jobs);
        let Some(job) = jobs.get(id) else { return missing() };
        if post {
            let _ = job.to.send(serde_json::from_slice(request.body()).unwrap_or_default());
        }
        return reply(200, "application/json", if post { b"{}".to_vec() } else { job.recipe.clone().into_bytes() });
    }
    if let Some(name) = path.strip_prefix("/do/") {
        if !post || request.headers().get("x-maker").is_none_or(|t| t != token) {
            return missing();
        }
        #[cfg(feature = "drive")]
        if name == "driven" {
            let _ = std::fs::write(std::env::var_os("SLOP_MAKER_DRIVEN").expect("a file"), request.body());
            shared.send(Ui::Quit);
        }
        let args: Vec<Value> = serde_json::from_slice(request.body()).unwrap_or_default();
        let said = match maker.act(name, &args) {
            Ok(value) => json!({ "value": value }),
            Err(why) => json!({ "error": { "message": why.message, "code": why.code } }),
        };
        return reply(200, "application/json", said.to_string().into_bytes());
    }
    if let Some(picture) = path.strip_prefix("/given/").and_then(|p| p.split_once('/')).and_then(|(id, name)| maker.given(id, name)) {
        return reply(200, "image/jpeg", picture);
    }
    if let Some(picture) = path.strip_prefix("/seen/").and_then(|p| p.split_once('/')).and_then(|(id, name)| maker.seen(id, name)) {
        return reply(200, "image/jpeg", picture);
    }
    let found = match path.strip_prefix("/full/").and_then(|p| p.split_once('/')) {
        // A full game: as it is in its folder while it is tested, or one of its versions.
        Some((game, path)) => match game.strip_prefix("test.") {
            Some(token) => {
                let root = lock(&shared.jobs).get(token).and_then(|job| job.root.clone());
                full_page(game, path, true, |path| root.filter(|_| project::valid(path)).and_then(|root| std::fs::read(root.join(path)).ok()))
            }
            None => full_page(game, path, false, |path| maker.file(game, path)),
        },
        None => page(path, token),
    };
    let Some(page) = found.filter(|_| !post) else { return missing() };
    let mut made = reply(200, page.kind, page.body);
    made.headers_mut().insert("Content-Security-Policy", page.policy.parse().expect("a plain policy"));
    if page.game {
        made.headers_mut().insert("Access-Control-Allow-Origin", "*".parse().expect("a star"));
    }
    made
}

/// A window with one of the app's pages in it.
struct Pane {
    view: WebView,
    frame: Frame,
    /// What it shares with others like it. This goes last.
    _context: WebContext,
}

type Answer = Arc<dyn Fn(&Request<Vec<u8>>) -> Response<Vec<u8>> + Send + Sync>;

impl Pane {
    fn new(target: &EventLoopWindowTarget<Ui>, mut context: WebContext, answer: &Answer, window: WindowBuilder, path: &str) -> Result<Self, Box<dyn std::error::Error>> {
        let frame = window.build(target)?;
        let answer = answer.clone();
        let own = format!("{ORIGIN}/");
        let speaks = path.starts_with("/ui/");
        let builder = WebViewBuilder::new_with_web_context(&mut context)
            .with_asynchronous_custom_protocol("maker".into(), move |_, request, responder| {
                let answer = answer.clone();
                thread::spawn(move || responder.respond(answer(&request)));
            })
            // Nothing but the app's own pages is ever shown.
            // A Mac would slow down or stop the page of a window that is hidden.
            .with_background_throttling(wry::BackgroundThrottlingPolicy::Disabled)
            .with_navigation_handler(move |url| url.starts_with(&own))
            // For dictation. The system asks the person itself on a Mac.
            .with_permission_handler(move |kind| if speaks && kind == wry::PermissionKind::Microphone { wry::PermissionResponse::Allow } else { wry::PermissionResponse::Default })
            .with_new_window_req_handler(|_, _| wry::NewWindowResponse::Deny)
            .with_download_started_handler(|_, _| false)
            .with_background_color((0x0c, 0x0d, 0x0f, 255))
            .with_devtools(cfg!(debug_assertions))
            .with_url(format!("{ORIGIN}{path}"));
        // Once the page is there. A script given to the window earlier can get lost.
        #[cfg(feature = "drive")]
        let builder = match std::env::var_os("SLOP_MAKER_DRIVE") {
            Some(script) if speaks => builder.with_initialization_script(format!("if (window === top) addEventListener('load', () => {{\n{}\n}})", std::fs::read_to_string(script)?)),
            _ => builder,
        };
        #[cfg(not(target_os = "linux"))]
        let view = builder.build(&frame)?;
        #[cfg(target_os = "linux")]
        let view = {
            use tao::platform::unix::WindowExtUnix;
            use wry::WebViewBuilderExtUnix;
            builder.build_gtk(frame.default_vbox().ok_or("no place for the page")?)?
        };
        Ok(Self { view, frame, _context: context })
    }

    fn show(&self) {
        self.frame.set_minimized(false);
        self.frame.set_focus();
        let _ = self.view.focus();
    }
}

/// Copying, pasting and closing with the keyboard only work on a Mac when a menu has them.
#[cfg(target_os = "macos")]
fn menu() -> Option<muda::Menu> {
    use muda::{Menu, PredefinedMenuItem as Item, Submenu};
    let app = Submenu::with_items("Slop Maker", true, &[&Item::about(None, None), &Item::separator(), &Item::hide(None), &Item::hide_others(None), &Item::separator(), &Item::quit(None)]).ok()?;
    let edit = Submenu::with_items("Edit", true, &[&Item::undo(None), &Item::redo(None), &Item::separator(), &Item::cut(None), &Item::copy(None), &Item::paste(None), &Item::select_all(None)]).ok()?;
    let window = Submenu::with_items("Window", true, &[&Item::minimize(None), &Item::fullscreen(None), &Item::separator(), &Item::close_window(None)]).ok()?;
    let menu = Menu::with_items(&[&app, &edit, &window]).ok()?;
    menu.init_for_nsapp();
    Some(menu)
}

fn cannot_open(why: &dyn std::fmt::Display) -> ! {
    eprintln!("[slop-maker] the window could not be opened: {why}");
    #[cfg(windows)]
    system::windows::say(&format!("Slop Maker could not be opened. It needs Microsoft Edge WebView2.\n\n{why}"));
    std::process::exit(1)
}

/// Runs until the window is closed.
pub fn run() -> ! {
    let data = system::data_dir();
    let events = EventLoopBuilder::<Ui>::with_user_event().build();
    #[cfg(windows)]
    {
        system::name_app();
        let shower = Mutex::new(events.create_proxy());
        if !system::is_first(&data, move || drop(lock(&shower).send_event(Ui::Show))) {
            std::process::exit(0);
        }
    }
    let shared = Arc::new(Shared { proxy: Mutex::new(events.create_proxy()), jobs: Mutex::default(), turn: Mutex::default() });
    let maker = Maker::new(data.clone(), Box::new(Desk(shared.clone())));
    let token = hex(&random::<16>());
    let answer: Answer = {
        let (maker, shared) = (maker.clone(), shared.clone());
        Arc::new(move |request| answer(&maker, &shared, &token, request))
    };
    let context = WebContext::new(Some(data.join("window")));
    #[cfg(target_os = "macos")]
    let _menu = menu();

    let look = WindowBuilder::new().with_title("Slop Maker").with_inner_size(LogicalSize::new(1240.0, 860.0)).with_min_inner_size(LogicalSize::new(860.0, 620.0)).with_theme(Some(Theme::Dark));
    let main = Pane::new(&events, context, &answer, look, "/ui/index.html").unwrap_or_else(|why| cannot_open(&why));
    #[cfg(windows)]
    system::own_icon(tao::platform::windows::WindowExtWindows::hwnd(&main.frame));

    let (updating, going, calling, talking, hearing) = (maker.clone(), maker.clone(), maker.clone(), maker.clone(), maker.clone());
    for who in Who::ALL {
        let checking = maker.clone();
        thread::spawn(move || checking.check(who));
    }
    thread::spawn(move || hearing.look_for_voice());
    thread::spawn(move || updating.keep_updated());
    thread::spawn(move || going.keep_going());
    thread::spawn(move || calling.keep_phone());
    thread::spawn(move || talking.keep_chats());

    let mut tester: Option<(String, Pane)> = None;
    let closed = OnceLock::new();
    events.run(move |event, target, flow| {
        *flow = ControlFlow::Wait;
        match event {
            Event::UserEvent(Ui::Tell(change)) => {
                // It is JSON, which is also a JavaScript value.
                let _ = main.view.evaluate_script(&format!("window.makerChanged?.({change})"));
            }
            Event::UserEvent(Ui::Test(token)) => {
                // Linux gives a page no size until its window shows. Only tests run there.
                let wide = lock(&shared.jobs).get(&token).is_some_and(|job| job.wide);
                let size = if wide { LogicalSize::new(1280.0, 720.0) } else { LogicalSize::new(390.0, 760.0) };
                let look = WindowBuilder::new().with_title("Slop Maker test").with_inner_size(size).with_visible(cfg!(target_os = "linux"));
                // A browser of its own, so a game that hangs cannot hold up the window.
                match Pane::new(target, WebContext::new(Some(data.join("test"))), &answer, look, &format!("/tester/index.html#{token}")) {
                    Ok(pane) => tester = Some((token, pane)),
                    Err(why) => {
                        if let Some(job) = lock(&shared.jobs).get(&token) {
                            let _ = job.to.send(json!({ "failed": why.to_string() }));
                        }
                    }
                }
            }
            Event::UserEvent(Ui::Tested(token)) => {
                if tester.as_ref().is_some_and(|(open, _)| *open == token) {
                    tester = None;
                }
            }
            Event::UserEvent(Ui::Show) => main.show(),
            Event::UserEvent(Ui::Quit) => *flow = ControlFlow::Exit,
            Event::WindowEvent { window_id, event: WindowEvent::CloseRequested, .. } if window_id == main.frame.id() => {
                main.frame.set_visible(false);
                *flow = ControlFlow::Exit;
            }
            Event::LoopDestroyed => {
                closed.get_or_init(|| {
                    maker.close();
                    // An update that is waiting goes in now. After "Restart to update" there is none left.
                    if lock(&maker.updater.ready).is_some() {
                        let _ = maker.updater.install(false);
                    }
                });
            }
            _ => {}
        }
    })
}
