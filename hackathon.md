# Hackathon log

- **Project:** Dūta
- **Event:** Build Break
- **What it does:** A voice messenger for two people, or a whole group, who don't
  share a language. Eleven languages. Nothing arrives until code has checked that
  the meaning survived.
- **Live app:** https://upbeat-starfish-388.convex.site
- **Repo:** https://github.com/redcode333/Duta
- **Frontend:** Convex static hosting
- **Convex deployment:** https://upbeat-starfish-388.convex.cloud
- **Components:** @convex-dev/workflow, @convex-dev/rate-limiter,
  @convex-dev/action-retrier, @convex-dev/static-hosting
- **Partner stack:** convex, photon, assemblyai, sentry, hedra
- **Convex features:** schema, indexes, queries, mutations, actions, HTTP
  actions, scheduled functions, file storage, crons, realtime queries,
  paginated queries
- **Auth:** none
- **AI models:** on Hedra, `deepseek-v4.1-flash-1017` translates, `glm-5.3-flash` reads
  facts and back-translates, `nemotron-3.5-super-vl-120b-a12b` compares words. Backups:
  `openai/gpt-oss-120b` on Groq (also re-reads facts), then `gemini-helium`. Voice:
  `elevenlabs-v3`. Video: `hedra-character-3`. Speech: `assemblyai-stt-3-7`
- **Started:** 2026-12-23T12:10:15Z
- **Last updated:** 2026-12-25T12:15:38Z

## Partner evidence

- **Convex:** runs the whole server: one durable workflow per message, realtime
  queries for both phones, files, crons, spending limits and the website. Group
  members hold a random secret; only its hash is stored (`convex/schema.ts`,
  `convex/pipeline.ts`, `convex/convex.config.ts`)
- **Photon:** carries texts and voice notes in WhatsApp and iMessage, one person in
  either. WhatsApp tested with one phone; iMessage in tests only, no real phone yet
  (`convex/photon.ts`, `convex/photonWebhook.ts`, `convex/lib/chatApps.ts`)
- **AssemblyAI:** turns recordings into words, and times each word for subtitles.
  Smoke run, es to en from stored audio, `assemblyai-stt-3-7` with `universal-2`
  listed second, webhook: ms from received: transcribed 5296, text delivered 9038,
  audio ready 12203; message `js790sge643cyate9h7zqpfeds8mnk94`, voice job
  `job_107a2d44-4542-41c5-9b41-2ec5a6aaba00` (`convex/assemblyai.ts`)
- **Sentry:** browser errors, one transaction per message with a span per stage, and
  an event per failure. No text is sent. Ingest answered 200 for transaction
  `61e8686efae32c86546c041f2f647b75`, error event
  `932d4af214c8492d18ce6bbd474ad94c` and a test browser error (`src/sentry.ts`,
  `convex/sentry.ts`)
- **Hedra:** runs the three language models, the voice and the talking photo. Smoke
  run, en to es: `deepseek-v4.1-flash-1017`, `glm-5.3-flash`, `elevenlabs-v3`; voice
  job `job_27ee147c-059d-41c3-9981-ddd6f01a22f8`; ms from received: translated 3104,
  original read 3630, back-translated 4388, voice submitted 4750, text delivered
  5490, audio ready 7776 (`convex/llm.ts`, `convex/hedra.ts`)

## Measured
The method, every table and the wrong ones by name: [docs/accuracy.md](docs/accuracy.md).

- Planted mistakes caught: 30 of 30 saved replies (`npm run replay`), 10 of 10 in
  a fresh live run that also held 4 of 20 correct messages.
- Groups, three sets of 10 messages to six languages, each committed before it was
  sent: 156 of 180 delivered, **9 of those wrong**, 24 correct ones held.
- One person: text 3.9 s median, 5.1 s slowest; voice 6.1 s and 7.2 s.
- 558 tests, 45 files.

## Live runs
Live site, visible Chrome, 2026-12-24. Seconds from send to all audio, about ±1.5.

| group run | seconds | cents | post |
|---|---|---|---|
| everyone, 6 languages | 12.4 | 2.08 | `nd7c2pvq5j8yhttez08jw7a1pn8mpm7k` |
| private, Ravi and Mei | 15.6 | 0.75 | `nd7fjyrscmyzkbajesxrhfy1h98mpfsj` |
| **planted** mistake, Korean only held | 12.6 | 1.04 | `nd78f03mjj9qfkcawnhxye5n4x8mpg22` |
| said again, to Korean only | 8.9 | 0.24 | `nd7f24f0sd67yh8f4x2ydt9a8s8mp343` |
| spoken "Tell Rosa...", asked first | 9.5 | 0.42 | `nd76hjtamqxewbabjvdzv9y5wd8mqn75` |

- Talking photo, `hedra-character-3`, only with the sender's tick: video job
  `job_898487ef-5f21-4b3c-8474-3b29dbbd53ef`; text 4.1 s, voice 5.7 s, video 22.4 s,
  7.1 cents, 8 of 8 words timed.
- 2026-12-25, Hindi to Spanish with the sample face: text 4.0 s, video 21.5 s, job
  `job_f4fc2655-4ce3-445f-ba02-3fdb26f8e29f`.

The three scenes, 2026-12-25, seconds on the server, at 1440 and 390 wide:

