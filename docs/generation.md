# Generate games on your own server

Studio can request new game designs in the background. **Model calls cost money and start disabled.** Swiping and replaying games never call a provider directly.

There are two kinds of AI game:

- **Scheduled games** start from Slop's own ideas, without any player text or activity. They are off by default, so the whole budget goes to players. `SLOP_AI_SCHEDULED=3d` makes up to five 3D crafted games a UTC day, spread across it. `SLOP_AI_SCHEDULED=2d` makes cheap 2D arcade games from a [design schema](../server/gen/design.mjs), as often as the interval allows.
- **Player prompts** also become [crafted games](../server/gen/craft.mjs). The model writes the rules and drawing code for that idea, so a tarot prompt can deal and turn cards. They are 3D unless the player asks for 2D.

## Player prompts

Set `SLOP_AI_PROMPTS=1` together with `SLOP_AI_ENABLED=1` to let signed-in players request a game. Leave prompts off and set `SLOP_AI_SCHEDULED` to run only scheduled jobs. A request uses the same budget as the scheduler. In any rolling hour, each username can make up to five new games, remixes included, and 15 edits with Improve. Up to 12 games can be written at once, three of them for the same player. Each one reserves its full cost first, so games that overlap cannot exceed the budget.

Players can describe their idea in up to 240 characters. The configured provider receives the text. Slop saves the checked game and the creator’s username.

A 3D game draws with [three.js](../public/games/studio/three.js) in a scene that the studio frame lights, frames and scales. Its flat text and buttons sit on top. Players need WebGL 2, and the feed skips these games on devices without it. The recipe's `view` is `3d` or `2d`. Games made before 3D have none.

A player can add a picture as inspiration for the art style of a new game or remix. The browser shrinks it to a JPEG of about 10 KB, at most 512 pixels a side, without its metadata. The configured provider receives it when it writes and reviews the game. Slop does not store it, log it or show it to anyone. On the default OpenAI model it adds up to about 300 input tokens, or a quarter of a cent, to each request. The reservation grows by up to $0.11, and what is not used is released.

Before publishing, the server replaces unusable colours, covers and labels, which never cost a player the game. It parses the code, rejects syntax errors, unknown names and imports, and adds a limit to every loop. It cannot run the game or judge whether it is fun. While playing, the frame skips a step that throws and carries on, and stops a game that keeps failing. The code runs only in the browser, inside the [studio frame](../public/games/studio/crafted.js). That frame is sandboxed with an opaque origin. Its policy blocks `eval`, and it cannot read the page, cookies or the API. Treat a crafted game like a community game: it is public immediately, and one report hides it until review. If a player's game fails these checks, the model gets the reason and one chance to correct it, or to start again if there is nothing to correct. That second attempt has its own reservation. The reason and the rejected code are kept in storage as `games/<id>/v1/rejected.json`, without the player's words. No page serves that file. Failed attempts still cost money. Player requests pause after 24 failed attempts in a UTC day, and scheduled games after three.
Keep personal details and sign-in codes out of prompts. Any visitor can play the published game.

## How a new game is tested

In the app, a new game or remix takes several steps, and **My games** shows which one it is on:

1. The model [writes the game](../server/gen/craft.mjs), with two [finished games](../server/gen/examples.mjs) as examples of quality. It is saved as a private draft.
2. The player's browser [plays the draft](../src/playtest.js) in a hidden studio frame. In a few seconds it runs up to about three minutes of play with random taps, drags and keys. It reports errors with their line, whether the game ends, text that overlaps or leaves the screen, and an empty 3D view.
3. The model reviews the draft with that report and returns edits that fix and improve it.
4. The browser tests the new version. If it still has errors, there is one more review.
5. The best version is published. A game that stops or shows nothing in every version is not.

A draft has no page or listing. Only its maker can review or publish it, for 24 hours. The browser remembers its ID, so a reload continues the work, but never the idea. It can work on three games at once, and tests them one at a time. A test cannot judge whether a game is fun, and random play rarely wins. Each review is a paid request of its own, and the whole game counts once towards the player's hourly limit.

