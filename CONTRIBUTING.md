# Contribute to Slop

Want your own hosted game in the feed? [Submit a link](docs/creators.md). To change the arcade or add an original bundled game, fork this repository and open a pull request against `main`. The maintainer reviews and merges changes. A small pull request with a playable example is easiest to review.

## How changes go live

The Arcade workflow checks the build, server, Chromium, WebKit and Docker. Browser tests are split across several machines, and all of them must pass. Pull requests run without production credentials. If you add commits after approval, the maintainer reviews the new version.

When the owner approves and merges a contribution, the same checks run on the merged commit. The release workflow publishes that commit if it is still the tip of `main`. The owner can also merge their own in-repository changes or publish a tested `main` commit manually. Forks run independently. They have no access to the original site's publishing credentials.

## Run and test

Follow the [local setup](README.md#run-your-own-arcade), then run `npm run check`. For player changes, install the Playwright browsers with `npx playwright install chromium webkit` and run `npm run test:e2e`. Include the game ID, controls, browser and viewport you tested. Screenshots or a short clip are helpful for visual changes.

## Add a bundled game

1. Pick a unique lowercase ID. Create `public/games/<id>/index.html` with original code and assets. Keep rendering and sound local. Start muted and give players a first move they can make with one hand.
2. Add one entry to [the catalog](public/catalog.json). Use a nearby game's fields as a guide. Include an original portrait WebP cover. Run `npm run cards` with Chromium installed to create the share image. Include only relevant asset changes in the pull request.
3. Follow the play, score, pause, mute and restart conventions of an existing game. The build adds the shared gesture helper. Vertical swiping should switch games without recording a play.
4. Add a starting gesture to [the test inputs](quality/gestures.json). Each row contains x and y as fractions of the frame, hold time in milliseconds and the horizontal drag fraction. Run `npm run build` and `node quality/tour.mjs <id>`.
5. Check touch input and a short viewport. Test game over, replay, pause and leaving the game mid-round.

For a generator change, include representative seeds and show how you checked playability. Aim to preserve shared challenges.

Keep credentials, user data, receipts, review screenshots and local databases out of commits. Only contribute material you can distribute under the [MIT License](LICENSES/MIT.txt). You keep your copyright and contribute under MIT, and Slop publishes the result under its [own licences](docs/licensing.md). Document compatible third-party licenses alongside any new dependencies.
