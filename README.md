# Dūta

**Talk to anyone, in their language. Nothing arrives until code has checked that the meaning survived.**

[![Dūta. Say it your way, they hear it in theirs. Click to watch the 90-second demo](docs/images/cover.jpg)](https://youtu.be/-4R4xT61z6I)

[![Checks](https://github.com/redcode333/duta/actions/workflows/checks.yml/badge.svg)](https://github.com/redcode333/duta/actions/workflows/checks.yml)

**[▶ Watch the demo](https://youtu.be/-4R4xT61z6I)** (90 seconds) · **[Try it live](https://upbeat-starfish-388.convex.site/app.html#/try)** · [The site](https://upbeat-starfish-388.convex.site) · [How it differs](#how-it-differs-from-what-you-already-use) · [How it is built](docs/architecture.md) · [What was measured](docs/accuracy.md) · [Build log](hackathon.md)

A landlord, a new boss, a supplier, a neighbour. When you do not share a language you smile, nod and say less than you mean. Dūta (दूत, Sanskrit for messenger) lets you talk. You speak yours, they hear theirs, on their own phone, with no app and no account. It reads every message back first, and keeps it if anything changed.

Built in week 2 of [Build Break](https://buildbreak.sh) on [Convex](https://convex.dev), with [Hedra](https://www.hedra.com), [AssemblyAI](https://www.assemblyai.com), [Photon](https://photon.codes) and [Sentry](https://sentry.io).

**Test it in a minute, with no sign-up and no camera:** open **[the recorder with a sample face](https://upbeat-starfish-388.convex.site/#try)**, press **Translate it**, read what will arrive, and say yes. The face speaks Spanish on Grandma's live phone beside it. Scan the code to hold her phone yourself. For your own face, [open the camera](https://upbeat-starfish-388.convex.site/#record).

## The short version

- **You speak yours, they hear theirs.** Type, talk, or send a photo or a short video of yourself. They open a link or scan a code: no app, no account. They answer in their language and you get it in yours.
- **A wrong message does not arrive.** Every message is translated back and compared with what you said, and plain code has the last word. If a time, an amount, a name or a "not" changed, it is held and you see which: "06:00 came back as 05:00".
- **It was measured, not just demoed.** Of 180 group messages, 156 arrived and 9 of those were wrong when read afterwards. The misses are counted [here](#how-well-it-works).
- **It was attacked, too.** 30 mistakes were planted in saved translations, and all 30 were caught. You can [plant one yourself](https://upbeat-starfish-388.convex.site/app.html#/check).
- **One message, a whole group.** Each person gets their own language. A mistake in one holds only that one.
- **Nicknames, not numbers.** You choose who may hear a message. Nobody else in the group can open it, not even the owner.
- **It goes into the chat you already have.** Tap **Send in WhatsApp** or **iMessage**, pick the person, and the checked words land in your usual chat with a link to answer in their language. No new contact, no number given to us. Any other app works from the phone's share sheet.
- **Eleven languages, any to any:** English, Spanish, Tagalog, Arabic, Chinese, Korean, Hindi, French, German, Portuguese and Japanese.

![You speak Hindi, they see you in Spanish. A still photo turns into a video of the same man speaking Spanish, with each subtitle lighting up as it is said](docs/images/speaks.gif)

<sub>From the demo film. The Spanish video is a real one made by Dūta. On the live site the same day, Hindi to Spanish took 4.0 s to the text and 21.5 s to the video ([job id](hackathon.md#live-runs)).</sub>

## What each partner does

| Partner | What it does here | Where |
|---|---|---|
| **[Convex](https://convex.dev)** | Everything on the server. One durable workflow per message, and one inside it for each language of a group. Realtime queries keep both phones live. File storage, webhooks, hourly clean-up, rate and spending limits, and the website itself. Four components: workflow, rate limiter, action retrier and static hosting | [`pipeline.ts`](convex/pipeline.ts), [`limits.ts`](convex/limits.ts), [`schema.ts`](convex/schema.ts), [`convex.config.ts`](convex/convex.config.ts) |
| **[Hedra](https://www.hedra.com)** | All three language models, the voice (ElevenLabs v3) and the talking photo (Character 3) | [`llm.ts`](convex/llm.ts), [`hedra.ts`](convex/hedra.ts), [`video.ts`](convex/video.ts) |
| **[AssemblyAI](https://www.assemblyai.com)** | Turns recordings into words, and times each word of a video for its subtitles | [`assemblyai.ts`](convex/assemblyai.ts) |
| **[Photon](https://photon.codes)** | Dūta's own number in WhatsApp and iMessage, for people who would rather text it than open a page. Texts and voice notes | [`photon.ts`](convex/photon.ts), [`chat.ts`](convex/chat.ts) |
| **[Sentry](https://sentry.io)** | A trace for each message with a span for each stage, and an event for each failure. It never receives the words | [`sentry.ts`](convex/sentry.ts), [`src/sentry.ts`](src/sentry.ts) |

Real job ids for each one are in the [build log](hackathon.md).

**Jump to:** [Try it](#try-it-in-a-minute-with-your-own-phone) · [In your own WhatsApp or iMessage](#in-the-chat-you-already-have) · [More than one language](#if-someone-knows-more-than-one-language) · [Groups](#a-group-without-giving-out-your-number) · [Why you can trust what arrives](#why-you-can-trust-what-arrives) · [How well it works](#how-well-it-works) · [How it differs](#how-it-differs-from-what-you-already-use) · [How it is built](#how-it-is-built) · [What it can't do yet](#what-it-cant-do-yet) · [Run it yourself](#run-it-yourself)

## Try it in a minute, with your own phone

Open [the app](https://upbeat-starfish-388.convex.site/app.html#/try). Three people are waiting, each with a message already written. Press Send, then tap their answer.

| Who | You send | They get | They answer, and you read |
|---|---|---|---|
| **[Your landlord](https://upbeat-starfish-388.convex.site/app.html#/try/landlord)**, German | "The heating is off. Can someone come on Friday before 6 pm?" | Text and a voice in German | "Yes, the technician is coming on Friday at 15:00." |
| **[Your team](https://upbeat-starfish-388.convex.site/app.html#/try/office)**, six juniors | "The client call is at 4 pm, not 3 pm. Please bring your slides." | Each their own language: Japanese, Spanish, Hindi, French, Korean, Portuguese | "Understood. I will bring the slides." |
| **[Your grandma](https://upbeat-starfish-388.convex.site/app.html#/try/grandma)**, Spanish | "Grandma, I am coming home on Sunday.", with a photo or a short video of you | A video of you saying it in Spanish | "What joy! I'll wait for you on Sunday with your favorite soup." |

| Your landlord | Your team | Your grandma |
|---|---|---|
| ![The message about the heating on Herr Weber's phone in German, and his answer back in English: the technician is coming on Friday at 15:00. Meaning checked](docs/images/scene-landlord.jpg) | ![One message to six juniors in six languages, all delivered. Yuki's phone shows it in Japanese, and Yuki's answer is back in English](docs/images/scene-team.jpg) | ![Carmen's phone plays a video of the sample face saying the message in Spanish, and Carmen's answer is back in English](docs/images/scene-grandma.jpg) |

<sub>Real runs on the live site, 25 December 2026. Text took about 4 s to one person and 7 to 9 s to six languages, and the video 21 to 31 s. The sample face is made by AI.</sub>

In the team, choose **Only some** and tell just Priya about her promotion. Then tap anyone else: it is not on their phone, and nothing says that it exists.

Every answer is checked on its way back too. Then press **Make it go wrong** and watch the same person's phone stay empty. The messages are only a start: change the words, choose your own language, or hold the button and talk.

The phone in the picture is live. Scan the code beside it and the phone in your hand is that person's too: both show the same moment, and either can answer.

### Record a video, and read it before it goes

**[Open the recorder](https://upbeat-starfish-388.convex.site/#record)**, on the first screen of the site. Choose who it is for and what they speak, and talk for up to 15 seconds. While you wait, each step shows as the server reports it: written down, translated, read back, compared. Then it stops and asks you: what you said, what they will get, and what it means when read back. **Nothing reaches the other phone until you say yes.** After that the voice and the new video are made, and arrive on the phone beside it.

That phone is their real page. Open it on your own by scanning the code: when you play or pause the video there, the copy on the first screen does the same.

| Before you say yes | After |
|---|---|
| ![The recorder asks: Is this what you mean? It shows "I will arrive on Monday.", the Spanish "Llegaré el lunes." and what that means read back. Grandma's phone is still empty](docs/images/record-approve.jpg) | ![Grandma can watch it now. Every step has its time, and her phone shows the video of the sample face with the Spanish words](docs/images/record-done.jpg) |

<sub>One real run on the live site, 27 December 2026, typed, with the sample face made by AI. It was ready to read after 5.5 s, and the video arrived 17 s after the yes. It cost 4.5 cents.</sub>

From a video of you, only one still and the sound of you speaking leave your device. The new video is made from those, in a ready-made voice. A low voice is offered a man's and a high one a woman's, measured on their own device and never guessed from a face. One tap changes it.

| [Talk](https://upbeat-starfish-388.convex.site/app.html#/send) | [Photo](https://upbeat-starfish-388.convex.site/app.html#/photo) |
|---|---|
| ![Talk: a message to Rosa in Tagalog, with "not" and 8:00 checked](docs/images/talk.jpg) | ![Photo: one photo and one sentence, and the face speaks their language](docs/images/photo.jpg) |
| Hold the button and speak, or type. Tap Rosa's answer and it comes back in your language | Choose a photo, or use the sample face. It says your message, with subtitles |
| **[Group](https://upbeat-starfish-388.convex.site/app.html#/group)** | **[WhatsApp and iMessage](https://upbeat-starfish-388.convex.site/app.html#/chats)** |
| ![Group: one message to six people. The Korean was swapped on purpose, so only the Korean phone stayed empty](docs/images/group.jpg) | ![Chats: a message in WhatsApp, read in Chinese, and the answer back in English](docs/images/chats.jpg) |
| Send to six people in six languages, then break one on purpose. Any number of real phones can scan in. This is a real run | The other way in: text Dūta itself. The same check runs inside the chat |

**[Now try to get a wrong word past it](https://upbeat-starfish-388.convex.site/app.html#/check).** Change the hour, swap the numbers or lose the "not". It stops at the check and nothing reaches the phone.

<img src="docs/images/held.jpg" width="560" alt="The hour changed from 8 to 9 on the way. The message says: Not sent. A time changed. 8:00 became 9:00">

The bird stops where the message really is: under each stop is who did that part and how long it took. If the day's budget is used up, or the models cannot be reached or paid, ready-made sentences show a saved real run and say which day it is from. Anything that is only an example is marked "Example".

## In the chat you already have

Nobody wants another inbox. So Dūta is the step before you send, not somebody new to talk to.

1. **Write or say it** in your language. Dūta translates it and checks it.
2. **Tap Send in WhatsApp, or iMessage.** It opens with the words written, and you pick who gets them. Your landlord reads: "Die Heizung ist aus. Kann jemand am Freitag vor 18 Uhr kommen?", and under it a link that says "Answer in your language" in German.
3. **They tap the link and answer in German.** That is checked too. It shows on your screen, and they can send it back into the same chat, in English.

![The landlord scene after Send. Under "Meaning checked. Delivered." are the buttons Send in WhatsApp, iMessage and Another app, and Herr Weber's phone shows the message in German](docs/images/send-in-whatsapp.jpg)

iMessage opens on an iPhone, iPad or Mac, though we have not yet tried that on a real Apple device. On anything else Dūta shows a code to scan with one, and "Another app" reaches the rest. The buttons only appear once a message has passed. A held one cannot be handed on. The link opens that one conversation, for anyone who has it, so **Start with someone else** gives the next person a new one.

You can also text Dūta itself: it has a number in WhatsApp and iMessage, through Photon, and passes on what survived the check between two people. That is [the other way in](https://upbeat-starfish-388.convex.site/app.html#/chats), not the main one.

## If someone knows more than one language

Most people Dūta is for do. "I speak" is where you start, not a box you are locked in.

- **Type in another one.** Dūta looks at the words, not only at your choice. Choose English, type in Spanish, and it is translated from Spanish.
- **Speak in another one.** It listens for your language, the other person's and English, so you can change over or mix two in one sentence. A borrowed word can still be misheard: in a Spanish recording "meeting" was heard as "mitin", a rally, and arrived that way.
- **Use theirs, if you know it.** Write to a German landlord in German and it goes as you said it. Nothing is translated, so nothing is claimed to be checked.
- **Each person still reads one language,** the one they chose, whatever the others use.

If the two of you share a language well, you do not need Dūta. It is for the moment when one of you would smile, nod and say less than you mean. When it is not sure which language it saw, your choice stands. The rule is in [`convex/meaning/language.ts`](convex/meaning/language.ts).

## A group, without giving out your number

![One sentence goes to six people in six languages. Five arrive. The Korean one came back as 5 instead of 6, so only that one waits](docs/images/group-film.jpg)

- **Join by QR code or link.** Pick a language and a nickname, and you are in. Nobody sees a phone number, because none is asked for.
- **Owner, admins, members.** Choose who may message everyone, who may invite, who sees the list, and whether new people wait for a yes.
- **Everyone, or only the people you choose.** A private message cannot be opened by anyone else in the group, not even the owner.
- **Each language is checked on its own.** Say it again and it goes to the held language only.

The rules are in one table, in [`convex/lib/groupRules.ts`](convex/lib/groupRules.ts).

## Why you can trust what arrives

An AI that translates can also be wrong, and you could not tell: it is in a language you do not read. So Dūta does not take its word for it.

![How a message crosses](docs/images/how-it-works.svg)

1. One model translates. It never judges its own work.
2. A model from another family writes down the facts of your message, then translates the result back without being shown the original.
3. A third compares the words of the two.
4. **Code decides.** Eleven rules in [`convex/meaning/check.ts`](convex/meaning/check.ts) compare the two sides: every "not", numbers, money, dates, times, names, politeness, nothing left out, the right language, changed words, and two readings that agree.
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

## How it differs from what you already use

There are good translators already, and for most messages they are enough. The difference is what happens when one gets it wrong. They show you the result and leave it to you to notice, in a language you cannot read. Dūta reads its own work back, compares it with what you said, and does not deliver it if they disagree.

| | Made for | If the translation is wrong | What it does better than Dūta |
|---|---|---|---|
| **[WhatsApp's own translation](https://faq.whatsapp.com/2338676069842964/)** | Reading messages you sent or received, in one chat or a group | The page does not say. You read what it gives you | Inside the chat you already use, with languages downloaded to the phone. Nothing to join |
| **[Apple Live Translation](https://support.apple.com/en-us/123720)** | Texts and calls from an iPhone with Apple Intelligence | It is sent. Apple's page says to check important information for accuracy | Live calls, and it runs on the device |
| **[Google Translate](https://blog.google/products-and-platforms/products/translate/live-translate-with-headphones/)** | Listening to people around you, through headphones | You hear it as it comes | 70+ languages, in real time |
| **[DeepL Voice](https://support.deepl.com/hc/en-us/articles/26941890203292-Translate-group-conversations)** | Live conversations at work. Guests join by QR code, with no app | Each person reads and hears it on their own device | Whole groups talking live, and a company's own word list |
| **[HeyGen](https://help.heygen.com/en/articles/10029081-how-to-get-started-with-video-translation)** | Translating finished videos for an audience | You can proofread the script before the video is made | Keeps your own voice, in 180+ languages, and moves the lips to match |
| **[Echo Trans](https://www.producthunt.com/posts/echo-trans)** | Checking one text by translating it back. The closest in idea | You compare the two texts and decide | Simple, and needs no second person |
| **Dūta** | Messages between people who share no language, one to one or in a group | **It is not delivered, and you see which fact changed** | |

What we have not found together anywhere else:

- **A stop, not a warning.** [Eleven rules in plain code](convex/meaning/check.ts) decide, not a model and not you.
- **Each language on its own.** In a group of six languages, a mistake in one holds only that one.
- **A group that does not give you away.** You join with a nickname, never a number or an account, and the others see that, your language and your role in the group. For each message you choose who may hear it. Nobody else can open it, not even the owner, and the owner decides who may write, invite and see who is there.
- **It stays out of the way.** The checked words go into the chat you two already have. You do not move anyone to a new app.
- **The answer is checked too.** What comes back to you passed the same rules.
- **The same check everywhere:** text, voice, a photo that speaks, groups, WhatsApp and iMessage.

When not to use it: for a live call, a language outside the eleven, or anything that must stay end-to-end encrypted, one of the others is the better choice. Dūta takes a few seconds more, and it can still be wrong: [here is how often](#how-well-it-works).

<sub>From each product's own pages, read on 25 December 2026. "If the translation is wrong" is what those pages describe. None of them mentions a check that stops a message. They may have changed since. Echo Trans is described from its Product Hunt listing.</sub>

## What is kept

- Messages are encrypted on the way. **It is not end-to-end encrypted:** Dūta has to read a message to translate and check it.
- Recordings, voices, photos and videos are deleted after a day, and group messages after seven. The words of a two-person demo stay on the server for now.
- In a chat app, send STOP and your number is deleted. A quiet week does the same.
- A photo is made to speak only when you tick that it is yours to use.

## How it is built

![One Convex workflow per message. The browser and the phone are live. A checked message can go into the chat two people already have, and Photon brings in those who text Dūta itself. AssemblyAI hears, Hedra translates and speaks, plain code checks, and Sentry times it](docs/images/architecture.svg)

The steps, the tables, the limits and what happens when a service fails are in [docs/architecture.md](docs/architecture.md).

| Folder | What is in it |
|---|---|
| [`convex/`](convex) | The server. Every file here is a live function. Start at `pipeline.ts` |
| [`convex/meaning/`](convex/meaning) | The check: plain code, no network, no database |
| [`convex/lib/`](convex/lib) | Helpers: group rules, nicknames, the words Dūta says in a chat |
| [`src/landing/`](src/landing), [`src/app/`](src/app), [`src/phone/`](src/phone), [`src/group/`](src/group) | The site, the app, the other person's phone, and groups |
| [`tests/`](tests) | The rules in `meaning/`, the server in `server/`, the link to the film in `site/`. The site's other tests sit beside its code |
| [`scripts/`](scripts), [`testdata/`](testdata) | The measurements and what they returned |
| [`docs/`](docs) | [Architecture](docs/architecture.md), [accuracy](docs/accuracy.md), and [the fixed chat lines translated back](docs/whatsapp-messages.md) |
| [`hackathon.md`](hackathon.md) | The build log, with a job id for each partner |

## What it can't do yet

- **A wrong translation can still pass.** Words lost inside a sentence, or one word with two meanings: "indoor painting" once reached Chinese as art.
- **Who is meant can slip.** "Llego el lunes" (I arrive on Monday) was delivered as "He arrives on Monday", because Spanish often leaves out the "I".
- **A time can shift a little.** From Korean, Chinese and Japanese, "on Friday before 6 pm" reached German as "before Friday 6 pm".
- **A right one can be held.** "I'm proud of you" still is.
- **No native speaker has checked** the translations or the app's own words.
- **Sending on hands over words and a link,** not the voice or the video: those play when the link is opened. Dūta cannot read or translate the messages already in your chats.
- **Texting Dūta itself has not been tried between two real phones.** WhatsApp has been tested with one phone, iMessage only in tests.
- **The headings, the menu and the tour of tools are in English.** The writing screen, the other person's phone, groups and chats speak all eleven.
- **The demo has a daily budget** that everyone shares. When it is used up, it says so and offers a saved run.
- **Changing language by voice has limits.** It listens for three languages, not eleven: for any other, change "I speak" first. Tagalog speakers are heard in Tagalog only. A very short message in another language is read as the one you chose.

## Status

Built for week 2 of [Build Break](https://buildbreak.sh). [`hackathon.md`](hackathon.md) is the build log, with a job id for each partner.

As of 27 December 2026: the three scenes, messages, voices, videos, groups, private messages, typing and speaking in another language, and WhatsApp with one phone have all run on the live site ([times and job ids](hackathon.md#live-runs)). The ready sentences of the landlord and the grandmother were sent in all ten languages each. "Use your own video" was tried with a short video of the AI sample face, not yet with a real person. **Send in WhatsApp** and **iMessage** are new. In a browser on the live site the address held the checked words and the link, the link opened the conversation, and an answer in German came back checked. **The recorder** has run once on the live site, with a typed message and the sample face: nothing was on the other phone before the yes, then the text, the voice and the video arrived, and the copy followed when the video was played and paused in a second window. Nobody has yet recorded themselves in it with a real camera. Nothing has been sent from a real phone yet, and Messages has not been opened on a real Apple device. Still to try: texting Dūta between two real phones, iMessage on a real iPhone, and a native speaker of each language reading what arrives.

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
| `GROQ_API_KEY`, `GEMINI_API_KEY` | Optional. They read the original again when a check fails, and stand in when a model on Hedra does not answer |
| `SENTRY_DSN`, and `VITE_SENTRY_DSN` in `.env.local` | Optional. Error reports |
| `PHOTON_API_KEY`, `PHOTON_PROJECT_ID`, `PHOTON_WEBHOOK_SECRET` | Optional. WhatsApp and iMessage. Point the webhook at `https://<your deployment>.convex.site/api/photon/webhook` |

AssemblyAI and Hedra call back to your deployment, so those two need one on the internet. Sign in when `npx convex dev` asks, and it makes one for you.

Without an account it runs a backend on your machine only. That is enough to open every page, but not to send. Two systems need one thing more for it:

- **Linux:** if it stops at "cross-device link", keep its temporary files beside the project: `mkdir -p .convex/tmp && TMPDIR=$PWD/.convex/tmp npx convex dev`
- **Windows:** turn on Developer Mode in Settings, because it makes symbolic links.

## Checks

```
npm test              # 585 tests: the rules, the languages, groups and permissions, chats, limits, deletion
npm run typecheck
npm run replay        # runs the check again over saved model replies. No key, no cost
npm run smoke         # sends real messages through your backend and prints every rule
npm run false-alarms  # measures wrong holds and missed mistakes, live
```

The tests use saved replies from real runs as well as invented ones, so a change to a rule that starts holding good messages fails at once.

## Credits

The code is under the [Apache License 2.0](LICENSE). The sample faces are made by AI and are nobody. The demo film uses paintings in the public domain by Brown, Bruegel, Friedrich, Hokusai, Michelangelo, Renoir, Van Gogh and Vermeer, and instrument sounds from FluidR3 GM ([CC BY 3.0](https://creativecommons.org/licenses/by/3.0/us/)).
