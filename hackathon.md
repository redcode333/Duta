# Hackathon log
- **Project:** Dūta
- **Event:** Build Break
- **What it does:** A voice messenger for any two people who don't share a
  language; nothing arrives until code proves the meaning survived.
- **Live app:** TBD
- **Repo:** https://github.com/redcode333/Duta
- **Frontend:** Convex static hosting (Vite + React)
- **Convex deployment:** upbeat-starfish-388 (cloud development, US)
- **Components:** workflow, rate-limiter, action-retrier, static-hosting
- **Partner stack:** convex, hedra, assemblyai, photon, sentry
- **Convex features:** schema, indexes, queries, mutations, actions, HTTP
  actions, scheduled functions, workflow, file storage, crons, realtime queries
- **Auth:** none (browser key for the demo)
- **AI models:** `deepseek-v4.1-flash-1017` translates; `glm-5.3-flash` reads facts and
  back-translates (both on Hedra); `openai/gpt-oss-120b` on Groq compares words and
  re-reads facts, with two other Groq models as overflow; `gemini-helium` breaks ties
  and is the fallback
- **Started:** 2026-12-23T17:40:15+05:30
- **Last updated:** 2026-12-23T21:49:17+05:30

## Partner evidence
- **convex:** `convex/convex.config.ts`, `convex/schema.ts`
- **hedra:** `convex/llm.ts`, `convex/hedra.ts`. Smoke run, en to es: models
  `deepseek-v4.1-flash-1017`, `glm-5.3-flash`, `elevenlabs-v3`; voice job
  `job_27ee147c-059d-41c3-9981-ddd6f01a22f8`; ms from received: translated 3104,
  original read 3630, back-translated 4388, voice submitted 4750, text
  delivered 5490, audio ready 7776.
- **assemblyai:** `convex/assemblyai.ts`. Smoke run, es to en from stored audio,
  `assemblyai-stt-3-7` with `universal-2` listed second, webhook: ms from
  received: transcribed 5296, text delivered 9038, audio ready 12203; message
  `js790sge643cyate9h7zqpfeds8mnk94`, voice job
  `job_107a2d44-4542-41c5-9b41-2ec5a6aaba00`.
- **photon:** TBD
- **sentry:** TBD

## Measured
`npm run false-alarms` on the cloud: en into es, tl, ar, zh, ko, hi. Old set
(20 correct, 10 planted mistakes) was used while building; the new set of the
same size was not tuned against. Both were written by the author. The planned
3 runs of each did not finish: Groq's free tier ran out.

| Groq checking | correct blocked | mistakes missed | text median / slowest |
|---|---|---|---|
| run 1, old | 3 of 20 | 0 of 10 | |
| run 1, new | 4 of 20 | 0 of 10 | |
| run 1, both | 7 of 40 | 0 of 20 | 3.5 s / 8.8 s |
| run 2, old | 1 of 20 | 0 of 10 | 3.7 s / 11.4 s |
| run 2, new (cut off) | 4 of 12 | none reached | 3.5 s / 7.6 s |

- **False alarms are the weak point: 12 of 72 correct messages blocked.** The
  wording rule rejects near-synonyms (boots / shoes, visit / come to meet, by /
  before); phrases such as "this weekend" or "next one" read as an unclear date.
- Planted mistakes: 0 of 30 missed while Groq was checking.
- Voice, all checked runs: median 6.2 s, slowest 11.8 s. Slowest texts are
  messages whose original had to be read again.
- **Without Groq it misses:** in a later round with 14 of 29 messages unchecked,
  1 of 9 planted mistakes got through ("lock" became "open").
- Free tier: 100 requests a day per Groq model, three models.
- The Gemini fallback worked for real: three 503s, then an answer, 24 s in all.
- Smoke script: 3 of 3 passed. One original was first read with the days
  swapped; the second and third readings fixed it (text 10.2 s).

### After the false-alarm fixes (saved replies, no new run)
`npm run replay` checks run 1 and 2's saved replies again, calling no model.
The table above is still the last live measurement.

- Wrongly blocked then, passing now: **6 of 12**. The other 6 are word pairs
  (boots / shoes, visit / come to meet, 8pm / 8, adding "will", "proud of you" /
  "proud"). Their saved answers predate the three wording labels, and Groq and
  Gemini both refused (quota) after labelling 1 of 41 texts.
- Planted mistakes: 30 of 30 caught, but with the old wording answers. 21 are
  caught by code alone; 9 rest on the new wording prompt, not yet tried on them.
- Passed at once then: 56 of 56 still pass.
- A fresh set (20 correct, 10 planted) is written and has not been sent.
- If neither Groq nor Gemini answers, wording is recorded as not checked and the
  other rules decide.

