# Hackathon log
- **Project:** Dūta
- **Event:** Build Break
- **What it does:** A voice messenger for any two people who don't share a
  language; nothing arrives until code proves the meaning survived.
- **Live app:** https://upbeat-starfish-388.convex.site
- **Repo:** https://github.com/redcode333/Duta
- **Frontend:** Convex static hosting (Vite + React)
- **Convex deployment:** upbeat-starfish-388 (cloud development, US)
- **Components:** workflow, rate-limiter, action-retrier, static-hosting
- **Partner stack:** convex, hedra, assemblyai, photon, sentry
- **Convex features:** schema, indexes, queries, mutations, actions, HTTP
  actions, scheduled functions, workflow, file storage, crons, realtime queries
- **Auth:** none (browser key for the demo)
- **AI models:** on Hedra, `deepseek-v4.1-flash-1017` translates, `glm-5.3-flash` reads
  facts and back-translates, `nemotron-3.5-super-vl-120b-a12b` compares words. Backups:
  `openai/gpt-oss-120b` on Groq (also re-reads facts), then `gemini-helium`
- **Started:** 2026-12-23T17:40:15+05:30
- **Last updated:** 2026-12-24T13:22:00+05:30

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
- **hedra video:** `hedra-character-3`, see Talking photos below.
- **photon:** TBD
- **sentry:** `src/sentry.ts` (browser errors), `convex/sentry.ts` (one transaction
  per message with a span for each stage, and an event for each failure). Ingest
  answered 200: transaction `61e8686efae32c86546c041f2f647b75`, and for a silent
  recording transaction `8b38f818b72752235fb4c7a3a69fc695` with error event
  `932d4af214c8492d18ce6bbd474ad94c`. A test browser error was also accepted.
  No message text is sent.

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

### After the false-alarm fixes, word check on Hedra
Saved replies from runs 1 and 2, checked again (`npm run replay`; the word
checker was asked about all 102 saved messages):

- Wrongly blocked then, passing now: **11 of 12**. Still blocked: "proud of you"
  against "proud". With only the old Groq answers it is 5 of 12.
- Planted mistakes: **30 of 30** caught: 21 by code alone, and all **9 of 9** that
  only the word check can catch.
- Passed at once then: 56 of 56 still pass. Needed a repair then: 4 of 4.

One live run of a fresh set nothing was tuned against, Hedra only, Groq and
Gemini switched off (`testdata/fresh-run.txt`):

| fresh set | correct blocked | mistakes missed | text median / slowest | voice median / slowest |
|---|---|---|---|---|
| 1 run | **4 of 20** | 0 of 10 | 3.9 s / 5.1 s | 6.1 s / 7.2 s |

- The 4 wrong blocks: "don't leave" read with another verb; "don't feed" came
  back as "don't give food"; Yusuf came back as Youssef; "in March" read as 1
  March on one side only.
- Times are for delivered correct messages. Planted mistakes that were repaired
  took 7.1 to 8.5 s. With Groq off, no original was read a second time.
- Run cost: 17 cents of Hedra.
- If no model can compare the words, the message is now held, not delivered.

### The live site, two browser windows (final build)
Laptop `try.html` to a phone-sized window on `phone.html` and back, Spanish.
Voice is real speech files played through Chrome's fake microphone. One run each.
Seconds from pressing send, or letting go.

| | checked | audio playable |
|---|---|---|
| text there / back | 4.4 / 5.4 | 6.3 / 7.2 |
| voice there / back | 12.0 / 12.0 | 13.9 / 13.8 |

- Phone ready 2.1 s after opening the link. AssemblyAI took 6.0 s of the voice time.
- Held on the live site: "We land at 6pm next Saturday, so don't leave early"
  (into Arabic, it came back as "I land... don't go out").
- Found and fixed: the nanny letter was held because Tagalog gave "him" back as
  "him/her".
- Demo limits: 200 new sessions an hour, 30 messages a minute, Hedra 300 cents a
  day; a recording holds 3 cents of that for AssemblyAI.

## Talking photos (live since 2026-12-24)
With the sender's tick, a video is made after the check passes; text and voice
never wait. 3 per session, under the daily cap. If AssemblyAI's words don't match
the translation, the subtitle is shown whole.

