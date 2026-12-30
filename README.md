[![Slop. A feed you can play.](public/social.png)](https://slop.tradingstack.co.uk/)

# Slop

**TikTok, but every swipe is a game you can play. Free, open source and built by prompting ChatGPT.**

**[Play Slop](https://slop.tradingstack.co.uk/)**　·　[Read the prompts](docs/build-chat.md)　·　[Host your own](#run-your-own-arcade)　·　[Submit a game](https://slop.tradingstack.co.uk/submit)

It started with one message:

> Imagine Instagram Reels or TikTok, but for vibe coded slop games. That's it

About three hours later, using Astra, there were **1,108 games**. The first eight took under an hour. You don't need an account or an install to play.

- **Describe a game and AI designs it.** Claim a username, type an idea and play the result.
- **See how it was made.** The [edited build chat](docs/build-chat.md) has 27 of the prompts, also as [JSON](https://raw.githubusercontent.com/milandeepbassi/slop/main/docs/prompts.json).
- **Run your own.** This repository has the whole app and [eight starter games](docs/games.md). The live arcade loads the other 1,100 from separate storage, so your copy starts small and builds its own library.

## Start with a game

<table>
<tr>
<td width="25%"><a href="https://slop.tradingstack.co.uk/g/rush?beat=788"><img src="public/games/rush/cover.webp" alt="A pixel sports car on a coastal road at sunset" width="215"></a><br><b>Sunset Rush</b><br>Beat 788 on the coast road.</td>
<td width="25%"><a href="https://slop.tradingstack.co.uk/g/stack"><img src="public/games/stack/cover.webp" alt="A tower of burger ingredients" width="215"></a><br><b>Bunrise</b><br>Time each drop.</td>
<td width="25%"><a href="https://slop.tradingstack.co.uk/g/bloom"><img src="public/games/bloom/cover.webp" alt="A garden pond with a maze of channels" width="215"></a><br><b>Koi Bloom</b><br>Turn tiles to connect the stream.</td>
<td width="25%"><a href="https://slop.tradingstack.co.uk/g/putt"><img src="public/games/putt/cover.webp" alt="A miniature putting green" width="215"></a><br><b>Pocket Putt</b><br>Line up a hole in one.</td>
</tr>
</table>

The first working build went from a chat prompt to **eight playable games in under 60 minutes**. The next prompt asked for **100 more**. The endless queue, creator reviews, votes and comments followed as the project grew. The [edited conversation](docs/build-chat.md) shows how each request shaped the product.

## Run your own arcade

### Docker

```sh
git clone https://github.com/milandeepbassi/slop.git
cd slop
docker compose up -d --build --wait
```

Open [127.0.0.1:8787](http://127.0.0.1:8787). This starts the arcade with a persistent local database and file store. The [Docker guide](docs/docker.md) covers backups, HTTPS and a private S3-compatible service. The [generation guide](docs/generation.md) explains how to use your own OpenAI, Anthropic or Amazon Bedrock account. Model calls start disabled.

### Node.js

Use Node.js 22.19 or newer with npm. A recent Node.js 24 release works well. The standalone project includes the games, artwork, share cards and a SQLite backend.

```sh
git clone https://github.com/milandeepbassi/slop.git
cd slop
npm ci
npm run build
npm start
```

Open [127.0.0.1:8787](http://127.0.0.1:8787). Your instance starts with fresh data in `.data/`. Games and procedural generation work without API keys. For live editing, keep the server running and use `npm run dev` in a second terminal.

| Action | Phone | Desktop |
| --- | --- | --- |
| Next or previous | Swipe up or down | Scroll, use the arrows beside the queue, or press J / K |
| Play | Tap, hold or drag as shown | Mouse, Space or left / right arrows |
| Pause, restart, sound | Top controls | P / R / M |
| Bring back the controls | Tap the title during play | Use the panel beside the game |
| Challenge a friend | Tap the button after a round | Click the button after a round |

On the live site, in Velvet Break, drag anywhere on the pool table to aim and release to shoot. Swipe above or below the rails to change games. **Challenge a friend** shares the score from that round. The regular share button offers your personal best.

## How the feed keeps going

[Journey](src/order.js) curates the opening games, mixes in approved submissions, revisits favourites and schedules new challenges. A [background worker](src/maker.js) normally prepares two recipes. Swipe quickly and it prepares up to six. Older recipes fall out of a small cache.

[Slop Mix](mix/) has eight families with three modes each. A seed selects the rules, level layout and artwork for a run. Try [Peach Cape Patrol](https://slop.tradingstack.co.uk/g/mix-tide-00000011). The last eight characters in its link encode the seed, so everyone gets the same starting challenge. Votes and comments stay with that exact challenge. Scores are self-reported.

**[Slop AI](docs/generation.md)** is live on the public arcade. Try its first game, [Candy Panda Hunt](https://slop.tradingstack.co.uk/g/ai-021a2f6e144715d449f61e12). Shoot cherries, survive for 12 seconds, then collect eight stars.

The model designs stages, hazards and goals in the background. You can also type a prompt like “Make me a space shooter where I’m a bunny blasting stars, dodging meteors and fighting a giant bat at the end.” Studio adapts your idea to the available characters and controls. The server checks each design against a fixed set of rules and saves it as data. Slop plays it with built-in controls, artwork and sounds. The same game is then available to everyone by link. Swiping never calls a model. On your own server this feature starts switched off.

The AI counter shows how many games have been created and how much of the arcade’s budget remains. Open it for today’s and this month’s totals. Generation stops if the next request could exceed either allowance. Slop Mix and the original games are always available.

[Browse the catalog](docs/games.md) or [add a game](docs/creators.md).

## iOS and Android

The [`mobile`](mobile) folder has the phone apps. They open the live feed and include the eight starter games for playing offline. The [app guide](docs/mobile.md) covers test builds and store submission.

## Community and review

Claim a username to comment, submit a game or request one from AI. Save the random sign-in code when it appears. A password manager works well. There’s no email reset. Your username appears on your comments and games. You can replace a lost code while still signed in.

- **Vote** with either thumb. Tap again to clear it. Your upvotes appear under **You → Upvoted**. Bookmarks have their own tab.
- **Comment** with your claimed @username. Write up to 280 characters, delete your own comments or flag a comment for review.
- **Submit** a free portrait game by HTTPS link. Try it in the player, send it for review and keep the private receipt.
- **Report** from **••• → Report game**. A first report hides a community game, AI game or comment pending review. Reports on originals and Slop Mix go to the queue.

For your **local copy**, open [the local review screen](http://127.0.0.1:8787/admin) and enter the temporary key printed by `npm start`. It changes on restart. This only manages your own database. Read [review and safety](docs/review.md) before accepting submissions.

## Test the arcade

```sh
npm run check
npx playwright install chromium webkit
npm run test:e2e
npm run tour
```

The checks cover catalog integrity, generated levels, navigation, voting, comments, reporting and the submission lifecycle. The tour opens all eight starter games and 24 seeded examples in Chromium, swipes away and back, performs a real input and tests pause and restart. Set `BROWS=webkit` to run the same tour in WebKit.

## Forks and credit

The original code and artwork are available under the [MIT License](LICENSE). Keep the copyright and permission notice with copies or substantial portions. Bundled libraries and typefaces retain their [own notices](THIRD_PARTY_NOTICES.txt). Creators keep the rights to their submitted games.

A visible credit is welcome. Here’s a line you can paste into your README.

> Based on [Slop](https://github.com/milandeepbassi/slop) by [@milandeepbassi](https://github.com/milandeepbassi).
