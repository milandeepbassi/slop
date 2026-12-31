# Slop Maker

Slop Maker is a desktop app that makes games for Slop on your own computer. It uses [Codex](https://github.com/openai/codex) and your own ChatGPT plan, so it costs Slop nothing and can take its time over each game. The source is in [`maker/`](../maker). It is an early version, for Windows.

## Use it

1. Open the app. If it finds Codex on your computer, it uses that and the account it is signed in to. If not, it offers to download Codex from OpenAI and opens OpenAI's own sign-in page.
2. Describe a game. A **big** game gets a plan, a first version, three to six building steps and two rounds of polish. A **quick** one gets a first version and one round.
3. Play it at any time, and ask for changes in your own words. Go back a version if you don't like one.
4. To publish, open **You** on Slop, then **Manage profile** and **Connect Slop Maker**. Type the code into the app.

Every step uses your plan. If you reach your plan's limit, the game pauses, and you can continue later. Closing the app also pauses it.

## How a game is made

Each request to Codex is a new conversation with the current game in it. The reply gets the [same checks as any AI game on Slop](generation.md). The app then plays the game in a hidden window, and sends errors and two pictures of it back to the model, which has up to three tries to fix it. A version that is broken, or plays worse than the last one, is thrown away.

Code may be up to 60,000 characters, against 26,000 for games made on the site.

Codex runs with a read-only sandbox, without its shell, web and browser tools, and without the MCP servers you have set up. It never asks for approval, because there is nothing to approve. The game itself runs in Slop's sandboxed studio frame, in the app as on the site.

## What Slop accepts

Everything goes to `POST /api/generation`:

| Request | From | Result |
| --- | --- | --- |
| `{link: true}` | A signed-in player on the site | An 8-character code. It works once, for 10 minutes |
| `{connect: code}` | The app | A session for that profile, for 90 days |
| `{made: id, part, text}` | The app | Keeps one part of the code |
| `{made: id, parts, title, …}` | The app | Checks the whole game and publishes it |
| The same with `replaces: gameId` | The app | Publishes a new version of your own game |

The server trusts nothing from the app. It checks the code again and runs it only in players' browsers, in the sandbox. Such a game is public immediately, and one report hides it until review, like any other AI game. Each username can publish five new games and 20 updates an hour. If a game's frame opens another page, the feed closes it.

A game longer than 26,000 characters cannot be changed with Improve on the site. Change it in Slop Maker and publish the update. The app's session is encrypted on your computer. A new sign-in code on Slop disconnects it.

## Work on it

You need Node.js 24.

```sh
cd maker
npm ci
npm start
npm test            # the parts, without a window
npm run test:app    # the whole app, with a stand-in for Codex and a local Slop
npm run pack        # the Windows installer, in maker/dist
```

`SLOP_MAKER_SITE` points the app at your own arcade, which needs player prompts turned on. The installer is not signed yet, so Windows shows a warning before it runs.
