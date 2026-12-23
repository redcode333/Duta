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
- **Last updated:** 2026-12-23T21:10:21+05:30

## Partner evidence
- **convex:** `convex/convex.config.ts`, `convex/schema.ts`
- **hedra:** `convex/llm.ts`, `convex/hedra.ts`. Smoke run, en to es: models
  `deepseek-v4.1-flash-1017`, `glm-5.3-flash`, `elevenlabs-v3`; voice job
  `job_ba349e84-b14e-49c9-99e4-82c3380b285f`; ms from received: translated 1225,
  original read 1903, back-translated 2447, voice submitted 2914, text
  delivered 3485, audio ready 6214.
- **assemblyai:** `convex/assemblyai.ts`. Smoke run, es to en from stored audio,
  `assemblyai-stt-3-7` with `universal-2` listed second, webhook: ms from
  received: transcribed 6821, text delivered 10890, audio ready 13333; message
  `js78gfq7tsgn0jpa0hnta885as8mmnz8`, voice job
  `job_3a8aa4a6-4a15-4d31-9c30-132ce1d5b87e`.
- **photon:** TBD
- **sentry:** TBD

## Measured
`npm run false-alarms` on the cloud deployment: 20 correct messages from English
into es, tl, ar, zh, ko, hi, and 10 with one mistake planted in the
translation. One run of the final code:
- Correct messages blocked: **2 of 20** (Arabic to an elder judged informal;
  "Ana" came back as "Anna"). 1 more passed only after a repair.
- Mistakes missed: **2 of 10** ("lock" became "open", "blue" became "green";
  the check does not extract verbs or colours).
- Text: median 3.7 s, slowest 6.9 s. Voice: median 6.6 s, slowest 10.1 s
  (delivered correct messages, from received).
- Earlier runs blocked 4 of 20 and missed 1 of 10, so results vary.
- Smoke script, same code: 2 of 3 passed. "Wages paid Saturday, not Friday" was
  blocked because the original was read with the days swapped.
- Known hole: a repair added "Moroccan" to "dirhams", which the sender never
  said, to match a currency the facts reader guessed, and it was delivered.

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
