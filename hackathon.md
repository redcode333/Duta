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
- **AI models:** TBD
- **Started:** 2026-12-23T17:40:15+05:30
- **Last updated:** 2026-12-23T17:40:15+05:30

## Partner evidence
- **convex:** `convex/convex.config.ts`
- **hedra:** TBD
- **assemblyai:** TBD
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
