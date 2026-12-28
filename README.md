# Dūta

**Talk to anyone, in their language. Nothing arrives until code has checked that the meaning survived.**

[![Dūta. Say it your way, they hear it in theirs. Click to watch the 90-second demo](docs/images/cover.jpg)](https://youtu.be/-4R4xT61z6I)

[![Checks](https://github.com/redcode333/duta/actions/workflows/checks.yml/badge.svg)](https://github.com/redcode333/duta/actions/workflows/checks.yml)

**[▶ Watch the demo](https://youtu.be/-4R4xT61z6I)** (90 seconds) · **[Try it now](https://upbeat-starfish-388.convex.site/#try)** (no sign-up, no camera) · [Open the app](https://upbeat-starfish-388.convex.site/app.html#/try) · [Full guide](docs/guide.md) · [Build log](hackathon.md)

You and your landlord, your new team or your grandma do not share a language. Record a video, talk or type in yours. They see and hear it in theirs, on their own phone, with no app and no account. Dūta (दूत, Sanskrit for messenger) reads every message back first. **If a time, an amount, a name or a "not" changed, it is not sent.**

## Record it, check it, send it

| 1. Record or type. Read what will arrive | 2. Say yes. They watch it in their language |
|---|---|
| ![The recorder asks: Is this what you mean? It shows "I will arrive on Monday.", the Spanish "Llegaré el lunes." and what that means read back. Grandma's phone is still empty](docs/images/record-approve.jpg) | ![Grandma can watch it now. Every step has its time, and her phone shows the video of the sample face with the Spanish words](docs/images/record-done.jpg) |

<sub>A real run on the live site, 27 December 2026, typed, with a sample face made by AI. Ready to read in 5.5 s, video 17 s after the yes, 4.5 cents.</sub>

**Test it in a minute:** open [the recorder](https://upbeat-starfish-388.convex.site/#try), press **Translate it**, read it, say yes. The phone beside it is live: scan the code and hold it yourself. Then [try to get a wrong word past it](https://upbeat-starfish-388.convex.site/app.html#/check).

## What you can do

- **Video, voice, photo or text,** in eleven languages, any to any.
- **A voice that fits you.** A man's or a woman's, from how you sound and never guessed from your face. One tap changes it.
- **Send in WhatsApp or iMessage.** The checked words land in the chat you already have, with a link to answer. The answer is checked too.
- **Groups with nicknames, not numbers.** Each person gets their own language. Choose who may hear a message, and nobody else can open it.

## How it differs

Good translators exist. They show you a result and leave it to you to notice a mistake, in a language you cannot read. **Dūta does not deliver it.**

| | If the translation is wrong | What it does better than Dūta |
|---|---|---|
| [WhatsApp's own translation](https://faq.whatsapp.com/2338676069842964/) | The page does not say. You read what it gives you | Already inside your chat. Works on the phone itself |
| [Apple Live Translation](https://support.apple.com/en-us/123720) | It is sent. Apple says to check important information | Live calls, on the device |
| [Google Translate](https://blog.google/products-and-platforms/products/translate/live-translate-with-headphones/) | You hear it as it comes | 70+ languages, in real time |
| [DeepL Voice](https://support.deepl.com/hc/en-us/articles/26941890203292-Translate-group-conversations) | Each person reads and hears it | Live group conversations |
| [HeyGen](https://help.heygen.com/en/articles/10029081-how-to-get-started-with-video-translation) | You can proofread the script yourself | Your own voice, 180+ languages |
| [Echo Trans](https://www.producthunt.com/posts/echo-trans) | You compare two texts and decide | Simple, needs no second person |
| **Dūta** | **It is held, and you see which fact changed** | |

What we have not found together anywhere else: a stop instead of a warning, each language of a group checked on its own, private messages inside a group that knows only nicknames, and the same check on text, voice, video and chats.

<sub>From each product's own pages, and Echo Trans from its Product Hunt listing, read on 25 December 2026. They may have changed since.</sub>

## How it works

![One Convex workflow per message. The browser and the phone are live. A checked message can go into the chat two people already have, and Photon brings in those who text Dūta itself. AssemblyAI hears, Hedra translates and speaks, plain code checks, and Sentry times it](docs/images/architecture.svg)

One model translates. A model from another family translates it back without seeing the original. A third compares the words. Then [eleven rules in plain code](convex/meaning/check.ts) decide, not a model. The voice is made meanwhile, so nobody waits, but it stays locked until the check passes.

**Engineering docs:** [Architecture](docs/architecture.md), the flow, the data and every failure path · [Decisions](docs/decisions.md), what was chosen, what it costs and what showed it was needed · [Accuracy](docs/accuracy.md), the method and every miss · [Server guide](convex/README.md), file by file

## Convex runs all of it

There is no other server. This is what each part does for a message:

| Convex feature | What it does here |
|---|---|
| **Workflow** component | One durable run per message, and one inside it for each language of a group. After a restart it carries on from the last finished step. [`pipeline.ts`](convex/pipeline.ts) |
| **Transactions** | The check and the delivery are one step, so nobody can ever see a message that has not passed. [`pipeline.ts`](convex/pipeline.ts) |
| **Realtime queries** | Both phones change at the same moment, with no polling. The mirrored phone follows play and pause. [`demo.ts`](convex/demo.ts) |
| **Rate limiter** component | Messages a minute, and a daily budget in cents that is held before it is spent. [`limits.ts`](convex/limits.ts) |
| **Action retrier** component | Asks the stand-in model again if it fails. [`llm.ts`](convex/llm.ts) |
| **File storage** | Recordings, photos and videos. A voice is locked until the check passes, and deleted if it fails. [`voice.ts`](convex/voice.ts) |
| **HTTP actions** | Signed callbacks from Hedra and Photon, and transcripts from AssemblyAI. [`http.ts`](convex/http.ts) |
| **Cron jobs** | Delete old files, numbers and group messages every hour. [`crons.ts`](convex/crons.ts) |
| **Static hosting** component | Serves the website from the same deployment. [`convex.config.ts`](convex/convex.config.ts) |

## The other partners

| Partner | What it does here | Without it |
|---|---|---|
| **[Hedra](https://www.hedra.com)** | The three language models, the voice (ElevenLabs v3) and the talking video (Character 3). [`hedra.ts`](convex/hedra.ts), [`video.ts`](convex/video.ts) | No translation, no voice, no face |
| **[AssemblyAI](https://www.assemblyai.com)** | Turns speech into words, even when you change language, and times each subtitle. [`assemblyai.ts`](convex/assemblyai.ts) | You could only type |
| **[Photon](https://photon.codes)** | Dūta's own number in WhatsApp and iMessage: texts and voice notes. [`photon.ts`](convex/photon.ts), [`chat.ts`](convex/chat.ts) | You could not text Dūta |
| **[Sentry](https://sentry.io)** | A trace for each message, a span for each stage. It never receives the words. [`sentry.ts`](convex/sentry.ts) | Slow or failed steps would go unseen |

Real job ids are in the [build log](hackathon.md).

## How well it works

| Measured on the live backend | Result |
|---|---|
| Mistakes planted in a translation, then caught | **30 of 30** saved, 10 of 10 live |
| Group messages delivered | 156 of 180 |
| Of those 156, wrong when read afterwards | **9** |
| Time to checked text, one person | 3.9 s median |

The languages, the method and every miss by name are in [accuracy](docs/accuracy.md).

## What it can't do yet

- **A wrong translation can still pass,** as the 9 above did, and a right one can be held. No native speaker has checked the translations yet.
- **It is not end-to-end encrypted.** Dūta has to read a message to check it. Recordings, voices and videos are deleted after a day.
- **The voice is ready-made,** not a copy of yours.
- **It is for messages, not live calls,** and it takes a few seconds.
- **Not tried on real phones yet:** iMessage on an Apple device, and texting Dūta between two phones.
- **The demo shares one daily budget.** When it is used up, it says so and offers a saved run.

The whole list is in [the guide](docs/guide.md#what-it-cant-do-yet).

## What comes next

These are plans, not features.

1. **Native speakers** review each language, and their corrections become tests.
2. **Your own voice,** if you ask for it, once a voice copy can be deleted again.
3. **More languages,** each measured before it is switched on.
4. **Fewer correct messages held,** starting with the ones named in [accuracy](docs/accuracy.md).
5. **Word lists for teams,** so a clinic, a site or a shop keeps its own terms.

## Run it yourself

You need Node 22.18 or newer.

```
git clone https://github.com/redcode333/duta.git
cd duta && npm install
npx convex dev      # your own backend
npm run dev         # in a second window: the site
npm test            # 586 tests, no keys needed
```

Set `HEDRA_API_KEY`, `HEDRA_DAILY_CAP_CENTS` and `ASSEMBLYAI_API_KEY` with `npx convex env set`. The optional keys, and notes for Windows and Linux, are in [the guide](docs/guide.md#run-it-yourself).

## Credits

Built for week 2 of [Build Break](https://buildbreak.sh). The code is under the [Apache License 2.0](LICENSE). The sample faces are made by AI and are nobody. The demo film uses paintings in the public domain by Brown, Bruegel, Friedrich, Hokusai, Michelangelo, Renoir, Van Gogh and Vermeer, and instrument sounds from FluidR3 GM ([CC BY 3.0](https://creativecommons.org/licenses/by/3.0/us/)).
