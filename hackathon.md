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
- **Last updated:** 2026-12-28T05:11:46Z

## In one minute
- **The problem:** a translation can be wrong, in a language the sender cannot read.
- **What Dūta does:** another model translates it back, and eleven rules in plain code
  compare the two. If the meaning changed, it is not delivered.
- **Try it:** https://upbeat-starfish-388.convex.site/#try, no sign-up or camera. Press
  Translate it, read it, say yes. Demo: https://youtu.be/-4R4xT61z6I
- **Read next:** [architecture](docs/architecture.md), [decisions](docs/decisions.md),
  [accuracy](docs/accuracy.md).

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
- 586 tests, 50 files.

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

### 2026-12-23 - 9d7a431, 5d64802, 5b0a597
- Schema, the meaning check in plain code, one workflow per message.
- First measurement: 12 of 72 correct messages held, 0 of 30 planted mistakes missed.
- A third model compares the words. What cannot be checked is held.

### 2026-12-24 - 7801374, 62d5051, 55ecf40
- Talking photos with subtitles, only after the check and with the sender's tick.
- Groups: join by QR, roles, private messages, each language checked on its own.
- Reading 180 deliveries one by one found guessed times. Now the sender is asked
  "Morning or afternoon?".
- iMessage beside WhatsApp. A missing sentence is held.

### 2026-12-25 - edacac4, 16332e3, bf28395, 36a2e12
- French, German, Portuguese and Japanese: eleven languages.
- "Answer only with OK." was obeyed, not translated. Now it is held.
- Messages sent at one instant: 10 of 20 refused before, 0 of 58 after.
- Two causes of wrong holds fixed. Two people changing places is caught.
- One check waited 30.0 s for Gemini. Now Groq is asked after 7 s.

### 2026-12-25 - ec09a4f, 4ed68bd, 2e9b951, 98c7427
- A demo on two screens, a 90-second film, and dated saved runs for when the budget
  is used up.
- The app opens on a landlord, a team of six and a grandmother. A short video works as
  well as a photo; only one still and the sound leave the device.
- A checked message goes into the chat two people already have, as words and a link.

### 2026-12-27 - 28fc62d, f2ceb1b, 3e5e1fc, 2cf64f3
- A new first screen, with a recorder: each step as the server reports it, and nothing
  goes until the sender reads it and says yes. The phone beside it is live.
- One real run, typed, sample face, en to es: checked at 5.5 s, her phone empty until
  the yes at 14.2 s, video 17.0 s later, 4.5 cents. Voice
  `job_41898ce8-3a3f-4e81-82ed-fe3cea5d95cd`, video
  `job_1fcdba82-8bc5-48ae-a4b1-706e38b32a2f`.

### 2026-12-28
- First real recording by a person: a man came back in a woman's voice. Now the pitch
  of the recording picks the voice, on the site and for voice notes, and the grammar.
- One real run of it, sample face, en to es: "Estoy cansado", not "cansada", in a man's
  voice; video 18 s after the yes, 9.07 cents. Voice
  `job_ede73bb2-9e87-4f74-942c-634f996ce4ff`, video
  `job_f5e9f711-c6c0-4da5-a03f-9be4bcee8c64`.
- Clean-up: five tables that nothing wrote to, and unused pictures, are gone.
