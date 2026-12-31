# Two-player matches

Pocket Putt has two ways to play. A score challenge gives a friend a number to beat on their own. A match shares one board between two players. The server calculates every shot and saves the result, so the players can put their phones down between turns.

## Play a match

1. Open Pocket Putt and choose **Play 2-player**. **Find an opponent** offers the match to people on Slop. **Invite a friend** gives you a link to send.
2. Take the opening shot. You can also send the link before playing.
3. Select **Copy invite** and send the link to one friend. They choose **Join game** to take the second spot. Opening the link alone is safe for previews.
4. Take turns until somebody wins or the match ends in a draw. Use the same link or open **You → Your matches** in the browser you started with. A new match has a new link.

Anyone with the link can see the board. The first person to join claims the remaining spot. Keep the link between the two players until both have joined. Seats are tied to the anonymous browser cookie. A profile, a copied URL or a new tab in a different browser cannot recover a lost seat.

## Find an opponent

Searching takes the seat of whoever has waited longest for that game. If nobody is waiting, it opens a new match and offers it to everyone else with Slop open. The searcher can take the first turn, then keep swiping. Slop tells them when somebody joins. They can still send the link to a friend, and the first person to join gets the seat.

An offer lasts while the searcher has Slop on screen, and for up to 90 seconds afterwards. Opening Slop again brings it back until the match expires. Each browser has one search at a time. **Not now** hides offers for ten minutes. Players stay anonymous and can't message each other.

The **people swiping** count is the number of browsers with Slop on screen in the last two minutes, including yours. It appears from two people upwards.

## How it works

- A new match gets a random 128-bit invitation ID. The URL contains the game ID and the invitation ID. It contains no player credentials.
- The [server](../server/matches.mjs) stores a per-match digest of the browser identity for each seat, the board, whose turn it is, the revision and the last activity time. The browser keeps up to 16 recent match links and summaries locally.
- The game runs in a separate sandbox. It receives public board state and a seat number, but never receives the invitation ID or cookie. The player frame can propose a move only while it is that player’s turn.
- A move carries the expected revision. An atomic update checks the seat, turn and revision so a double tap, late request or two open tabs cannot spend the same turn twice. The server computes scores and outcomes. A stale client reloads the saved state.
- The match page checks for new turns while open and visible. No socket or push service is required. Matches become unavailable after 14 days without a move or join. The server clears expired records in small batches when new matches start.
- Browsers check in with `POST /api/matches` and `{"here": true}` every 30 seconds while visible. The reply has the live count, open offers and news about the browser's own search. The server keeps a digest of the browser cookie and the last check-in time, and deletes it after two minutes. Searches use the same address with `{"gameId": "putt", "search": true}`. The tables are created on first use.

## AI games

An idea that asks for two players becomes a game with `players: 2` in its recipe, and its listing carries `turns`. The prompt sheet says what a match can and can't do as soon as an idea mentions a second player, using the same [word lists](../server/gen/players.mjs) as the server.

- The server never runs code that a model wrote, so an AI game has no rules on the server. The player whose turn it is sends `{data, turn, winner}`. The server checks the seat, turn, revision, shape and size (6 KiB), stores the position and passes it on.
- Players therefore trust each other with the rules. Someone who changes the page could send an unfair position or claim a win. Matches of AI games don't count towards scores or leaderboards.
- Both devices receive the whole position, so hidden hands and secret boards are not possible. Neither are live play or more than two players.
- The [player](../public/games/studio/crafted.js) decides whose turn it is and ignores input from whoever waits. The game calls `S.endTurn()` or `S.finish({winner})`, and provides `save()` and `load(data)`. The first layout comes from the match's seed, so both devices deal the same one.
- The test play of a new game saves and loads the position on every turn, and reports anything that `load` loses.
- A match belongs to the version of the game it began with. Improving the game ends its open matches.

## Support another bundled game

Use the [Pocket Putt rules](../public/games/putt/rules.mjs), [player](../public/games/putt/game.js) and [match tests](../test/matches.test.mjs) as a working example. The standalone server creates the [table](../server/matches.sql) when it starts.

1. Export deterministic `start(seed)` and `play(state, seat, move)` functions. Both return `{state, turn, winner}`. The starting turn is 1. While playing, the turn is 1 or 2 and the winner is null. On completion set the turn to 0, and the winner to 1, 2 or 0 for a draw. A move must be a small validated JSON value. Return null for illegal moves.
2. Keep the board under 8 KiB and the encoded move at most 512 bytes. All board data is visible to everyone with the link. Never put secrets or hidden cards in it. Validate move types, bounds, allowed keys and legality on the server. Simulate both players and test stale requests and invalid moves.
3. Register the trusted rules in the server’s [API handler](../server/api.mjs) and add `"turns": true` and an optional `turnInstructions` field to that game in the starter catalogue. Include rule dependencies in the Docker build and runtime. Submitted URLs cannot register rules. AI games use the relay described below.
4. In `?duel=1` mode, listen for `slop:turn` from the embedding window at the expected origin. The payload includes `pending` and `match` with the revision, seat, joined flag, state, turn and winner. Seat 0 means spectator. Ignore repeated revisions for animation, while still updating the seat and pending flag.
5. Send `{type: 'slop:move', revision, move}` only when your player has the turn. Wait for the next server snapshot to commit the move. Keep solo replay and score events out of this mode. Retain pause, mute and ready support.

Run `npm run check` and `npm run test:e2e` before submitting a change.
