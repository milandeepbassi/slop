# Get your game into the feed

Use **Make a game → Submit your own** (the **+** button on a phone) to send a free web game for review. You can also [contribute source](../CONTRIBUTING.md) to the bundled catalog. An arcade without AI generation shows **Submit game** instead.

## Submit by link

1. Use the direct HTTPS URL of a page you have permission to share. Make it playable in portrait on touch screens from 320 to 510 pixels wide. Avoid a landing page or login.
2. Open **Submit your own**, paste the URL and select **Preview game**. Make the first move in the preview. If it fails to load, check the page's embedding policy and the console on your own test device.
3. Claim a username or sign in for your creator credit. Add a title, category, a short description and an instruction for the first move. You can attach a portrait image. Confirm that you have permission to share the game.
4. Save your private receipt. **You → Submissions** can check its status or show a review note. A submitted game stays private until approval.

The player allows scripts in an opaque-origin iframe. Use assets that work in this environment and avoid relying on cookies, storage, pop-ups or navigation. Allow the intended Slop origin in your game's framing policy. The server does not import your source or take ownership of the game. The helper below is under the [MIT License](licensing.md), so using it does not change your game's licence.

## See how your game does

Sign in and open **You → My games → Game stats** for players, plays, average play time and plays per day over the last 28 days. Your own visits don't count while you're signed in.

Play time in a submitted game starts when the player taps into it.

## Optional controls

The strip beneath an external game lets a player swipe away. If you want swipes inside your own game, copy the helper snippet from **Submit your own → Game requirements**. Load it before the game code. Or serve a copy of [bridge.js](../public/games/bridge.js) with an explicit `data-host` set to the embedder's origin.

```html
<script src="/bridge.js" data-host="https://arcade.example.org" defer></script>
<script src="/game.js" defer></script>
```

```js
// In game.js, connect these functions to your game's actual lifecycle.
const feed = window.SlopFeed
feed?.on('pause', paused => setPaused(paused))
feed?.on('mute', muted => setMuted(muted))
feed?.on('restart', () => resetRound())

function firstMove() {
  feed?.play()
}

function finishRound(points) {
  feed?.score(Math.max(0, Math.floor(points)))
}
```

`score` also adds the run to your game’s leaderboard. Send a whole number once per round, with higher scores being better.

Start muted. Send the play event only after a real move. Let the player finish a vertical gesture before counting a tap. When a drag begins on a control that needs vertical motion, call `window.SlopFeed?.claim?.(event.pointerId)` inside its pointerdown handler. Swipes elsewhere can still change games. For a whole play area that needs vertical drags, set `data-swipe="off"` on the helper script. Test without the helper as well.

[Back to Slop](../README.md)