One message through both screens in Chrome, en to es, 540p: message
`js72x98c32ywsyq2w271c9s61h8mqead`, voice job
`job_258965b2-866c-4c48-af5c-bcae43b71daf`, video job
`job_898487ef-5f21-4b3c-8474-3b29dbbd53ef`. Text 4.1 s, voice 5.7 s, video 22.4 s
after sending (16.5 s to make), 480x832, 7.1 cents. 8 of 8 words timed and lit.
Also run once each: Tagalog (10.7 cents, 20.9 s) and Arabic (8.6 cents, 18.1 s),
both with word timings.

On the live site, same message once: video job `job_3032b118-4ab1-472a-bc35-eba144b2e6fe`,
voice 10.4 s and video 33.7 s after sending (23.4 s to make), 7.1 cents.

Website clip `public/media/photo.mp4` (CC0 AI-made face): video job
`job_8d63df8c-515a-490d-8106-a76f30f6f97f`, 720x1280, 23.9 s, 11.4 cents, 705 KB.
The model ignores `aspect_ratio`, so photos are cut to 9:16 first. Hedra marks
it deprecated for `hedra-avatar`.

## Log
- 9afbd19: Set up Vite, React, TypeScript, Convex, Vitest and four components.
- 7a2d5d8: Started this log.
- fe5df7f: Added the Convex schema with an index for every lookup.
- 810433f: Code reads number words, times and dates.
- e63abbe: Added the meaning check as plain rules.
- 8283280: Logged the check and pushed.
- 81028f2: Fixed false alarms from negation, politeness and joined sentences.
- e7ae7db: Added Hedra model calls with strict JSON and a Gemini fallback.
- ad9ed6c: Added AssemblyAI speech to text with a checked webhook.
- b86b5ce: Added Hedra voice, a daily cap and a rate limit.
- 4fbeab5: One workflow per message, with a time at each stage.
- 502555d: Added the public demo functions.
- 67d418f: The first real run got dates wrong; code now works them out.
- c99c00b: Added a smoke script.
- 9d7a431: Recorded the first real run.
- 573a85f: Facts record what is denied, so swapped days are stopped.
- b28d6f0: A back-translation in the wrong language is blocked.
- 52b1fce: Voice starts early and stays locked until the check passes.
- 05d0e75: Facts replies without a wrapper are read.
- 53adfc0: Added the false-alarm and miss measurement.
- 07d8c19: Code decides politeness from the reported form of 'you'.
- 96feba9: Recorded the first measurement.
- 8eeb06c: Groq compares words and re-reads originals; fewer currency, name and politeness false alarms.
- 8a5cf1c: Added a second test set.
- 50358c3: Unspent money returns to the daily cap.
- e8ef143: Shortened the log.
- 3f5c29a: Refused Groq attempts no longer count against the daily limit.
- 767de76: The measurement survives a dropped connection.
- 5d64802: Recorded blocks, misses and times.
- 3f77d5c: Added the design's pictures.
- 9161e49: Added the send and phone screens, not yet connected.
- 3e67db4: Built the landing page; local Lighthouse 81 phone, 98 desktop.
- b700adb: Blocks only real word changes; unclear dates and 'not Sam' read in code.
- bacaf9b: Added a fresh test set.
- 932d076: Saved model replies for replay.
- 3b8e2b3: Words are compared on Hedra first; unchecked messages are held.
- c5ae140: Replay on Hedra: 11 of 12 pass, 30 of 30 caught.
- 1ce919f: Added the fresh run output and the measured results.
- 3edde8d: Stage times and failures go to Sentry.
- 97560e7: Public demo sessions and voice upload, rate limited and capped.
- e43b70a: A pronoun that comes back as either one is not a change.
- 6c63d3b: Both screens use the real backend, with a QR code and voice.
- 74d3b9d: Phone-sized hero picture, readable faded text, honest phone line.
- daaf4d7: A photo becomes a talking video, only after the check passes.
- d540ce7: Send screen takes a photo; the phone plays it with timed subtitles.
- e25c381: Tagalog subtitle timing uses the right language code.
- 2237bcd: Added the website clip and its script.
- Rebuilt the landing page: a letter opens it, then four real uses with the app on
  a phone. Scenes were rendered in Blender (CC0 lighting); the faces are
  AI-generated (CC0, faker-js/assets-person-portrait). No real person is shown.
