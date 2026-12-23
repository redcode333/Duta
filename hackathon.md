# Hackathon log
- **Project:** Dūta
- **Event:** Build Break
- **What it does:** A voice messenger for any two people who don't share a
  language; nothing arrives until code proves the meaning survived.
- **Live app:** TBD
- **Repo:** https://github.com/redcode333/Duta
- **Frontend:** Convex static hosting (Vite + React)
- **Convex deployment:** TBD (local development backend only so far)
- **Components:** workflow, rate-limiter, action-retrier, static-hosting
- **Partner stack:** convex, hedra, assemblyai, photon, sentry
- **Convex features:** schema, indexes, queries, mutations, actions, HTTP
  actions, scheduled functions, workflow, file storage, crons, realtime queries
- **Auth:** none (browser key for the demo)
- **AI models:** `deepseek-v4.1-flash-1017` translates, `glm-5.3-flash` back-translates
  (both on Hedra); `gemini-helium` fallback (no key set yet)
- **Started:** 2026-12-23T17:40:15+05:30
- **Last updated:** 2026-12-23T17:42:48+05:30

## Partner evidence
- **convex:** `convex/convex.config.ts`, `convex/schema.ts`
- **hedra:** `convex/llm.ts`, `convex/hedra.ts`
- **assemblyai:** `convex/assemblyai.ts`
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
