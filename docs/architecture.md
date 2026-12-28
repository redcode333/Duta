# How Dūta is built

![One Convex workflow per message, with the browser, the chat two people already have, the phone and Photon on one side and the partners on the other](images/architecture.svg)

React on Vite in front, Convex behind, and no other server. The website itself is served by a Convex component. Everything a person sees is a live query, so the sender's screen and the other person's phone change at the same moment, without polling.

## What happens to one message

```mermaid
sequenceDiagram
    autonumber
    participant S as Sender
    participant C as Convex workflow
    participant A as AssemblyAI
    participant H as Hedra
    participant P as Their phone
    S->>C: voice, text, or text with a photo
    opt a recording
        C->>A: transcribe
        A-->>C: the words, by webhook
    end
    par read the original
        C->>H: model B writes down its facts
    and translate it
        C->>H: model A translates
        C->>H: start the voice, locked
        C->>H: model B translates back, original not shown
    end
    C->>H: model C compares the words
    Note over C: eleven rules, plain code
    alt the meaning survived
        C-->>P: the text, at once
        C-->>P: the voice, when it is ready
        C-->>P: the video, if a photo was ticked
        opt Send in WhatsApp or iMessage
            S->>P: the checked words and a link, in the chat they already have
        end
    else it did not
        C->>H: once more, with the reasons
        C-->>S: still wrong: held, and what changed
    end
```

Every arrow into the workflow is a step in [`convex/pipeline.ts`](../convex/pipeline.ts). If the server restarts in the middle, the workflow carries on from the last finished step.

**In a group** the sender's message is heard and read once. Then each language takes the road from "translate it" on its own, in a workflow inside the workflow, all at the same time. The cost depends on the number of languages, not on the number of people.

**Send in WhatsApp or iMessage** needs nothing from the server. Once a message has passed, the page writes the translation, one line in the reader's language and the link to their phone page into a `wa.me` address for WhatsApp or an `sms:` address for Messages, or hands them to the share sheet ([`src/shared/chatLetter.ts`](../src/shared/chatLetter.ts)). The app asks who it is for, so Dūta never learns a number. The other person's page offers the same for their checked answer. A held message has no such button. The code in the link is the key to one conversation, so a new person gets a new session.

**Texting Dūta itself, in WhatsApp or iMessage,** a Photon webhook starts the same workflow, and the answer goes out through Photon instead of a live query. A pair of people in a chat is an ordinary two-person session.

**A message its sender reads first** (`askFirst` on the message) stops after the check. `pipeline.judge` keeps the translation without a delivery time and leaves the voice locked, and the workflow ends there, so nothing waits on a person. `demo.decide` then either delivers it and releases the voice in one transaction, or deletes the voice. The video starts only after that. **The mirrored phone** is the same page with the same queries; `show.playing` stores play, pause and the position on the session, and the copy follows it.

## Who decides

No model has the last word. Models translate, write down facts and compare words. The verdict is made in [`convex/meaning/judge.ts`](../convex/meaning/judge.ts), with the eleven rules of [`check.ts`](../convex/meaning/check.ts). It has no database and no network, so the very same code runs live, in the tests, and in `npm run replay` over saved replies.

- The translator and the reader are from different model families, so one is not marking its own work. When Gemini stands in for one of them, it may not be the other as well: the message is held instead.
- The facts of the original are settled before any repair and never change after it, so a repair cannot pass by rewriting what the sender said.
- What could not be checked is held. A missing answer is never a pass.

## What Convex does here

| | Where |
|---|---|
| **Workflow** component: one durable run per message, waiting for webhooks without using compute | [`pipeline.ts`](../convex/pipeline.ts), [`workflow.ts`](../convex/workflow.ts) |
| **Rate limiter** component: messages a minute, new groups an hour, and the daily cap in cents | [`limits.ts`](../convex/limits.ts) |
| **Action retrier** component: the stand-in model is asked again if it fails | [`llm.ts`](../convex/llm.ts) |
| **Static hosting** component: the website, from the same deployment | [`convex.config.ts`](../convex/convex.config.ts) |
| Live queries: the bird stops where the message really is, on both screens | [`demo.ts`](../convex/demo.ts), [`groupPosts.ts`](../convex/groupPosts.ts) |
| File storage: recordings, voices, photos and videos. A voice stays locked until the check passes | [`voice.ts`](../convex/voice.ts), [`video.ts`](../convex/video.ts) |
| HTTP actions: callbacks from AssemblyAI, Hedra and Photon | [`http.ts`](../convex/http.ts) |
| Hourly timers: old files, quiet chat numbers, old group messages, old sample groups | [`crons.ts`](../convex/crons.ts) |

## Money

The demo is open to everyone, so spending is held before it happens. The most a call can cost is taken from the day's budget first, and what was not spent is given back. Videos have a smaller cap of their own inside it, so they can never use up what the messages need. When the budget is gone, ready-made sentences show a saved real run with its date, and anyone who wrote their own is offered one.

