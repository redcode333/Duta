# The server

Every file in this folder is a live part of the app: functions, tables, webhooks or timers. Plain code with no database and no network lives in [`meaning/`](meaning) and [`lib/`](lib).

**Start with [`pipeline.ts`](pipeline.ts).** It is the workflow that every message goes through, from the website, a phone, a group or a chat app.

| File | What it does |
|---|---|
| [`pipeline.ts`](pipeline.ts) | One workflow per message: hear, translate, read back, check, repair once, deliver. In a group, one inner workflow per language |
| [`llm.ts`](llm.ts) | The language model calls on Hedra, with Groq and Gemini standing in |
| [`voice.ts`](voice.ts), [`video.ts`](video.ts), [`hedra.ts`](hedra.ts) | The voice and the talking photo: the database side, and the calls and signed webhooks |
| [`assemblyai.ts`](assemblyai.ts) | Speech to words, by webhook, never by polling |
| [`demo.ts`](demo.ts), [`show.ts`](show.ts) | Sessions for two people, and the ready-made messages, planted mistakes and saved runs |
| [`groups.ts`](groups.ts), [`groupPosts.ts`](groupPosts.ts), [`groupAccess.ts`](groupAccess.ts), [`invites.ts`](invites.ts) | Groups: people, messages, who is asking, and joining by QR code |
| [`chat.ts`](chat.ts), [`photon.ts`](photon.ts), [`photonWebhook.ts`](photonWebhook.ts), [`chatAudio.ts`](chatAudio.ts) | WhatsApp and iMessage through Photon |
| [`limits.ts`](limits.ts) | Rate limits and the daily spending cap, held before a paid call is made |
| [`crons.ts`](crons.ts), [`cleanup.ts`](cleanup.ts), [`groupCleanup.ts`](groupCleanup.ts) | Hourly clean-up |
| [`sentry.ts`](sentry.ts) | A trace per message and an event per failure, without the words |
| [`schema.ts`](schema.ts), [`convex.config.ts`](convex.config.ts), [`http.ts`](http.ts) | The tables, the four components and the webhook addresses |

## `meaning/`: the check

The same files run in the workflow, in the tests and in `npm run replay`.

| File | What it does |
|---|---|
| [`check.ts`](meaning/check.ts) | The eleven rules |
| [`judge.ts`](meaning/judge.ts) | The verdict on one translation, from everything the models said |
| [`readings.ts`](meaning/readings.ts) | Whether two readings of one message agree |
| [`halfDay.ts`](meaning/halfDay.ts) | "Half past five" does not say morning or afternoon, so the sender is asked |
| [`prompts.ts`](meaning/prompts.ts), [`replies.ts`](meaning/replies.ts) | What the models are asked, and a strict reading of what they answer |
| [`currency.ts`](meaning/currency.ts), [`glossary.ts`](meaning/glossary.ts), [`language.ts`](meaning/language.ts), [`names.ts`](meaning/names.ts), [`phrases.ts`](meaning/phrases.ts), [`sentences.ts`](meaning/sentences.ts), [`sounds.ts`](meaning/sounds.ts) | One small job each: money words, kept words, the right language, names across scripts, set phrases, counting sentences, names that sound alike |

## `lib/`: helpers

[`groupRules.ts`](lib/groupRules.ts) is the only place that says who may do what in a group. [`nicknames.ts`](lib/nicknames.ts) keeps two people from looking alike. [`addressed.ts`](lib/addressed.ts) reads "Tell Ravi..." and offers it back to the sender. [`models.ts`](lib/models.ts) has the model ids, the voices and the prices. [`pitch.ts`](lib/pitch.ts) tells a low voice from a high one. [`chatApps.ts`](lib/chatApps.ts) and [`chatWords.ts`](lib/chatWords.ts) hold what differs between the chat apps and what Dūta says in them. [`stages.ts`](lib/stages.ts) stamps the time of each stage. [`showSaved.json`](lib/showSaved.json) is the saved run of the two ready-made group messages.
