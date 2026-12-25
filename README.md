# Dūta

**Talk to someone who does not share your language. Nothing arrives until code has checked that the meaning survived.**

[![Checks](https://github.com/redcode333/duta/actions/workflows/checks.yml/badge.svg)](https://github.com/redcode333/duta/actions/workflows/checks.yml)

**[Try it](https://upbeat-starfish-388.convex.site/app.html#/send)** · [Open the site](https://upbeat-starfish-388.convex.site) · [A photo that talks](https://upbeat-starfish-388.convex.site/app.html#/photo) · [Tell a group](https://upbeat-starfish-388.convex.site/app.html#/group) · [WhatsApp and iMessage](https://upbeat-starfish-388.convex.site/app.html#/chats) · [Break it on purpose](https://upbeat-starfish-388.convex.site/app.html#/check)

![The word "not" falls out of a sentence, and a paper pigeon catches it](docs/images/story.gif)

"Delivery is Saturday, not Friday." Lose one small word and the truck leaves on the wrong day. A translator hands you the sentence and hopes. Dūta (दूत, Sanskrit for messenger) reads it back first, and keeps it if anything changed.

| Delivered | Held, broken here on purpose |
|---|---|
| ![A message to Rosa in Tagalog, with "not" and 8:00 checked](docs/images/delivered.png) | ![One tablet, not two, came back as two, not one, so it was not sent](docs/images/held.png) |

## Try it in a minute, with your own phone

Open [the app](https://upbeat-starfish-388.convex.site/app.html#/send). There is nothing to sign up for and nothing to install. The phone in the picture is live. Scan the code beside it and the phone in your hand is that person's too: both show the same moment, and either can answer.

| | What to do | What you see |
|---|---|---|
| **[Talk](https://upbeat-starfish-388.convex.site/app.html#/send)** | Hold the button and speak, or type | Rosa hears it in Tagalog. Tap her answer and it comes back in your language |
| **[Photo](https://upbeat-starfish-388.convex.site/app.html#/photo)** | Choose a photo, or use the sample face | The face says your message in their language, with subtitles |
| **[Group](https://upbeat-starfish-388.convex.site/app.html#/group)** | Send to six people in six languages, then break one on purpose | Five arrive, the broken one does not. Any number of real phones can scan in |
| **[Chats](https://upbeat-starfish-388.convex.site/app.html#/chats)** | Give your number and text Dūta | The same check inside WhatsApp or iMessage |
| **[Catch a mistake](https://upbeat-starfish-388.convex.site/app.html#/check)** | Swap the numbers, change the hour or lose the "not" | It is stopped at the check, and nothing reaches the phone |

![One message to six people. The Korean was swapped on purpose, so only the Korean phone stayed empty](docs/images/stage.png)

The bird stops where the message really is: under each stop is who did that part and how long it took. If the day's budget is used up, some of the ready-made sentences show a saved real run and say which day it is from. Everything else says that the budget is used up. Anything that is only an example is marked "Example".

## The short version

- **Speak or type in one of eleven languages:** English, Spanish, Tagalog, Arabic, Chinese, Korean, Hindi, French, German, Portuguese and Japanese. Any of them to any other.
- **They hear a voice in theirs,** on their own phone, from a link. No app and no account.
- **One message, a whole group.** Everyone hears it in their own language. If one language goes wrong, only that one is held.
- **Your photo can say it,** with word-by-word subtitles.
- **Text it from WhatsApp or iMessage.** One of you can use one and the other the other.
- **When something is held you see why:** "06:00 came back as 05:00". Say it again and it goes to the held language only.

## How the check works

![How a message crosses](docs/images/how-it-works.svg)

1. One model translates. It never judges its own work.
2. A model from another family writes down the facts of your message, then translates the result back without having seen the original.
3. A third compares the words of the two.
4. **Code decides.** Eleven rules in [`convex/check.ts`](convex/check.ts) compare the two sides: every "not", numbers, money, dates, times, names, politeness, nothing left out, the right language, changed words, and two readings that agree.
5. If a rule fails, it is translated once more with the reasons. If it still fails, nothing is sent. What could not be checked is held as well.

The voice is made while the check runs, so you do not wait for it. It stays locked in storage, and a failed check deletes it.

## How well it works

Measured on the live backend, with the misses counted. The method, every table and the wrong ones by name are in [docs/accuracy.md](docs/accuracy.md).

| | Result |
|---|---|
| Mistakes planted in a translation, then caught | **30 of 30** saved replies, and 10 of 10 in a fresh live run |
| Group messages delivered, over three sets of 60 | 156 of 180 |
| Of those 156, wrong when read afterwards | **9** |
| Correct messages held by mistake, in the last set | 6 of 60 |
| Time to checked text, one person | 3.9 s median |
| Time until all six languages of a group can be played | 12.4 s |

These are for English into Spanish, Tagalog, Arabic, Chinese, Korean and Hindi. French, German, Portuguese and Japanese were added on 25 December and measured once, with ten new messages each: 34 of 40 arrived and none of those was wrong. Of the 6 held, 5 were correct translations held by mistake. After two of those causes were fixed, six new messages to each: 20 of 24 arrived, none wrong, and the 4 held were correct too. No mistakes were planted in these four.

## What each partner does

| Partner | What it does here | Where |
|---|---|---|
| **Convex** | Everything on the server. One durable workflow per message, and one inside it for each language of a group. Realtime queries keep both phones live. File storage, webhooks, hourly clean-up, rate and spending limits, and the website itself | [`pipeline.ts`](convex/pipeline.ts), [`limits.ts`](convex/limits.ts), [`schema.ts`](convex/schema.ts) |
| **Hedra** | All three language models, the voice (ElevenLabs v3) and the talking photo (Character 3) | [`llm.ts`](convex/llm.ts), [`hedra.ts`](convex/hedra.ts) |
| **AssemblyAI** | Turns recordings into words, and times each word of a video for its subtitles | [`assemblyai.ts`](convex/assemblyai.ts) |
| **Photon** | WhatsApp and iMessage, texts and voice notes | [`photon.ts`](convex/photon.ts), [`chat.ts`](convex/chat.ts) |
| **Sentry** | A trace for each message with a span for each stage, and an event for each failure. It never receives the words | [`sentry.ts`](convex/sentry.ts), [`src/sentry.ts`](src/sentry.ts) |

## What it can't do yet

- **A wrong translation can still pass.** Words lost inside a sentence, or one word with two meanings: "indoor painting" once reached Chinese as art.
- **A right one can be held.** "I'm proud of you" still is.
- **No native speaker has checked** the translations or the app's own words.
- **The chats have not been tried between two real phones.** WhatsApp has been tested with one phone, iMessage only in tests.
- **The headings, the menu and the tour of tools are in English.** The writing screen, the other person's phone, groups and chats speak all eleven.
- **It is not end-to-end encrypted.** Dūta has to read a message to translate and check it. Messages in a group are deleted after seven days, and recordings, voices, photos and videos after one.
- **The demo has a daily budget** that everyone shares. When it is used up, it says so.

## Run it yourself

You need Node 22.18 or newer.

```
git clone https://github.com/redcode333/duta.git
cd duta
npm install
npx convex dev      # makes your own backend and keeps it up to date
npm run dev         # in a second window: the site
```

Set the keys on the backend, never in the code: `npx convex env set HEDRA_API_KEY ...`

| Key | Needed for |
|---|---|
| `HEDRA_API_KEY`, `HEDRA_DAILY_CAP_CENTS` | Anything at all. The cap is in US cents a day, for example `300` |
| `ASSEMBLYAI_API_KEY` | Speaking, and subtitles |
| `GROQ_API_KEY`, `GEMINI_API_KEY` | Optional. Stand-ins when a model on Hedra does not answer |
| `SENTRY_DSN`, and `VITE_SENTRY_DSN` in `.env.local` | Optional. Error reports |
| `PHOTON_API_KEY`, `PHOTON_PROJECT_ID`, `PHOTON_WEBHOOK_SECRET` | Optional. WhatsApp and iMessage. Point the webhook at `https://<your deployment>.convex.site/api/photon/webhook` |

AssemblyAI and Hedra call back to your deployment, so those two need one on the internet. Sign in when `npx convex dev` asks, and it makes one for you.

Without an account it runs a backend on your machine only. That is enough to open every page, but not to send. Two systems need one thing more for it:

- **Linux:** if it stops at "cross-device link", keep its temporary files beside the project: `mkdir -p .convex/tmp && TMPDIR=$PWD/.convex/tmp npx convex dev`
- **Windows:** turn on Developer Mode in Settings, because it makes symbolic links.

## Checks

```
npm test              # 503 tests: the rules, the languages, groups and permissions, chats, limits, deletion
npm run typecheck
npm run replay        # runs the check again over saved model replies. No key, no cost
npm run smoke         # sends real messages through your backend and prints every rule
npm run false-alarms  # measures wrong holds and missed mistakes, live
```

The tests use saved replies from real runs as well as invented ones, so a change to a rule that starts holding good messages fails at once.

## Where things are

| Folder | What is in it |
|---|---|
| `convex/` | The backend. Start at `pipeline.ts`, then `check.ts` |
| `src/landing/`, `src/app/`, `src/phone/`, `src/group/` | The site, the app, the other person's phone, and groups |
| `src/app/stage/`, `convex/show.ts` | The five tools on one page, and the mistakes made on purpose |
| `scripts/`, `testdata/` | The measurements and what they returned |
| [`hackathon.md`](hackathon.md) | The build log, with a job id for each partner |

Built for [Build Break](https://buildbreak.sh), week 2. The code is under the [Apache License 2.0](LICENSE).