## Where the time goes

One message on the live backend, English to Spanish, in milliseconds from the moment it was received ([job ids](../hackathon.md#partner-evidence)):

| Step | Done at |
|---|---|
| Translated | 3,104 |
| Original read, at the same time | 3,630 |
| Translated back | 4,388 |
| **Checked text on their phone** | **5,490** |
| Voice ready, started before the check ended | 7,776 |

The models take nearly all of it, so that is where the time is won: two calls run side by side, the voice starts early, and a slow provider is not waited for. In the last fresh set the text took 3.9 s at the median ([accuracy](accuracy.md)).

**Distance** matters much less. The steps run beside the database, so a person far away pays for the trip there and back, not for each step. With 250 ms added to every request and a 10 Mbit/s line, about what India to the US East coast costs, a local copy of the site showed its first screen in 0.9 s on a laptop and on a phone slowed four times. The recorder at `/#try` was ready after 1.4 s and 3.3 s. That is a simulation of the pages only, on 28 December 2026: fonts and the live connection were not in it.

## When something fails

| What | Then |
|---|---|
| The translator or the reader does not answer | Gemini stands in, for one side only: a family never marks its own work |
| The word comparison does not answer | Groq is asked, then Gemini. If none can, the message is held |
| A check fails | Groq reads the original again. If the first reading was wrong, that is found before the sender is told anything |
| Those two readings disagree | Gemini gives a third. After 7 seconds a Groq model of another family is asked as well, and the first usable answer counts. If none comes within about 15 seconds, or it agrees with neither, the message is held |
| Hedra's wallet is empty, or no model answers | The message is held. A ready-made one shows its saved run, unless someone already has the live one |
| The voice or the video fails | The text is still delivered |
| A webhook from Hedra does not come | The job is looked up after 30 seconds, and again |
| A chat message is delivered twice | The second one does nothing |
| A webhook is not genuine | Signatures from Hedra and Photon are checked, and a wrong one is refused |

## Groups without accounts

A browser makes a random secret when it joins, and only its hash is stored. Every group function works out who is asking from that secret ([`groupAccess.ts`](../convex/groupAccess.ts)), then asks one table what they may do ([`groupRules.ts`](../convex/lib/groupRules.ts)). An id sent by the browser is only ever a target, never proof of who is asking. The rows of a private message are never read for someone who was not chosen, so there is nothing to leak.

## The data

22 tables in [`schema.ts`](../convex/schema.ts). These carry a message:

```mermaid
erDiagram
    sessions ||--|{ members : "two people"
    groups ||--|{ people : "join by code"
    people ||--|| members : "is"
    groups ||--o{ posts : "holds"
    posts ||--|{ feed : "who may see it"
    posts ||--|| messages : "is"
    members ||--o{ messages : "sends"
    messages ||--|{ renders : "one per language"
    renders ||--o{ checks : "eleven rules"
    messages ||--o{ voiceDrafts : "locked until it passes"
    renders ||--o| videoJobs : "if a photo was ticked"
```

- **A render** is the message in one language. It has a delivery time only if it passed.
- **A voice draft** is read by no public query. A pass moves the voice to the render, and a fail deletes it.
- **The chat apps** have three more tables: a number that joined (`chatLinks`), a join code (`chatRooms`), and events already taken (`chatDeliveries`), so a repeat does nothing.

## The pages

| Page | Address | Code |
|---|---|---|
| The site | `/` | [`index.html`](../index.html), [`src/landing/`](../src/landing) |
| The app | `/app.html` | [`src/app/`](../src/app). The three scenes it opens with and the five tools are in [`stage/`](../src/app/stage) |
| The other person's phone | `/phone.html` | [`src/phone/`](../src/phone) |
| Groups | `/group.html` | [`src/group/`](../src/group) |

[`src/tools/`](../src/tools) has the tool cards that the site and the app share, and [`src/shared/`](../src/shared) the microphone, the subtitles and other small parts used on several pages.

## Where things are

| Folder | What is in it |
|---|---|
| [`convex/`](../convex) | The server. Every file is a live function. Start at `pipeline.ts`, or read [its own guide](../convex/README.md) |
| [`convex/meaning/`](../convex/meaning) | The check: plain code, no network, no database |
| [`convex/lib/`](../convex/lib) | Helpers: group rules, nicknames, pitch, the words Dūta says in a chat |
| [`src/`](../src) | The pages in the table above, and [`src/record/`](../src/record), the recorder on the first screen |
| [`tests/`](../tests) | The rules in `meaning/`, the server in `server/`. The site's tests sit beside its code |
| [`scripts/`](../scripts) | The measurements, and [what each one is for](../scripts/README.md) |
| [`testdata/`](../testdata) | What the measurements sent and got back |

## More

[Why it is built this way](decisions.md) · [What was measured](accuracy.md) · [The fixed chat lines, translated back](whatsapp-messages.md)