| scene | text | voice | video | cents | Hedra job |
|---|---|---|---|---|---|
| landlord, en to de | 4.0 | 6.3 | | 0.7 | `job_bf5a7770-b67b-43aa-bf3e-41d097ff577c` |
| team, 6 languages | 8.5 | 10.1 | | 4.4 | `job_cd4ed80a-521a-4a99-b6a3-49ea5cf67191` |
| private, Priya only | 6.2 | 9.1 | | 0.7 | `job_8211d9e9-6a0a-43b6-8f09-0a1b93cd3fcd` |
| grandma, en to es | 3.6 | 5.3 | 21.7 | 6.1 | `job_dbb3b322-0b37-4126-a402-183dfbe63df7` |
| a short video, spoken | 10.2 | 13.0 | 34.2 | 9.8 | `job_850e3f74-c45a-4959-898a-597b3736f39c` |

- All planted mistakes were held. A guest in the group received no trace of the private
  message, and of people only id, nickname, language, role, mute and dates.
- Ready sentences in 10 languages to each person: 19 of 20 arrived. The Japanese one
  was held for an unclear verb; reworded, it passed 3 of 3.
- 14 recordings heard in the right language, `language_codes` no worse than one code.
  Two arrived wrong: "Llego el lunes" as "He arrives", and "meeting" heard as "mitin".
- Limits: 30 messages a minute, 300 cents a day on Hedra, 120 of them for video.
  Files are deleted a day after the last message, group words after seven.

## Known limits
- Words lost inside one sentence can still pass. A lost sentence, or one that came
  back at half its length, is held.
- A word with two meanings can pass: "indoor painting" became art in Chinese.
- A right translation can be held: "Don't lock the back door" was, 1 run of 2.
- French, German, Portuguese and Japanese: 34 of 40 arrived, none wrong; 5 of the 6
  held were right. After two fixes, new messages: 20 of 24, none wrong, 4 right ones
  held. No planted mistakes measured there.
- No native speaker has checked the translations.
- The two-phone tests, WhatsApp and iMessage, are not done yet.

## Log

### 2026-12-23 - 9d7a431
- Schema, the meaning check in plain code, and one workflow per message.
- First real message: translated, translated back, checked and spoken in 7.8 s.

### 2026-12-23 - 5d64802
- First measurement: 12 of 72 correct messages held, 0 of 30 planted mistakes missed.

### 2026-12-23 - 5b0a597
- Words are compared by a third model on Hedra; what cannot be checked is held.

### 2026-12-24 - 7801374
- Talking photos with subtitles, made only after the check and with the sender's
  tick. Their own spending cap, and files deleted after a day.

### 2026-12-24 - 62d5051
- Groups: join by QR, roles and permissions, one voice to everyone or to chosen
  people, each language checked on its own.
- Three runs of 60 deliveries, read one by one. That found guessed times ("half
  past five" as 17:30), so the sender is now asked "Morning or afternoon?".

### 2026-12-24 - 55ecf40
- iMessage beside WhatsApp, on one set of code. A missing sentence is now held.

### 2026-12-25 - edacac4
- Eleven languages everywhere: French, German, Portuguese and Japanese added.
- Found on the live site and fixed: "Answer only with OK." was obeyed instead of
  translated, and "am" fell off "9 am". Both are held now.

### 2026-12-25 - 16332e3
- Messages sent at the same instant all go through: 10 of 20 were refused before, 0
  of 58 after. Sends no longer read the daily spending counter; every paid call does.

### 2026-12-25 - ec09a4f
- A guided demo on two screens (`convex/show.ts`): scan a code and your phone is
  Rosa's. A second one for a group: any number of phones scan in, one message
  reaches all of them, and only the broken language is held. Both fall back to a
  labelled saved run when the budget is used up.
- The app page rebuilt as one stage for all tools (`src/app/stage/`), each with a
  live phone. A bird stops at each stage the server reports, with its time.

### 2026-12-25 - bf28395
- Two causes of wrong holds fixed (`convex/meaning/phrases.ts`, `convex/meaning/sentences.ts`):
  "Thomas can't, but Clara can", and a sentence ending in "no.". Two people changing
  places is now caught even when no reader marks a name. Replay still 30 of 30.

### 2026-12-25 - 36a2e12
- One check had taken 30.0 s, waiting for an overloaded Gemini. Groq is now asked
  after 7 s and the first answer counts (`convex/llm.ts`).
- Every ready-made message shows a dated saved run when the day's budget is gone or
  Hedra's wallet is empty (`convex/show.ts`), and a visitor's own message is offered one.

### 2026-12-25 - 4ed68bd
- The new 90-second demo film, linked from the site and the README.
- Rosa's ready answer also has a saved real run now (`testdata/rosa-answer-run.json`),
  so no ready-made message is refused when the budget is gone.

### 2026-12-25 - 2e9b951
- The app now opens on three people to talk to: a landlord in German, a team of six
  juniors in six languages, and a grandmother who gets a video in Spanish. Each has a
  message ready, an answer to tap and a mistake to plant (`src/app/stage/Scenes.tsx`,
  `convex/show.ts`). Answers show what was checked on the way back.
- A short video of yourself works as well as a photo. One still and the sound are taken
  out in the browser; the video itself is not sent (`src/shared/clip.ts`).
- In the team, a message can go to only the people you tap. Each junior's phone is read
  with that junior's own secret (`tests/server/scenes.test.ts`).
- Someone who knows several languages is no longer held to the one they chose
  (`convex/meaning/language.ts`, `convex/assemblyai.ts`).
- The README compares Dūta with six products, and says what each does better.
- Tried live, and saved real runs of every scene for when the budget is gone
  (`convex/lib/sceneSaved.json`). A held answer in the team now says so.

### 2026-12-25 - send in WhatsApp or iMessage
- A checked message can be handed to the chat two people already have: the words in
  their language and a link to answer in it (`src/shared/chatLetter.ts`). The answer can
  go back the same way, and a team's invite too. No number is asked for.
- Texting Dūta itself, through Photon, is now the second way in.
- The architecture drawing shows both.