With OpenAI, replies for new games are [written in the background](https://developers.openai.com/api/docs/guides/background), because a host may stop a request as soon as its player leaves. OpenAI then keeps the reply for about ten minutes. [One row per game](../server/gen/work.mjs) says which reply it is waiting for, so any later request collects it and it is paid for once. If a player has been gone for three minutes, or one while a reply is being written, the scheduled job finishes the game: it reviews the draft without a browser test and publishes it. From then on the app's own requests for that game answer `FINISHING`. Improvements to a published game still need the player to stay.

The app sends `{prompt, test: draftId}` with a new random ID, then `{draft: id, report, prompt}` for a review and `{publish: id}` at the end, or `{drop: id}` if no version works. `{draft: id}` alone reads a draft again. The first two also accept `style`, the picture as a JPEG data URL. Without `test`, a request publishes the first version directly.

## Improve and remix

Every game in the feed can be remixed, except games submitted from other sites, because Slop has no copy of their code. AI games can also be improved by their creators. Games made before 3D are rebuilt in 3D, unless the request asks to keep them 2D. For newer ones, the model returns [edits](../server/gen/edits.mjs) to the code instead of the whole game, so everything the request does not mention stays as it was. An edit that matches no passage, or more than one, fails like any other broken reply.

- **Improve** is for the player who made the game. The new version replaces the old one, and keeps its name, address, votes, plays and comments. Each version stays in storage, so its creator can undo one improvement at a time for free.
- **Remix** is for everyone. It publishes a new game under the remixer's username and credits the original. Later changes to either game do not affect the other. For Slop's own games, including Slop Mix, the model sees only the title, category, description and controls. It builds a new game from that idea, in 3D unless the request asks for 2D.

The model receives the player's text and the current game, without usernames. A larger game costs more to send, so each of these requests reserves its own maximum: at most $1.16 on the default OpenAI model. Actual usage is charged as usual. If the game is reported, undone or improved again while the model works, the improvement is discarded but its cost still counts.

`POST /api/generation` accepts `{prompt}`, `{prompt, improve: id}`, `{prompt, remix: id}` or `{undo: id}`.

## Bigger games from a computer

[Slop Maker](slop-maker.md) is a desktop app that makes games with the player's own ChatGPT plan and publishes them here. These games use none of the AI budget, but only work while player prompts are on.

## Automatic repairs

When player prompts are on, Slop also tries to fix [reported crashes](review.md#respond-to-reports) in 3D and newer 2D AI games. The scheduled job picks the oldest report from the last day that names a line in the game's current version. The model gets the error, that line and the game, and may only edit the code. The game keeps its name, look, address, votes and owner, who can undo the repair like any other improvement.

Anyone can report a crash, and the server cannot run a game to confirm one, so repairs are limited. Each version gets one attempt, each game two a day and the whole site three a day, all inside the usual budget. Words in the error that are neither in the game's code nor in browsers' own error messages are removed before the model sees them. A report that names no real line is left for a person. A successful repair closes the report. A failed one leaves it in the queue for a person, and still costs money.

Set `SLOP_AI_REPAIRS=0` to turn repairs off.

## Try it without a key

From the project root, run the tests with mock provider replies and in-memory SQLite. The second command previews a sample game's title and controls without publishing it.

```sh
node --test test/providers.test.mjs test/budget.test.mjs test/design.test.mjs
node --input-type=module -e "import { example, describeDesign } from './server/gen/design.mjs'; console.log(describeDesign(example(42)))"
```

## Configure one provider

Edit a private `.env` based on [docker.env.example](../docker.env.example). Use one dedicated server key. Leave unused keys empty and keep secrets out of source control, builds and browser settings.

```dotenv
SLOP_AI_ENABLED=0
SLOP_WEEKLY_USD=10
SLOP_AI_INTERVAL_SECONDS=3600
SLOP_AI_PROVIDER=openai
OPENAI_API_KEY=replace-with-a-dedicated-server-key

# To use Claude directly, replace the provider and key lines with this pair.
# SLOP_AI_PROVIDER=anthropic
# ANTHROPIC_API_KEY=replace-with-a-workspace-key

# For Bedrock, use these settings instead.
# SLOP_AI_PROVIDER=bedrock
# AWS_BEARER_TOKEN_BEDROCK=replace-with-a-bedrock-key
# AWS_REGION=us-east-1
```

Leave `SLOP_AI_MODEL` unset for these defaults. The [built-in rates](../server/gen/providers.mjs) are USD per million tokens. Each reservation covers one request.

The reservations below are for new games.

| Provider | Default model | Server key | Input / output | Reservation |
| --- | --- | --- | ---: | ---: |
| [`openai`](https://developers.openai.com/api/docs/models/gpt-6.3-astra) | `gpt-6.3-astra` | `OPENAI_API_KEY` | $8 / $40 | $0.742144 |
| [`anthropic`](https://platform.claude.com/docs/en/about-claude/pricing) | `claude-sonnet-4-6` | `ANTHROPIC_API_KEY` | $3 / $15 | $0.278304 |
| [`bedrock`](https://aws.amazon.com/bedrock/pricing/) | `global.anthropic.claude-sonnet-4-6` | `AWS_BEARER_TOKEN_BEDROCK` | $3 / $15 | $0.278304 |

OpenAI uses medium reasoning effort for 2D arcade games and low for writing crafted games, so a complete game fits the four-minute deadline. Reviews of a new game use medium. Both Claude options use global routing. Grant the [Bedrock bearer key](https://docs.aws.amazon.com/bedrock/latest/userguide/api-keys-use.html) access to the global inference profile. Storage credentials are separate.

For another compatible, token-billed model, set `SLOP_AI_MODEL` and both `SLOP_AI_INPUT_USD_PER_MILLION` and `SLOP_AI_OUTPUT_USD_PER_MILLION`. Use positive upper bounds including premiums. Overrides cannot lower the default models' rates.

## Understand the spending guard

- `SLOP_WEEKLY_USD` defaults to $60 and covers Monday to Sunday, UTC. `SLOP_MONTHLY_USD` defaults to $250 and covers the calendar month. Both apply, and zero in either one disables generation. A day has no limit of its own, so a busy day can use the whole week's budget. Unused funds expire. What is left in the [ledger](../server/gen/budget.mjs) must cover a full reservation.
- Slop budgets 32,768 input tokens for a new game, assuming one per request byte plus 4,096 for formatting. Improving or remixing budgets for the larger request. Output is capped at 12,000 tokens including reasoning. Requests omit cache writes.
- Slop releases the unused reservation after charging verified usage, rounded up to a microdollar. For example, 1,000 input and 1,000 output tokens on the default OpenAI model cost $0.048, even for an invalid design. Timeouts, unknown usage and expired five-minute reservations count in full.
- **Set independent provider spending controls.** Estimates cover one persistent SQLite database. Separate databases, restored balances, price changes, provider accounting, storage and taxes can affect your bill.

## Start and monitor

Set `SLOP_AI_ENABLED=1` and restart with `node --env-file=.env server/index.mjs` after building, or follow the [Docker instructions](docker.md). Set it back to `0` and restart to stop new requests. In-flight work may still be billed.

With `SLOP_AI_SCHEDULED` set, checks start after five seconds and repeat about once a minute. Scheduled jobs wait until nobody else's game is being written. Each attempt starts a cooldown on completion (default 3,600 seconds, range 60–86,400). After publishing two games, Studio only runs if someone played within the last hour or cooldown period, whichever is longer. Three failures pause generation for the UTC day. New jobs pause in the last five minutes of the week and of the month.

Enabling generation or setting `SLOP_SHOW_BUDGET=1` makes balances in microdollars, game counts and resets public at `GET /api/generation`. The `ready` state still respects activity and timing rules.

## Preserve published games

Keep the asset store private. Slop verifies `games/<id>/v1/game.json` before publishing. Crafted games also store their code in `code-0.json` and later parts beside it, each under 16 KB. Treat these keys as immutable. Players can retrieve validated designs for visible games at `/api/games/<id>/recipe` even after you disable generation.

Back up SQLite and `<DATA_DIR>/games-store` (default `.data/games-store`) together. When switching to [private S3 storage](docker.md#choose-where-generated-assets-live), copy existing assets with their relative keys intact and include the bucket in backups.
