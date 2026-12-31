# Licensing

Slop is open source, under two licences. Bundled libraries and typefaces keep their [own notices](../THIRD_PARTY_NOTICES.txt).

| What | Licence |
| --- | --- |
| The site: the app, the server, the starter games, Slop Mix, the artwork and everything else not named below | [GNU AGPL, version 3 only](../LICENSE) |
| [Slop Maker](slop-maker.md), everything in `maker/` | [MIT](../maker/LICENSE) |
| What games and tools are built with, listed next | [MIT](../LICENSES/MIT.txt) |

The MIT parts are:

- [`public/games/bridge.js`](../public/games/bridge.js), the helper that a game can load or copy.
- [`public/games/studio/`](../public/games/studio), the player that runs AI games.
- In [`server/gen/`](../server/gen): `acorn.mjs`, `craft.mjs`, `edits.mjs`, `examples.mjs`, `players.mjs`, `three-names.mjs` and `vector.mjs`, the instructions, examples and checks for AI games.

`three.js` and `acorn.mjs` are other people's work, also under MIT, with their own copyright notices.

Slop Maker builds the player and those checks into the app. Before building in any other file from the site, add it to this list, or the app falls under the AGPL.

## Games made for Slop

The AGPL does not cover a game because it was made with Slop, plays in Slop's feed, loads the helper or contains code from the examples above. Its maker chooses its licence. Copying one of the starter games is different: their code is part of the site.

## Running your own copy

You can run, change and sell your own version. If you change the site and let people use it over a network, the AGPL asks you to offer those people the source of your version. Section 13 of the [licence](../LICENSE) has the exact terms.

## Earlier versions

Slop started under the MIT License. Versions published before this page was added stay under it.

## Contributions

You keep the copyright in what you contribute. You contribute it under the [MIT License](../LICENSES/MIT.txt), and it is published as part of Slop under the licence of the files it goes into. This lets the maintainer combine it with the live site's private hosting code.
