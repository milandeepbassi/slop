# Slop · The build conversation

[Slop](../README.md) · [JSON export](prompts.json) · [Download raw JSON](https://raw.githubusercontent.com/milandeepbassi/slop/main/docs/prompts.json)

This edited transcript follows 27 selected prompts, from the first pitch to player prompts and creator profiles. Private details and a few asides have been removed at the creator’s request. Assistant replies are selected excerpts, with gaps marked. Formatting and spacing have been normalized.

The first playable version had eight games. The request for a hundred more brought the launch catalog to 108. The standalone version in this repository has a local review screen so people can run their own arcade.

## 01 · The pitch

**Creator**

> Imagine Instagram Reels or TikTok, but for vibe coded slop games. That's it

_Assistant reply omitted from this copy._

## 02 · Play the feed

**Creator**

> [Link redacted] Like for example, yeah, I gave you my X link. So go on my Chrome. If you scroll for 60 seconds or through 30, 40 posts, I promise you, there'll be games in there, videos that you think I'd played that for two, three minutes. And this platform needs to be able to allow people to submit their websites, their games and portrait mode, free, and just have them hooked in. You play for a bit and you swipe to the next one.

_Assistant reply omitted from this copy._

## 03 · Build it

**Creator**

> I trust in you, ChatGPT, to basically build this product. I trust in you to make all the sub-agents that you need

**Assistant · excerpt**

The feed passed the swipe test in Chromium and WebKit. I moved through all eight games, wrapped back to the start, and reversed direction without recording a single play. Tapping or steering did register. I also verified saves, reports, and score challenges.

## 04 · A hundred more

**Creator**

> This is brilliant, um, can you add a hundred games to this? [Redacted]

**Assistant · excerpt**

I’ll add 100 games to the eight you’ve played, for 108 total.

## 05 · What runs where

**Creator**

> No, like does this actually need a backend? How, how is it working? [Redacted]

**Assistant · excerpt**

The games run in the browser. The backend stores submissions, approvals, reports, likes and saves.

## 06 · Private correction

**Creator**

> [Redacted]

_Assistant reply omitted from this copy._

## 07 · An endless queue

**Creator**

> Hear me out now, you've got a hundred games. What if, as people play, you persistently generate new games in the background and it never ends? Slop just never ends. You go one game at a time or maybe two games at a time. As someone gets closer to the limit, perhaps you bulk make the games or like speed up making the games or something. Just trying to think. And then obviously you can repeat games as well, right? So we can mix that up. Just procedurally generating all of these games while people scroll

**Assistant · excerpt**

Yes. I’d make Slop endless by mixing the originals, community games, fresh procedural games and occasional favourites. I’ll build a background generator that keeps two new games ready and builds a bigger buffer when someone swipes quickly. Each generated game will have a seed so a friend opening your link gets the same challenge. That can run in the browser without a paid AI call per swipe.

## 08 · One report

**Creator**

> How do you prevent someone from putting malicious content on the website? And then also, how do you allow people to report something? Perhaps one report instantly removes it? For at least for review? And that review should be just done manually by me in the database, I guess, for now

**Assistant · excerpt**

Submissions already stay private until you approve them. Players can open ••• → Report game, and the game runs in a restricted frame. I’ll make the first report immediately quarantine a community game until you review it. That gives one person the power to hide a game, so I’ll add abuse limits and keep a review history.

## 09 · Keep it light

**Creator**

> Yeah, but how would slash admin be protected? I don't want to put auth or anything on this. I'm trying to keep it as light as possible

**Assistant · excerpt**

I’ll take `/admin` and the moderation API off the public site entirely. Visitors won’t need accounts, and there won’t be an admin password or hidden link.

## 10 · Open source

**Creator**

> Can you open source the code for this repo, put it on my GitHub, and then just open source the code?

**Assistant · excerpt**

I’ll publish a public GitHub repo called `slop` under your account, using the MIT license for the original code and artwork. I’ll check the bundled licenses and scan the exact files going public so credentials, player data, reports and private review records stay out.

## 11 · Share the prompts

**Creator**

> Can you put up like a copy of this chat as well as an export so people can see how this was prompted? And make a nice readme and everything like that as well. Then we'll go like that

_Assistant reply omitted from this copy._

## 12 · Credit the original

**Creator**

> Yeah, and if people fork it, they just need to credit the original where it came from. Well, I don't know what license that is

**Assistant · excerpt**

MIT fits what you described. I’ll put your GitHub name and the original repo URL in the copyright notice that forks must keep. MIT doesn’t require a visible footer, so I’ll also give people a one-line credit they can use. The README will link to a readable chat copy and a downloadable prompt export, with gaps in the assistant transcript clearly marked.

_Slop has since moved to the [GNU AGPL](licensing.md)._

## 13 · The first hour

**Creator**

> Oh yeah, and then put like, for example, you've been working for just literally one hour, so that's also a good thing to say, like 60 minutes to build this whole product

**Assistant · excerpt**

I’ll put ‘From a chat prompt to a playable arcade in under 60 minutes’ near the top of the README. That’s accurate for the first working version.

## 14 · Private details

**Creator**

> Don't put any information about my [redacted]. Can you extract that from the chat logs? Just redact it, like about how you use [redacted] and stuff

_Assistant reply omitted from this copy._

## 15 · A place to talk

**Creator**

> Genius idea, I just got told. What if you can now upvote the games and like thumbs up, thumbs down the game? That's it. And comment, leave comments. Why not? Fuck it, why not?

**Assistant · excerpt**

I’ll add thumbs up, thumbs down and comments to each game. People can change their vote without signing in. I’ll give comments the same first-report rule as games, so a reported comment disappears until you review it.

## 16 · Self-hosting

**Creator**

> Can you also enable a Dockerfile so someone can just host this app themselves as well if they wanted to?

_Assistant reply omitted from this copy._

## 17 · AI game design

**Creator**

> […] can we implement a basic OpenAI integration with the randomly generating of the games basically next? […]

_Assistant reply omitted from this copy._

## 18 · Aiming without swiping

**Creator**

> On one of the games that you have, where you play like pool, uh, an issue I'm having is like when you try and move stuff around, it swipes on the page. I'm not sure if you know how to fix that one

_Assistant reply omitted from this copy._

## 19 · Another thousand games

**Creator**

> […] can u generate 1000 more games for me yourself […] Without using my API keys

_Assistant reply omitted from this copy._

## 20 · More variety

**Creator**

> Can we add more variety and creativity to them?

_Assistant reply omitted from this copy._

## 21 · More categories

**Creator**

> You can build some shooters too or adventure, horror, lots of categories

**Assistant · excerpt**

Shooters, adventure and horror each have 80 slots in the new collection. I’m also checking how the games feel back to back, so the next swipe changes what you do as well as what you see.

## 22 · A player’s idea

**Creator**

> Can we make it so when people request a game with AI they can influence the game??

_Assistant reply omitted from this copy._

## 23 · Just one prompt

**Creator**

> No no just let them type a prompt

_Assistant reply omitted from this copy._

## 24 · An example

**Creator**

> Like give a example prompt too

_Assistant reply omitted from this copy._

## 25 · Claiming a name

**Creator**

> Can we let people claim a profile with a username but have passwords be random characters they remember or something or screenshot so its easy to onboard

_Assistant reply omitted from this copy._

## 26 · Creator credit

**Creator**

> This way when someone makes a game their username can show they made it?

_Assistant reply omitted from this copy._

## 27 · Comment credit

**Creator**

> Same with commenting make u need to do this

_Assistant reply omitted from this copy._

---

[Return to Slop](../README.md) · [The eight starter games](games.md) · [AI game design](generation.md)
