# Slop Maker

Slop Maker is a desktop app that makes games for Slop on your own computer. It uses your own ChatGPT plan, through [Codex](https://github.com/openai/codex), or your own Claude account, through [Claude Code](https://code.claude.com/docs/en/overview), or both. So it costs Slop nothing and can take its time over each game. The source is in [`maker/`](../maker). It is an early version, for Windows and Mac, written in Rust.

## Use it

1. Open the app and scan the QR code with your phone. Slop opens and asks if you want to connect this computer. If you have no username yet, you choose one there first. You can also use the computer's own browser, or type the code under **You**, **Manage profile**, **Connect Slop Maker**.
2. Connect ChatGPT, Claude or both. If the app finds Codex on your computer, it uses that and the account it is signed in to. If not, it offers to download Codex from OpenAI and opens OpenAI's own sign-in page. For Claude, install Claude Code from Anthropic. The app finds it and starts its own sign-in.
3. Describe a game. You can add pictures, sounds, models and other files, or speak instead of typing. The AI decides how big the game should be and which screens it suits, and says so. Tell it if you want something else. Next to the model you can choose **Portrait** or **Horizontal**, or leave it on **Auto**. Horizontal games are always [full games](#full-games).
4. Play it at any time. **View portrait** and **View horizontal** show it in the other shape, without changing the game. Ask for changes in your own words. Go back a version if you don't like one.
5. Press **Publish**. It goes on Slop under your username.

The layout follows [T3 Code](https://github.com/pingdotgg/t3code). In the message box you choose the model and how hard it thinks, for new games and at any point in a chat. The box also shows how full the AI’s context is. When it is nearly full, the AI compacts it and goes on.

Every step uses your plan. If you reach your plan's limit, the game pauses. You can continue later, or go on with the other AI. Closing the app also pauses it.

## How a game is made

First the AI decides what to make ([`decide.md`](../maker/rules/decide.md)). A small idea gets a first version and one round of polish. A bigger one gets a plan, three to six building steps and two rounds. Both can be played on phones and computers. Something that needs more becomes a [full game](#full-games): a whole project with its own pictures, sounds and files. If a change you ask for doesn’t fit in a small game, it is built again as a full one, and you can go back.

For a small game, each request to the AI is a new conversation with the current game in it. If you only ask something, it answers and leaves the game alone. The reply gets the [same checks as any AI game on Slop](generation.md). The app then plays the game in a hidden window, and sends errors and two pictures of it back to the model, which has up to three tries to fix it. A version that is broken, or plays worse than the last one, is thrown away.

Code may be up to 60,000 characters, against 26,000 for games made on the site.

Codex runs with a read-only sandbox, without its shell, web and browser tools, and without the MCP servers you have set up. It never asks for approval, because there is nothing to approve. The game itself runs in Slop's sandboxed studio frame, in the app as on the site.

Claude Code runs as Anthropic publishes it, once for each request, without its built-in tools, your settings and your MCP servers. Signing in is `claude auth login`, on Anthropic's own page. The app never reads either AI's sign-in.

## Speaking

Your words appear in the message box while you speak. Dictation runs on your computer.

On a Mac with macOS 26 or newer, it is Apple's own speech recognition, in your Mac's language if Apple supports it. There is nothing of ours to download. macOS may first get Apple's model. A small Swift program beside the app talks to it ([`mac/hear`](../maker/mac/hear)). If you have downloaded the model below already, the app goes on using that. If Apple's recognition fails, the app offers that model instead.

Everywhere else, it understands English. It works as in [T3 Code](https://github.com/pingdotgg/t3code), with the same engine, [transcribe.cpp](https://github.com/handy-computer/transcribe.cpp), and the same model, NVIDIA's [Parakeet Unified](https://huggingface.co/nvidia/parakeet-unified-en-0.6b), under the [NVIDIA Open Model License](https://www.nvidia.com/en-us/agreements/enterprise-software/nvidia-open-model-license/). The app downloads the model the first time, 731 MB from Hugging Face, and checks it. It stays in memory until you haven't spoken for five minutes. What you say isn’t kept or sent anywhere. Only the text goes to the AI, when you send it.

## Full games

A full game is a folder of files: a page, scripts, pictures, sounds and models, up to 50 MB. three.js is already in it. The AI works on the folder with the app's own tools, which only reach that folder: read, search, write, edit, move and delete files, place a picture it made, and play the game. Playing opens the game in a hidden window, presses the keys and buttons the AI asks for, and gives back errors, speed, the words on the screen and pictures.

The whole game is one conversation with the AI, which it takes up again for each request, also after a restart. If the AI no longer has it, or you change to the other AI, a new one starts with what the app knows about the game.

What you send while it works reaches it right away, and it takes that in at its next step. Press Ctrl and Enter, or Cmd and Enter on a Mac, to have a message wait until it is done instead. **Send now** sends a waiting message on. In the chat you see what the AI says, what it changed and the pictures from its test plays. You can add such a picture to your next message.

Models that offer it have **Persistent** as an effort. The AI then builds the whole game in one run, which Codex lets go on for up to 24 hours, and hands you a version to play after each large improvement. This uses much more of your plan. You can stop it at any time, and the last version stays.

With both AIs connected, the one that builds also gets a `delegate` tool. It hands a piece of work to the other one, such as a review or, from Claude to ChatGPT, making a picture. The other one has the same tools and folder, but can't delegate again. T3 Code's agents hand each other work in a similar way.

A full game is horizontal, unless you choose or ask for portrait. The AI designs it for that shape, and the app plays it in a window of that shape. You can ask for the other one later.

Each version keeps all its files, so you can go back. **Open folder** shows the project, where you can add files of your own. The game runs without access to the internet, your files or the app. When you publish, you choose **Desktop only** or **Phone and desktop**, and you can change that later. Desktop-only games get a shelf in Explore on computers. On a phone they show a short clip and a link to play them on a computer.

### Where full games live

Slop's own site doesn't take files this large, so a second Worker holds them: [`host/worker.mjs`](../host/worker.mjs), on an address of its own. It shares the site's database and bucket and has no cookies or accounts.

1. The app asks Slop for a ticket for one game (`{made: id, files: true}`). It works for two hours.
2. It sends the host the list of files, then the files the host doesn't have yet. The host checks every name, size and SHA-256.
3. It sends Slop the title, description and choice of screens (`{made: id, full: {…}}`). Slop lists the game if the host says that all files are there and who sent them.

Changing the choice later is `{screens: gameId, to: "both"}`.

The host serves a game only while Slop lists that exact version, so a hidden game stops within a minute. It runs in a sandbox without an origin, and can load nothing but its own files. Limits: 50 MB and 500 files a game, 25 uploads an hour and 1 GB a day per username, and 50 GB for the whole site. New games and updates also count towards the limits below. Old versions are not deleted yet.

Deploy it with `npx wrangler deploy` in `host/`. Your own arcade sets `SLOP_FULL_HOST` to its address and `SITE` in `host/wrangler.jsonc` to its own.

## Use it from your phone

On your phone, open Slop signed in to the same profile and choose **Generate**. If your computer is awake and Slop Maker is open, it makes the game with your own plan, unless you choose **Let Slop make it instead**. Follow it under **You**, then **My games**. Nobody else can play it before that. If the plan reaches its limit, the game goes on by itself when that resets.

**On your computer**, under **My games**, lists every game in the app, also those you started there. Open one to read its chat as it happens, ask for a change, stop or continue the work, and publish it. Pictures and files, the choice of model and older versions are only in the app. If your computer is asleep, a message waits up to a week for it.

If your computer is asleep when you start a game, Slop makes it itself, as before. To go on with such a game later, choose **Or go on with a game from Slop** under the message box in the app. Publishing it updates the same game.

The phone and the computer never talk directly. The app asks Slop every 25 seconds (`{computer: {…}}`), says how its games are going, and hears which to make or publish. Slop keeps an order for 30 days ([`server/orders.mjs`](../server/orders.mjs)). 

The chats have their own request ([`server/chats.mjs`](../server/chats.mjs)). The app sends Slop the names of its 40 newest games, and a chat only while you have it open on a phone: what was said, without the pictures, and only the newest part of a long one. Slop keeps that copy, so you can read it while the computer is asleep, until you delete the game in the app or turn the phone off there. While nobody looks, Slop holds the app's request for up to 20 seconds and answers at once when a phone wants something.

Anyone signed in to your profile can start games, read these chats and ask for changes this way, which use your plan. The setup page says so, and **Settings** in the app has a switch to turn it off. All they can do is talk to the AI, stop its work and publish: the AI's tools reach only that game's folder.

## What Slop accepts

Everything goes to `POST /api/generation`:

| Request | From | Result |
| --- | --- | --- |
| `{link: true}` | The app | An 8-character code to show, and a secret. They work once, for 10 minutes |
| `{allow: code}` | A signed-in player on the site | Connects the computer that shows the code |
| `{connect: secret}` | The app | `{waiting: true}`, or a session for the profile that allowed it, for 90 days |
| `{made: id, part, text}` | The app | Keeps one part of the code |
| `{made: id, parts, title, …}` | The app | Checks the whole game and publishes it |
| `{made: id, files: true}`, then `{made: id, full: {…}}` | The app | Publishes a full game, see above |
| `{orders: true}`, `{order: {id, idea}}` | The phone | Shows and starts games on the player's computer. Also `publish: true` and `drop: true` |
| `{computer: {id, able, take, games, gone}}` | The app | Says that it is awake and how games are going, and takes new ones |
| `{chat: {id}}` | The phone | One game's chat. Also `ask: {id, kind, text}`, where the kind is `say`, `stop`, `resume` or `publish`, and `drop: askId` |
| `{desk: {id, chats, chat, done, told}}` | The app | Brings what is new in the chats, and hears what the phone looks at and asks for |
| The same with `replaces: gameId` | The app | Publishes a new version of your own game |

The server trusts nothing from the app. It checks the code again and runs it only in players' browsers, in the sandbox. Such a game is public immediately, and one report hides it until review, like any other AI game. Each username can publish five new games and 20 updates an hour. If a game's frame opens another page, the feed closes it.

A game longer than 26,000 characters cannot be changed with Improve on the site. Change it in Slop Maker and publish the update. The app keeps its session in its own folder on your computer: encrypted on Windows, and readable only by your account on a Mac. A new sign-in code on Slop disconnects it.

## Updates

A released app looks for a newer release on GitHub when it opens and every six hours. It downloads it, checks that it was signed with Slop Maker's release key, and shows **Restart to update**. **Check for updates** in Settings looks right away. If you don't press that, the update goes in when you close the app. On a Mac, the app must be in your Applications folder.

## Work on it

You need Rust, CMake and a C++ compiler, and Node.js 24 for the tests. `--no-default-features` leaves dictation out, and then Rust is enough.

```sh
cd maker
cargo run
cargo test                                        # the parts, without a window
cargo test --test real -- --ignored               # the real Codex, with a stand-in for the model
cargo test --test claude -- --ignored             # the real Claude Code, if it is installed
cargo test --test voice -- --ignored              # real speech through the real model, on Windows or a Mac
cargo build --features drive
node test/app.mjs target/debug/slop-maker         # the whole app, with stand-ins for both AIs and a local Slop
installer/build.sh                                # on Windows: build/Slop-Maker-Setup.exe
mac/build.sh                                      # on a Mac: build/Slop-Maker.dmg
test/update.sh                                    # installs an old build and lets it update itself
```

`SLOP_MAKER_SITE` points the app at your own arcade, which needs player prompts turned on, and `SLOP_MAKER_DATA` at another folder for its games. The app runs Slop's own checks from `server/gen`, which are built into it, so the app and the site agree about a game.

[One workflow](../.github/workflows/maker.yml) runs all of this on Windows and a Mac for each pull request that changes the app.

## Licence

Everything in `maker/` is under the [MIT licence](../maker/LICENSE), and so are the parts of Slop that are built into the app. The licences of the other software inside it are in `licences.txt`, which is installed with the app.

## Release it

To release Slop Maker, raise the number in [`maker/VERSION`](../maker/VERSION) and merge it. [The release workflow](../.github/workflows/maker-release.yml) then tests and builds both apps, signs them and publishes a GitHub release, and installed apps update themselves from it. A merge that leaves the number alone releases nothing. A pull request that changes the workflow rehearses it without publishing. It needs these repository secrets:

| Secret | What for |
| --- | --- |
| `SLOP_MAKER_RELEASE_KEY` | Required. Any long random text, 40 characters or more. Keep a copy: installed apps refuse updates signed with another key |
| `DEVELOPER_ID_P12`, `DEVELOPER_ID_P12_PASSWORD`, `DEVELOPER_ID_IDENTITY` | Optional. Signs the Mac app with an Apple Developer ID |
| `NOTARY_KEY`, `NOTARY_KEY_ID`, `NOTARY_ISSUER` | Optional, with the three above. Has Apple check the Mac app, so it opens without a warning |

Without the first, nothing is released. Without the others, macOS blocks a downloaded copy until you allow it under **System Settings → Privacy & Security**. The Windows installer is not signed for Windows, which shows a warning before it runs. Neither affects updates.
