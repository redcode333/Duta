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
- **AI models:** `deepseek-v4.1-flash-1017` translates only; `glm-5.3-flash` reads facts and back-translates
  (both on Hedra); `gemini-helium` fallback (no key set yet)
- **Started:** 2026-12-23T17:40:15+05:30
- **Last updated:** 2026-12-23T18:46:31+05:30

## Partner evidence
- **convex:** `convex/convex.config.ts`, `convex/schema.ts`
- **hedra:** `convex/llm.ts`, `convex/hedra.ts`. Real run, en to es: models
  `deepseek-v4.1-flash-1017`, `glm-5.3-flash`, `elevenlabs-v3`; voice job
  `job_209e45e5-47c9-4344-8881-70b5729b83b0`; ms from received: translated 5097,
  back-translated 8120, text delivered 9050, voice submitted 13490, audio ready
  16834. en to ar: job `job_fe3b7eac-8cd7-4d02-9b4b-d0d705d950c8`, text 8955,
  audio 16314.
- **assemblyai:** `convex/assemblyai.ts`. Real run, es to en from stored audio,
  `assemblyai-stt-3-7` with `universal-2` listed second, webhook: ms from
  received: transcribed 6186, text delivered 15384, audio ready 23242; message
  `js7em8spbpw8tkgvkzmnb2tvrd8mmmvf`, voice job
  `job_dc646f77-77b5-4cc3-aef9-8286a547fada`.
- **photon:** TBD
- **sentry:** TBD

## Log
### 2026-12-23 - 9afbd19
Set up one Vite, React and TypeScript app with a Convex backend and Vitest. The
backend registers the workflow, rate limiter, action retrier and static hosting
components. Files: `package.json`, `convex/convex.config.ts`, `src/`.
### 2026-12-23 - 7a2d5d8
Started this log with the project facts and a line per partner, so evidence can
be added as each one lands. File: `hackathon.md`.
### 2026-12-23 - fe5df7f
Added the Convex schema as the first file to read: fourteen tables, with an
index for every lookup. It holds spaces, members, messages, checks and the
evaluation tables. File: `convex/schema.ts`.
### 2026-12-23 - 810433f
Added readers for number words in four languages, 12 and 24 hour times and
dates, so the same fact is written one way. A date such as 03/04 is marked
ambiguous instead of guessed. Files: `convex/check.ts`, `convex/check.test.ts`.
### 2026-12-23 - e63abbe
Added the meaning check: eight rules in plain TypeScript that compare the facts
of a message with those of its back-translation. Any failed rule stops the
message. Files: `convex/check.ts`, `convex/check.test.ts`.
### 2026-12-23 - 8283280
Logged the meaning check and pushed the first six commits to GitHub.
### 2026-12-23 - 81028f2
Fixed false alarms in the meaning check: negations are base verbs, politeness is
read from the translation and one joined sentence is allowed. Added paraphrase
tests that must pass. Files: `convex/check.ts`, `convex/check.test.ts`.
### 2026-12-23 - e7ae7db
Added the two model calls on Hedra with strict JSON checking, one retry and a
Gemini fallback through the action retrier. Call B never sees the original.
Files: `convex/llm.ts`, `convex/prompts.ts`, `convex/replies.ts`.
### 2026-12-23 - ad9ed6c
Added speech to text with AssemblyAI. The sender's language is pinned and a
webhook with a one-time secret returns the result, with no polling.
Files: `convex/assemblyai.ts`, `convex/http.ts`.
### 2026-12-23 - b86b5ce
Added spoken audio with Hedra, confirmed by signed webhooks and copied into
Convex storage, with a daily spend cap and a per-session rate limit.
Files: `convex/hedra.ts`, `convex/voice.ts`, `convex/limits.ts`.
### 2026-12-23 - 4fbeab5
Added one workflow per message with a time recorded at each stage. Text is saved
and delivered in the same step as a passing check, before any voice work.
Files: `convex/pipeline.ts`, `convex/glossary.ts`, `convex/seed.ts`.
### 2026-12-23 - 502555d
Added the public demo: send a text into a session, read how it was checked and
see the inbox of delivered text. Files: `convex/demo.ts`, `convex/seed.ts`.
### 2026-12-23 - 67d418f
The first real run blocked two correct messages because the model got dates
wrong. Dates are now reported as said and worked out in code.
Files: `convex/check.ts`, `convex/prompts.ts`, `convex/pipeline.ts`.
### 2026-12-23 - c99c00b
Added a smoke script that sends real messages through the cloud deployment and
prints translations, checks, stage times and job ids. All three cases passed.
File: `scripts/smoke.ts`.
### 2026-12-23 - 9d7a431
Recorded the first real run and pushed Tasks 1 to 7 to GitHub.
### 2026-12-23 - 573a85f
Every date, time, number, amount and name now records whether it is denied, so
"Saturday, not Friday" turned round is stopped. Files: `convex/check.ts`,
`convex/schema.ts`, `convex/prompts.ts`.
### 2026-12-23 - b28d6f0
The back-translation had come back in English because its language was named
only once. It is now named on the field and checked in code, which blocks a
wrong one. Files: `convex/language.ts`, `convex/prompts.ts`.
### 2026-12-23 - 52b1fce
The translator now only translates; a second model reads the facts and
translates back. Voice starts early and stays locked until the check passes.
Files: `convex/llm.ts`, `convex/voice.ts`, `convex/pipeline.ts`.
### 2026-12-23 - 05d0e75
The measurement run showed two messages failing because the facts reader
dropped the outer wrapper in its reply. Both shapes are now read.
File: `convex/replies.ts`.
### 2026-12-23 - 53adfc0
Added a run of 20 correct messages and 10 with a planted mistake that counts
wrong blocks, misses and times. Files: `scripts/falseAlarms.ts`,
`scripts/report.ts`.