## Log
### 2026-12-23 - 9afbd19
Set up one Vite, React and TypeScript app with a Convex backend, Vitest and four components. Files: `package.json`, `convex/convex.config.ts`.
### 2026-12-23 - 7a2d5d8
Started this log with the project facts and a line per partner.
### 2026-12-23 - fe5df7f
Added the Convex schema, with an index for every lookup. File: `convex/schema.ts`.
### 2026-12-23 - 810433f
Added readers for number words, clock times and dates; an unclear date is marked, not guessed. File: `convex/check.ts`.
### 2026-12-23 - e63abbe
Added the meaning check: plain rules that compare a message's facts with its back-translation's. File: `convex/check.ts`.
### 2026-12-23 - 8283280
Logged the meaning check and pushed the first commits.
### 2026-12-23 - 81028f2
Fixed false alarms from negation wording, politeness and joined sentences. File: `convex/check.ts`.
### 2026-12-23 - e7ae7db
Added the model calls on Hedra with strict JSON checking, one retry and a Gemini fallback. File: `convex/llm.ts`.
### 2026-12-23 - ad9ed6c
Added speech to text with AssemblyAI and a secret-checked webhook. File: `convex/assemblyai.ts`.
### 2026-12-23 - b86b5ce
Added spoken audio with signed Hedra webhooks, a daily cap and a rate limit. Files: `convex/hedra.ts`, `convex/limits.ts`.
### 2026-12-23 - 4fbeab5
Added one workflow per message with a time at each stage. File: `convex/pipeline.ts`.
### 2026-12-23 - 502555d
Added the public demo: send a text and see how it was checked. File: `convex/demo.ts`.
### 2026-12-23 - 67d418f
The first real run got dates wrong, so code now works them out. File: `convex/check.ts`.
### 2026-12-23 - c99c00b
Added a smoke script that sends real messages through the cloud. File: `scripts/smoke.ts`.
### 2026-12-23 - 9d7a431
Recorded the first real run and pushed.
### 2026-12-23 - 573a85f
Every fact now records whether it is denied, so "Saturday, not Friday" turned round is stopped. File: `convex/check.ts`.
### 2026-12-23 - b28d6f0
A back-translation in the wrong language is now named in the prompt and blocked in code. File: `convex/language.ts`.
### 2026-12-23 - 52b1fce
The translator only translates; voice starts early and stays locked until the check passes. Files: `convex/llm.ts`, `convex/voice.ts`.
### 2026-12-23 - 05d0e75
Facts replies without their outer wrapper are now read. File: `convex/replies.ts`.
### 2026-12-23 - 53adfc0
Added a run of correct and planted-mistake messages that counts blocks, misses and times. File: `scripts/falseAlarms.ts`.
### 2026-12-23 - 07d8c19
The model reports which "you" it sees and code decides politeness. File: `convex/replies.ts`.
### 2026-12-23 - 96feba9
Recorded the measured false alarms, misses and timings. File: `hackathon.md`.
### 2026-12-23 - 8eeb06c
Groq now lists changed words and re-reads the original before a repair; currencies, names and Arabic politeness no longer raise false alarms. Files: `convex/check.ts`, `convex/llm.ts`, `convex/readings.ts`.
### 2026-12-23 - 8a5cf1c
Added 20 new correct messages and 10 new mistakes that nothing was tuned against. Files: `scripts/cases.ts`, `scripts/falseAlarms.ts`.
### 2026-12-23 - 50358c3
The daily cap now gets back what a call did not spend, within the same day. A call that may have been charged keeps its hold. Files: `convex/limits.ts`, `convex/budget.test.ts`.
### 2026-12-23 - e8ef143
Brought the log up to date and shortened older entries. File: `hackathon.md`.
### 2026-12-23 - 3f5c29a
Refused Groq attempts were counted against the app's daily limit, so it stopped
asking early. A question now counts once. File: `convex/llm.ts`.
### 2026-12-23 - 767de76
The measurement can run one set at a time and survives a dropped connection.
File: `scripts/falseAlarms.ts`.
### 2026-12-23 - 5d64802
Recorded the measured blocks, misses and times for the checker. File: `hackathon.md`.
### 2026-12-23 - 3f77d5c
Added the pictures from the version 8 design. Files: `public/art/`.
### 2026-12-23 - 9161e49
Both screens say plainly that nothing is connected yet and show no made-up results. Files: `try.html`, `phone.html`, `src/send/`.
### 2026-12-23 - 3e67db4
Built the landing page from the design, with soft scrolling on desktop only. Lighthouse on a local build: performance 81 on phone and 98 on desktop. Files: `index.html`, `src/landing/`.
### 2026-12-23 - b700adb
Wording is blocked only for an opposite or a different thing, Gemini checks it when Groq cannot, and unclear dates and "not Sam" are read in code. Files: `convex/check.ts`, `convex/phrases.ts`, `convex/llm.ts`.
### 2026-12-23 - bacaf9b
20 correct messages and 10 planted mistakes, sent only when asked for by name. File: `scripts/cases.ts`.
### 2026-12-23 - 932d076
Saved replies from 240 messages; 6 of the 12 wrongly blocked now pass and all 30 planted mistakes are caught. Files: `testdata/`, `scripts/replay.ts`.
- 3b8e2b3: Words are compared on Hedra first; unchecked messages are held.
- c5ae140: Replay on Hedra: 11 of 12 pass, 30 of 30 caught.
- c5ae140: Fresh set: 4 of 20 blocked, 0 of 10 missed.
