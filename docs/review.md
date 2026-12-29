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
| Bundled game or Slop Mix challenge | Report added to the queue | Reproduce the problem using its game ID, fix the source and resolve the report. |
| Comment | Removed from the public thread pending review | Restore or permanently remove it in **Comments**. |

Resolving a report leaves a hidden game hidden. A repeat report from the same browser cannot take the restored item down again. A single malicious reporter can still interrupt availability. Reports are a reason to check an item, never proof of wrongdoing.

## What the player protects

Submitted games run inside a sandboxed iframe with scripts enabled. Players see the external domain and choose when to load it. The parent restricts browser permissions and accepts game messages from the matching frame. A running community game is periodically rechecked against the approval record.

An external creator can change a page after review. It can display misleading content, contact other services or consume device resources. The sandbox and comment filters cannot catch everything. Leave and report suspicious games. For an untrusted submission, review in an isolated browser profile without sensitive sessions.

## Data and limits

- The server stores submissions, cover images, approvals, reports, public comments and anonymous game state in `.data/arcade.sqlite` by default. Keep the whole data directory private. Back up SQLite consistently, including any active write-ahead log.
- An HTTP-only browser cookie supports anonymous votes, saves and comment ownership. Clearing it can break access to those actions. Browser-based controls are vulnerable to people using multiple devices or clearing data.
- The browser stores recent games, personal scores, generated bookmarks, sound preference and submission receipts. Anyone with a receipt can check the corresponding submission.
- A generated nickname belongs to one browser and game. Posting limits and the text filter discourage spam. Keep personal information out of public comments.
- When exposing a copy beyond localhost, configure the exact `PUBLIC_ORIGIN`, use HTTPS and keep review access private. Without a configured `ADMIN_KEY`, review is disabled for non-local servers. Keep secrets outside the working tree. Only enable `TRUST_PROXY` if your own reverse proxy removes untrusted forwarding headers and the application cannot be reached around it.

[Back to Slop](../README.md)
