[![Slop. A feed you can play.](public/social.png)](https://slop.tradingstack.co.uk/)

# Slop

**TikTok, but every swipe is a game you can play. Free, open source and built by prompting ChatGPT.**

**[Play Slop](https://slop.tradingstack.co.uk/)**　·　[Read the prompts](docs/build-chat.md)　·　[Host your own](#run-your-own-arcade)　·　[Submit a game](https://slop.tradingstack.co.uk/submit)

It started with one message.

> Imagine Instagram Reels or TikTok, but for vibe coded slop games. That's it

The first eight games took under an hour. The arcade grew to 1,108 games in about three hours with Astra. Since then we’ve been rebuilding games in 3D and adding ways to play together. You can play for free without an account or an install.

- **Take turns with a friend.** Open [Pocket Putt](https://slop.tradingstack.co.uk/g/putt), play a shot and send a match link. Your friend can reply whenever they like.
- **Describe a game and AI designs it.** Claim a username, type an idea and play the result.
- **See how it was made.** The [edited build chat](docs/build-chat.md) has 27 of the prompts, also as [JSON](https://raw.githubusercontent.com/milandeepbassi/slop/main/docs/prompts.json).
- **Run your own.** This repository has the whole app and [eight starter games](docs/games.md). The live arcade loads its larger collection from separate storage, so your copy starts small and builds its own library.

## Start with a game

<table>
<tr>
<td width="25%"><a href="https://slop.tradingstack.co.uk/g/rush?beat=788"><img src="public/games/rush/cover.webp" alt="A pixel sports car on a coastal road at sunset" width="215"></a><br><b>Sunset Rush</b><br>Beat 788 on the coast road.</td>
<td width="25%"><a href="https://slop.tradingstack.co.uk/g/stack"><img src="public/games/stack/cover.webp" alt="A tower of burger ingredients" width="215"></a><br><b>Bunrise</b><br>Time each drop.</td>
<td width="25%"><a href="https://slop.tradingstack.co.uk/g/bloom"><img src="public/games/bloom/cover.webp" alt="A garden pond with a maze of channels" width="215"></a><br><b>Koi Bloom</b><br>Turn tiles to connect the stream.</td>
<td width="25%"><a href="https://slop.tradingstack.co.uk/g/putt"><img src="public/games/putt/cover.webp" alt="A miniature putting green" width="215"></a><br><b>Pocket Putt</b><br>Play a three-hole match.</td>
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

Open [127.0.0.1:8787](http://127.0.0.1:8787). Your instance starts with fresh data in `.data/`. Solo games and friend matches work without API keys. For live editing, keep the server running and use `npm run dev` in a second terminal.

| Action | Phone | Desktop |
| --- | --- | --- |
| Next or previous | Swipe up or down | Scroll, use the arrows beside the queue, or press J / K |
| Play | Tap, hold or drag as shown | Mouse, Space or left / right arrows |
| Pause, restart, sound | Top controls | P / R / M |
| Bring back the controls | Tap the title during play | Use the panel beside the game |
| Challenge a friend | Tap the button after a round | Click the button after a round |

On the live site, in Velvet Break, drag anywhere on the pool table to aim and release to shoot. Swipe above or below the rails to change games. **Challenge a friend** shares the score from that round. The regular share button offers your personal best.

## Play with someone else

In **Explore → 2 players**, choose a game and select **Play 2-player**. **Find an opponent** offers the match to people on Slop, and you can keep swiping while you wait. To play a friend, choose **Invite a friend**. You can take the first turn straight away. Choose **Copy invite** and send the link. Whoever presses **Join game** first gets the other spot. People opening the same link later can watch.

Find your matches under **You** in the same browser. Clearing cookies or switching browsers loses your seat, even if you use a profile. Matches expire after 14 days without a turn. The [turns guide](docs/turns.md) covers the rules, storage and how to add support to a bundled game.

## How the feed keeps going

[Journey](src/order.js) deals a new order each time you reach the end of the catalogue. It spaces out similar games and includes approved submissions. Use **3D** in Explore to find 3D games on supported devices, or **Quick play** for games you can pick up in one move.

Slop Mix has retired from the feed. Old links and bookmarks still load the same [seeded challenges](mix/) with their comments and votes.

**[Slop AI](docs/generation.md)** is live on the public arcade. Try its first game, [Candy Panda Hunt](https://slop.tradingstack.co.uk/g/ai-021a2f6e144715d449f61e12). Shoot cherries, survive for 12 seconds, then collect eight stars.

**[Slop Maker](docs/slop-maker.md)** is an app for Windows and Mac that makes bigger games on your own computer, with your own ChatGPT plan, and publishes them to your Slop profile.

The model designs stages, hazards and goals in the background. You can also type a prompt like “Make me a space shooter where I’m a bunny blasting stars, dodging meteors and fighting a giant bat at the end.” Studio adapts your idea to the available characters and controls. The server checks each design against a fixed set of rules and saves it as data. Slop plays it with built-in controls, artwork and sounds. The same game is then available to everyone by link. Swiping never calls a model. On your own server this feature starts switched off.

The AI counter shows how many games have been created and how much of the arcade’s budget remains. Open it for today’s and this month’s totals. Generation stops if the next request could exceed either allowance. You can still play the existing games for free.

[Browse the catalog](docs/games.md) or [add a game](docs/creators.md).

## Community and review

Claim a username to comment, submit a game or request one from AI. Save the random sign-in code when it appears. A password manager works well. There’s no email reset. Your username appears on your comments and games. You can replace a lost code while still signed in.

- **Vote** with either thumb. Tap again to clear it. Your upvotes appear under **You → Upvoted**. Bookmarks have their own tab.
- **Climb the leaderboard.** Each game keeps every player’s best score. Guests get a random name until they claim a username. Scores come from the player’s browser, so treat them as friendly competition. A changed AI game starts a new board.
- **See a player’s profile** by tapping their @username on a game, comment or leaderboard. It shows the games they’ve published, their best scores and how many followers they have, and nothing else about their account.
- **Follow game makers** from a game or their profile. Their newest games are under **You → Following**, and a dot on **You** means there’s something new. Following needs a username. Other players see how many followers someone has, never who they are.
- **Comment** with your claimed @username. Write up to 280 characters, delete your own comments or flag a comment for review.
- **Submit** a free portrait game by HTTPS link. Try it in the player, send it for review and keep the private receipt.
- **Report** from **••• → Report game**. A first report hides a community game, AI game or comment pending review. **Report this bug** on a crashed game sends the error to the queue and leaves the game up. Reports on originals and older seeded challenges go to the queue.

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

Copyright (c) 2026 milandeepbassi and Slop contributors.

Slop is available under the [GNU Affero General Public License, version 3](LICENSE). You can run it, change it and sell it. If you change it and let people use your version online, offer them its source too. [Slop Maker](maker) and the helper, player and checks that games are built with are under the [MIT License](LICENSES/MIT.txt), so making a game for Slop doesn't put it under the AGPL. [Licensing](docs/licensing.md) lists what is under which. Bundled libraries and typefaces retain their [own notices](THIRD_PARTY_NOTICES.txt). Creators keep the rights to their submitted games.

A visible credit is welcome. Here’s a line you can paste into your README.

> Based on [Slop](https://github.com/milandeepbassi/slop) by [@milandeepbassi](https://github.com/milandeepbassi).
