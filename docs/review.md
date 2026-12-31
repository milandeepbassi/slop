# Review and safety

Each copy of Slop has its own SQLite database. The standalone server binds to the loopback address by default. It prints a temporary moderator key to the terminal. Use that key in [your local review screen](http://127.0.0.1:8787/admin). Restarting invalidates it. Players never need a key.

## Review submissions

1. In **Pending**, check the displayed domain, creator, controls and description. Loading the preview contacts the external site. Open it only if the address looks appropriate.
2. Test the first move, sound, portrait layout, replay and swipe behaviour. Reject login walls, redirects, payments, deceptive controls or requests for credentials. You can leave a note for the creator.
3. Approve the game to publish it on your instance. Keep the creator's contact details and private receipt out of screenshots and public issues.

## Respond to reports

| Item | First report | Next step |
| --- | --- | --- |
| Community game | Hidden from the feed, game endpoint and cover endpoint | Check the issue. Restore explicitly or reject the game. |
| Slop AI game | Hidden from the feed, game endpoint and design endpoint | Review the report and metadata. Restore explicitly or reject the game. |
| Crash in a Slop AI game | Report added to the queue with the error, line and version. The game stays up. | Fix the player or improve the game, then resolve the report. |
| Bundled game or legacy Mix challenge | Report added to the queue | Reproduce the problem using its game ID, fix the source and resolve the report. |
| Comment | Removed from the public thread pending review | Restore or permanently remove it in **Comments**. |

When a game crashes or never loads, its error screen has a report button. Players who hit the same crash in the same version share one open report, which stores nothing about their browser. A game can have five open crash reports at once. A creator also sees **Fix with AI** on their own game. It opens Improve with the error filled in and spends nothing until they press Improve. Slop can also [repair crashes by itself](generation.md#automatic-repairs). The report says whether it tried.

Resolving a report leaves a hidden game hidden. A repeat report from the same browser cannot take the restored item down again. A single malicious reporter can still interrupt availability. Reports are a reason to check an item, never proof of wrongdoing.

## What the player protects

Submitted games run inside a sandboxed iframe with scripts enabled. Players see the external domain and choose when to load it. The parent restricts browser permissions and accepts game messages from the matching frame. A running community game is periodically rechecked against the approval record.

An external creator can change a page after review. It can display misleading content, contact other services or consume device resources. The sandbox and comment filters cannot catch everything. Leave and report suspicious games. For an untrusted submission, review in an isolated browser profile without sensitive sessions.

## Data and limits

- The server stores submissions, cover images, approvals, reports, public comments and anonymous game state in `.data/arcade.sqlite` by default. Keep the whole data directory private. Back up SQLite consistently, including any active write-ahead log.
- Votes, saves and [friend match seats](turns.md) belong to an anonymous browser cookie. A separate HTTP-only session identifies the author of new games and comments. Codes and session tokens are stored as digests.
- Makers see [stats](creators.md#see-how-your-game-does) for their own games. The server keeps one row per game, day and browser for up to 90 days, with a hashed browser ID, plays and seconds played. Makers only see totals.
- The browser stores recent games, personal scores, generated bookmarks, sound preference and submission receipts. Anyone with a receipt can check the corresponding submission.
- Older comments keep their original aliases. New ones display the signed-in username. Authors can remove their own comments after signing in on another device.
- When exposing a copy beyond localhost, configure the exact `PUBLIC_ORIGIN`, use HTTPS and keep review access private. Without a configured `ADMIN_KEY`, review is disabled for non-local servers. Keep secrets outside the working tree. Only enable `TRUST_PROXY` if your own reverse proxy removes untrusted forwarding headers and the application cannot be reached around it.

[Back to Slop](../README.md)
