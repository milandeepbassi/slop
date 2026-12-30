# iOS and Android apps

The [`mobile`](../mobile) folder holds one Expo project for both apps. It opens the live feed at [slop.tradingstack.co.uk](https://slop.tradingstack.co.uk/) and adds:

- An **offline arcade** with the eight starter games packed inside the app. It opens when there's no connection or the site is down.
- The phone's own share sheet for games and score challenges.
- Links to `/g/…` and `/mix` that can open in the app, and `slop://` links.
- Android back button support, a light tap when the game changes, and recovery if the system closes the page in the background.

New games and site changes appear in the app without a store update. Changes inside `mobile` need a new build.

## Try it

Every pull request that touches the app builds it in the **Mobile** workflow. Open the run in GitHub Actions and download `slop-android-test-apk` to install it on an Android phone. The same run saves screenshots from an Android emulator and an iPhone simulator.

To work on it locally, run these in the repository:

```sh
cd mobile
npm ci
npx expo run:android
```

`npx expo run:ios` needs a Mac. On Windows, use the cloud builds below. The app uses native code outside Expo Go, so use a build.

## Before the first submission

The app builds without these. Apple or Google can reject it until they're done.

| Needed | Why |
| --- | --- |
| Delete an account from the profile screen | Apple requires it in any app that lets people create an account ([5.1.1(v)](https://developer.apple.com/app-store/review/guidelines/#5.1.1)). Google Play has a similar rule and also asks for a web link. |
| Block another player | Apple requires it for comments and submitted games ([1.2](https://developer.apple.com/app-store/review/guidelines/#1.2) and [4.7.1](https://developer.apple.com/app-store/review/guidelines/#4.7)). Reporting and comment filters already exist. |
| A privacy policy and a contact address on the site | Both stores ask for the policy link. Apple also wants it reachable inside the app. |
| Say that game ideas go to an outside AI provider, and ask first | Apple requires clear consent if personal data goes to third-party AI ([5.1.2(i)](https://developer.apple.com/app-store/review/guidelines/#5.1.2)). A typed prompt can contain it. |
| Age limits for submitted games | Apple asks for a way to flag and restrict games above the app's age rating ([4.7.5](https://developer.apple.com/app-store/review/guidelines/#4.7)). |
| Link files on the site | `/.well-known/apple-app-site-association` needs the Apple Team ID. `/.well-known/assetlinks.json` needs the Play signing fingerprint. Until then, web links open in the browser. Apple's rule 4.7.4 asks for these links. |

Apple can also reject apps that feel like a repackaged website ([4.2](https://developer.apple.com/app-store/review/guidelines/#4.2)). The offline arcade and native sharing help. Mention both in the review notes, along with the fact that games are HTML5 mini games under 4.7.

## Build and submit

You need an [Apple Developer](https://developer.apple.com/programs/) membership, a [Google Play Console](https://play.google.com/console/) account and a free [Expo](https://expo.dev/) account. EAS builds both apps in the cloud, so a Windows computer works.

```sh
cd mobile
npx eas-cli@latest login
npx eas-cli@latest init
npx eas-cli@latest build --platform all --profile production
npx eas-cli@latest submit --platform ios --profile production --latest
```

`init` adds a project ID to `app.json`. Commit it. The iOS build asks for your Apple sign-in and creates the certificates. `submit` sends it to TestFlight. Finish the listing and send it for review in App Store Connect.

For the first Android release, download the `.aab` from the build page and upload it by hand in Play Console. Personal Play accounts created after 13 November 2023 must run a closed test with at least 12 people for 14 days in a row before they can publish ([Google's rule](https://support.google.com/googleplay/android-developer/answer/14151465)).

The app ID is `uk.co.tradingstack.slop` on both stores. Change it in `app.json` before the first upload if you want another one. It's permanent after that.

If you fork Slop, change the name, icons, app ID and the site address in `app.json` and `src/links.mjs`.

[Back to Slop](../README.md)
