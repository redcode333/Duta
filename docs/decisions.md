# Engineering decisions

Why Dūta is built the way it is. Each one has what was chosen, what it costs, and what showed that it was needed. The system itself is in [architecture](architecture.md), and the numbers are in [accuracy](accuracy.md).

| # | Decision | Where |
|---|---|---|
| 1 | [Code has the last word, not a model](#1-code-has-the-last-word-not-a-model) | [`check.ts`](../convex/meaning/check.ts) |
| 2 | [No model marks its own work](#2-no-model-marks-its-own-work) | [`llm.ts`](../convex/llm.ts) |
| 3 | [What could not be checked is held](#3-what-could-not-be-checked-is-held) | [`judge.ts`](../convex/meaning/judge.ts) |
| 4 | [Ask the sender instead of guessing](#4-ask-the-sender-instead-of-guessing) | [`halfDay.ts`](../convex/meaning/halfDay.ts) |
| 5 | [Start the voice early, and lock it](#5-start-the-voice-early-and-lock-it) | [`voice.ts`](../convex/voice.ts) |
| 6 | [One workflow per language, not per person](#6-one-workflow-per-language-not-per-person) | [`pipeline.ts`](../convex/pipeline.ts) |
| 7 | [A private message leaves no trace](#7-a-private-message-leaves-no-trace) | [`schema.ts`](../convex/schema.ts) |
| 8 | [Hold the money before spending it](#8-hold-the-money-before-spending-it) | [`limits.ts`](../convex/limits.ts) |
| 9 | [Do not wait for one slow provider](#9-do-not-wait-for-one-slow-provider) | [`llm.ts`](../convex/llm.ts) |
| 10 | [Go into the chat people have](#10-go-into-the-chat-people-have) | [`chatLetter.ts`](../src/shared/chatLetter.ts) |
| 11 | [Pick the voice from sound, not from a face](#11-pick-the-voice-from-sound-not-from-a-face) | [`pitch.ts`](../convex/lib/pitch.ts) |

## 1. Code has the last word, not a model

Models write down facts and compare words. Eleven rules in plain TypeScript then decide. They use no network and no database, so the same files run live, in the tests, and over saved replies with `npm run replay`.

- **Cost:** a right translation is sometimes held, because a rule cannot be talked round.
- **Evidence:** of 30 planted mistakes, code alone caught 20. The word comparison caught the other 10.

## 2. No model marks its own work

The translator and the reader come from different model families. The reader translates back without being shown the original. The facts of the original are settled before any repair, so a repair cannot pass by rewriting what the sender said.

- **Cost:** four model calls for a message, not one. Two run side by side to win time back.

## 3. What could not be checked is held

A missing answer is never a pass.

- **Cost:** when several providers are down, messages wait.
- **Evidence:** in one round half the messages could not have their words compared, and 1 of 9 planted mistakes got through: "lock" became "open". That is when this rule was added.

## 4. Ask the sender instead of guessing

"Half past five" does not say morning or afternoon. If a translation adds one, code sees it, and the sender is asked.

- **Cost:** one more tap. The rule reads English only.
- **Evidence:** both models had made the same guess, so comparing them could not find it. Reading the deliveries one by one did.

## 5. Start the voice early, and lock it

The voice is made while the check is still running, into `voiceDrafts`, a table that no public query reads. A pass moves it to the message. A fail deletes it.

- **Cost:** the voice of a held message is paid for and thrown away.
- **Gain:** the text and the voice of a one-person message are 3.9 s and 6.1 s at the median.

## 6. One workflow per language, not per person

A group message is heard and read once. Each language then has its own workflow inside the first, all at the same time. A mistake in Korean holds only Korean.

- **Gain:** cost follows the number of languages, not of people. Six languages could all be played after 12.4 s.

## 7. A private message leaves no trace

Who can see a message is a row in `feed`. A message to everyone has one row for the group. A private one has a row for each chosen person and the sender. Reading the group never passes over it, so there is nothing to filter and nothing to forget to filter.

- **Cost:** more rows for a private message.
- **Evidence:** a guest in the live group received no trace of one ([build log](../hackathon.md#live-runs)).

## 8. Hold the money before spending it

The demo is open to everyone. The most a call can cost is taken from the day's budget first, and the rest is given back after.

- **Problem:** every send read the counter that every paid call writes, so messages sent at one instant kept restarting each other. 10 of 20 were refused.
- **Fix:** a second row, `budgetFloor`, says "at least this much is left" and seldom changes. Sends read that. After it, 0 of 58 were refused.

## 9. Do not wait for one slow provider

When two readings disagree, a third is asked for. One check took 30.0 s, waiting for an overloaded Gemini. Now Groq is asked as well after 7 s, and the first usable answer counts.

## 10. Go into the chat people have

A checked message becomes a `wa.me` or `sms:` address with the words and a link to answer. WhatsApp or Messages asks who it is for.

- **Cost:** the words and a link go across, not the voice or the video. Those play when the link is opened.
- **Gain:** nobody joins a new app, and Dūta never learns a number.

## 11. Pick the voice from sound, not from a face

The first real recording was of a man, and the video spoke in a woman's voice. Now the middle pitch of the recording picks a man's or a woman's ready-made voice, and the translator is told which, so the grammar fits. A face is never used to guess.

- **Cost:** a high man's voice or a low woman's can be offered the wrong one. On the site, one tap changes it.
- **Evidence:** right on 12 of 12 test clips, 8 of them computer-made. That is a small test.
