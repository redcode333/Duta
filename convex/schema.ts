import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { chatApp } from "./lib/chatApps";

// Dūta's data, one table per thing. Every field we look rows up by has an index.

export const spaceKind = v.union(
  v.literal("family"),
  v.literal("home"),
  v.literal("work"),
);

export const memberRole = v.union(
  v.literal("elder"),
  v.literal("adult"),
  v.literal("child"),
  v.literal("helper"),
  v.literal("lead"),
  v.literal("worker"),
);

// The facts pulled out of a message. The meaning check in check.ts compares
// the facts of the original with the facts of the back-translation.
export const facts = v.object({
  negations: v.array(v.object({ action: v.string(), negated: v.boolean() })),
  numbers: v.array(v.object({ value: v.number(), negated: v.boolean() })),
  money: v.array(v.object({ amount: v.number(), currency: v.string(), negated: v.boolean() })),
  dates: v.array(v.object({ value: v.string(), negated: v.boolean() })), // YYYY-MM-DD
  times: v.array(v.object({ value: v.string(), negated: v.boolean() })), // HH:MM, 24 hour
  names: v.array(v.object({ value: v.string(), negated: v.boolean() })),
  sentenceCount: v.number(),
});

// A word the checking model says came back different.
export const change = v.object({
  said: v.string(),
  cameBack: v.string(),
  label: v.union(v.literal("opposite"), v.literal("different"), v.literal("same")),
});

const audienceSwitch = v.union(v.literal("admins"), v.literal("everyone"));

export const resolution = v.union(v.literal("540p"), v.literal("720p"));

export const voice = v.union(v.literal("man"), v.literal("woman"));

export default defineSchema({
  // A phone number that joined through a chat app. The number is here and
  // nowhere else, and the row is deleted on STOP or after a quiet week.
  chatLinks: defineTable({
    // None on the rows from before iMessage, which are all WhatsApp.
    app: v.optional(chatApp),
    // Their phone number, or in iMessage perhaps an Apple email.
    phone: v.string(),
    // The app's place for this number, and the line it was told to text.
    assignmentId: v.string(),
    line: v.string(),
    // Set by the first message: nothing can be sent before it.
    chat: v.optional(v.object({ spaceId: v.string(), senderId: v.string() })),
    heard: v.boolean(),
    lastInboundAt: v.number(),
    roomId: v.optional(v.id("chatRooms")),
    side: v.optional(v.union(v.literal("a"), v.literal("b"))),
    language: v.optional(v.string()),
    // Until then this number has been told it is over its limit.
    toldLimitUntil: v.optional(v.number()),
  })
    .index("by_phone_and_app", ["phone", "app"])
    .index("by_roomId", ["roomId"])
    .index("by_heard_and_lastInboundAt", ["heard", "lastInboundAt"]),

  // A join code, and the two-person session it leads to.
  chatRooms: defineTable({
    code: v.string(),
    expiresAt: v.number(),
    sessionId: v.id("sessions"),
    // Armed by the planted-mistake test, for one message.
    plant: v.optional(v.string()),
    // One of the two has gone.
    left: v.optional(v.boolean()),
  })
    .index("by_code", ["code"])
    .index("by_sessionId", ["sessionId"]),

  // Messages already taken from a chat app, so a repeat does nothing.
  chatDeliveries: defineTable({ eventId: v.string() }).index("by_eventId", ["eventId"]),

  // A group on the website. Its `space` holds what the pipeline needs.
  groups: defineTable({
    spaceId: v.id("spaces"),
    name: v.string(),
    switches: v.object({
      messageEveryone: audienceSwitch,
      messageChosen: audienceSwitch,
      invite: audienceSwitch,
      seeList: audienceSwitch,
      approval: v.boolean(),
    }),
    // Active people, by language.
    counts: v.record(v.string(), v.number()),
    // One stand-in recipient per language: the pipeline translates for these,
    // so what a message costs depends on languages, never on people.
    slots: v.record(v.string(), v.id("members")),
    deleted: v.optional(v.boolean()),
    // The try-it-alone group, whose six other people are samples.
    sample: v.optional(v.boolean()),
  }).index("by_sample", ["sample"]),

  // A person in a group. Their secret is in their browser; only its hash is here.
  people: defineTable({
    groupId: v.id("groups"),
    // Who the pipeline sees as the sender.
    memberId: v.id("members"),
    nickname: v.string(),
    // The nickname as it looks, for searching and matching.
    nameKey: v.string(),
    language: v.string(),
    role: v.union(v.literal("owner"), v.literal("admin"), v.literal("member")),
    status: v.union(v.literal("waiting"), v.literal("active"), v.literal("removed")),
    muted: v.boolean(),
    secretHash: v.string(),
    joinedAt: v.number(),
    // When someone else's code moved them to a new browser. Private messages
    // from before it stay closed, and the group is shown that it happened.
    movedAt: v.optional(v.number()),
  })
    .index("by_secretHash", ["secretHash"])
    .index("by_groupId_and_status_and_nameKey", ["groupId", "status", "nameKey"])
    .index("by_groupId_and_status_and_language", ["groupId", "status", "language"])
    .index("by_groupId_and_status_and_role", ["groupId", "status", "role"]),

  // A join code behind a QR code. "open" is the group's own; "personal" works once.
  invites: defineTable({
    groupId: v.id("groups"),
    code: v.string(),
    kind: v.union(v.literal("open"), v.literal("personal")),
    // For a person who lost their browser: using it moves them to the new one.
    personId: v.optional(v.id("people")),
    // They made it themselves, from the browser they are leaving.
    own: v.optional(v.boolean()),
    expiresAt: v.number(),
    off: v.boolean(),
  })
    .index("by_code", ["code"])
    .index("by_groupId_and_kind_and_off", ["groupId", "kind", "off"]),

  // One message in a group. `message` is what the pipeline works on.
  posts: defineTable({
    groupId: v.id("groups"),
    messageId: v.id("messages"),
    fromId: v.id("people"),
    at: v.number(),
    // "waiting": a recording still to be transcribed. "confirm": a name was
    // heard and the sender has not yet said yes.
    to: v.union(v.literal("everyone"), v.literal("chosen"), v.literal("waiting"), v.literal("confirm")),
    // Set when to is "chosen": who besides the sender.
    chosen: v.optional(v.array(v.id("people"))),
    // The name heard, or the question to ask about it, until the sender answers.
    heard: v.optional(
      v.object({
        why: v.union(v.literal("confirm"), v.literal("unknown"), v.literal("two"), v.literal("unclear")),
        name: v.string(),
        people: v.array(v.id("people")),
      }),
    ),
    // How many people of each language it was for, when it was sent.
    audience: v.record(v.string(), v.number()),
    // "Say it again": only these languages get this one.
    again: v.optional(v.array(v.string())),
    // Files are deleted after a day; the row after seven.
    filesGone: v.optional(v.boolean()),
  })
    .index("by_at", ["at"])
    .index("by_groupId", ["groupId"])
    .index("by_filesGone_and_at", ["filesGone", "at"])
    .index("by_messageId", ["messageId"]),

  // Who can see which message. A message to everyone has one row, keyed
  // "all:<group>". A private one has a row "p:<person>" for each chosen person
  // and the sender, so nobody else's reading ever passes over it.
  feed: defineTable({ key: v.string(), at: v.number(), postId: v.id("posts") })
    .index("by_key_and_at", ["key", "at"])
    .index("by_postId_and_key", ["postId", "key"]),

  // The planted-mistake test, armed for one message. Internal only.
  groupPlants: defineTable({ groupId: v.id("groups"), language: v.string(), source: v.string() }).index("by_groupId", [
    "groupId",
  ]),

  // Who changed what, for the owner and admins. Never about messages.
  activity: defineTable({
    groupId: v.id("groups"),
    who: v.string(),
    what: v.string(),
    target: v.optional(v.string()),
  }).index("by_groupId", ["groupId"]),

  // A group of people who talk to each other.
  spaces: defineTable({
    kind: spaceKind,
    name: v.string(),
    channel: v.string(),
    dailyVideoBudget: v.number(), // cents
  }),

  // A person in a space.
  members: defineTable({
    spaceId: v.id("spaces"),
    name: v.string(),
    phone: v.optional(v.string()),
    language: v.string(),
    mixedLanguages: v.boolean(),
    role: memberRole,
    city: v.string(),
    country: v.string(),
    voiceId: v.optional(v.string()),
    photoStorageId: v.optional(v.id("_storage")),
    voiceConsent: v.boolean(),
    // For the sample people, who answer in writing, and for a chat app, from the last voice note.
    sounds: v.optional(voice),
  })
    .index("by_spaceId", ["spaceId"])
    .index("by_phone", ["phone"])
    .index("by_photoStorageId", ["photoStorageId"]),

  // Words a space wants carried over as they are, such as nicknames.
  glossary: defineTable({
    spaceId: v.id("spaces"),
    term: v.string(),
    keepAs: v.string(),
  }).index("by_spaceId_and_term", ["spaceId", "term"]),

  // One voice message, as it was spoken.
  messages: defineTable({
    spaceId: v.id("spaces"),
    fromId: v.id("members"),
    toIds: v.array(v.id("members")),
    audioInStorageId: v.optional(v.id("_storage")),
    transcript: v.string(),
    sourceLang: v.string(),
    stage: v.string(), // where the message is in the pipeline
    verdict: v.union(v.literal("pending"), v.literal("pass"), v.literal("fail")),
    wantsVideo: v.boolean(),
    // Which ready-made voice says it, from the pitch of the recording or the sender's choice.
    voice: v.optional(voice),
    // The sender reads what will arrive and sends it themselves, after the check.
    askFirst: v.optional(v.boolean()),
    // The photo sent with this message, so it is deleted with it.
    photoStorageId: v.optional(v.id("_storage")),
    // Set only by the internal sender that makes the website clip.
    videoResolution: v.optional(resolution),
    workflowId: v.optional(v.string()),
    // When each stage was reached, in milliseconds since 1970.
    stageTimes: v.optional(v.record(v.string(), v.number())),
    // For the sender only: which fact broke, when a message is not delivered.
    senderNote: v.optional(v.string()),
    // What the first check found, kept even if a repair then passed.
    firstFailures: v.optional(v.array(v.string())),
    // The demo session it came from, if any.
    demoCode: v.optional(v.string()),
    // Set when it came from a chat app, which is then told how it ended.
    channel: v.optional(chatApp),
    // The translation was made from a planted mistake, on purpose, for a test.
    planted: v.optional(v.boolean()),
    // Not sent just now: the saved result of a real run on this day.
    recordedOn: v.optional(v.string()),
    // Which ready-made message this is, so a saved run can stand in for it.
    ready: v.optional(v.string()),
    // In a group only one language gets the planted mistake.
    plantedLanguage: v.optional(v.string()),
    // Set while a transcript is awaited; the webhook must present it.
    transcribeToken: v.optional(v.string()),
  })
    .index("by_spaceId", ["spaceId"])
    .index("by_fromId", ["fromId"])
    .index("by_demoCode", ["demoCode"])
    .index("by_audioInStorageId", ["audioInStorageId"])
    .index("by_photoStorageId", ["photoStorageId"]),

  // The version of a message made for one recipient.
  renders: defineTable({
    messageId: v.id("messages"),
    toId: v.id("members"),
    targetLang: v.string(),
    translation: v.string(),
    backTranslation: v.string(),
    audioStorageId: v.optional(v.id("_storage")),
    // The voice and video of a saved run: files of the site itself.
    savedAudio: v.optional(v.string()),
    savedVideo: v.optional(v.string()),
    videoStorageId: v.optional(v.id("_storage")),
    videoError: v.optional(v.string()),
    // What the video cost, and how long it took from the audio being ready.
    videoCents: v.optional(v.number()),
    videoMs: v.optional(v.number()),
    // When each word is spoken, as AssemblyAI heard the generated audio.
    words: v.optional(v.array(v.object({ text: v.string(), start: v.number(), end: v.number() }))),
    hedraJobId: v.optional(v.string()),
    voiceError: v.optional(v.string()),
    // Set the moment the check passes. Listeners see only delivered renders.
    deliveredAt: v.optional(v.number()),
    costCents: v.number(),
  })
    .index("by_messageId_and_toId", ["messageId", "toId"])
    .index("by_toId", ["toId"])
    .index("by_hedraJobId", ["hedraJobId"])
    .index("by_audioStorageId", ["audioStorageId"])
    .index("by_videoStorageId", ["videoStorageId"]),

  // Audio being made before the verdict is in. No query reads this table: audio
  // moves to the render only when the check passes, and is deleted otherwise.
  voiceDrafts: defineTable({
    messageId: v.id("messages"),
    toId: v.id("members"),
    targetLang: v.string(),
    translation: v.string(),
    state: v.union(v.literal("locked"), v.literal("released"), v.literal("discarded")),
    renderId: v.optional(v.id("renders")),
    hedraJobId: v.optional(v.string()),
    audioStorageId: v.optional(v.id("_storage")),
    error: v.optional(v.string()),
    costCents: v.number(),
    // What this job still holds of the daily cap, until its real cost is known.
    held: v.optional(v.object({ cents: v.number(), window: v.number() })),
  })
    .index("by_messageId_and_toId", ["messageId", "toId"])
    .index("by_hedraJobId", ["hedraJobId"])
    .index("by_audioStorageId", ["audioStorageId"]),

  // One talking photo, started only for audio that passed the check.
  videoJobs: defineTable({
    renderId: v.id("renders"),
    demoCode: v.optional(v.string()),
    resolution,
    hedraJobId: v.optional(v.string()),
    // What this job still holds of the daily cap, until its real cost is known.
    held: v.optional(v.object({ cents: v.number(), window: v.number(), videoWindow: v.optional(v.number()) })),
    // Set while word timings are awaited; the webhook must present it.
    wordsToken: v.optional(v.string()),
  })
    .index("by_renderId", ["renderId"])
    .index("by_demoCode", ["demoCode"])
    .index("by_hedraJobId", ["hedraJobId"]),

  // The result of one meaning rule on one render.
  checks: defineTable({
    renderId: v.id("renders"),
    rule: v.string(),
    expected: v.string(),
    found: v.string(),
    passed: v.boolean(),
    note: v.string(),
    notChecked: v.optional(v.boolean()),
  }).index("by_renderId", ["renderId"]),

  // Which models and voice to use for a pair of languages.
  routes: defineTable({
    sourceLang: v.string(),
    targetLang: v.string(),
    modelA: v.string(),
    modelB: v.string(),
    voiceModel: v.string(),
    voiceId: v.optional(v.string()),
  }).index("by_sourceLang_and_targetLang", ["sourceLang", "targetLang"]),

  // Where a member is, with an optional picture of the place.
  places: defineTable({
    spaceId: v.id("spaces"),
    memberId: v.id("members"),
    city: v.string(),
    country: v.string(),
    sceneStorageId: v.optional(v.id("_storage")),
  })
    .index("by_spaceId", ["spaceId"])
    .index("by_memberId", ["memberId"])
    .index("by_sceneStorageId", ["sceneStorageId"]),

  // Words a member is picking up from the other language.
  wordJar: defineTable({
    spaceId: v.id("spaces"),
    learnerId: v.id("members"),
    word: v.string(),
    lang: v.string(),
    meaning: v.string(),
    learnedAt: v.optional(v.number()),
  })
    .index("by_spaceId", ["spaceId"])
    .index("by_learnerId_and_lang_and_word", ["learnerId", "lang", "word"]),

  // A two-person demo, joined with a short code.
  sessions: defineTable({
    demoCode: v.string(),
    sideA: v.id("members"),
    sideB: v.id("members"),
    // When the second person's phone first opened.
    phoneAt: v.optional(v.number()),
    // The video on the other phone, so a copy of its screen can follow it.
    playing: v.optional(v.object({ messageId: v.id("messages"), on: v.boolean(), at: v.number(), since: v.number() })),
    // When this session's files are due to be deleted. Unset once they are.
    expiresAt: v.optional(v.number()),
  })
    .index("by_demoCode", ["demoCode"])
    .index("by_expiresAt", ["expiresAt"]),

  // A photo turned into a short video to go with a message.
  postcards: defineTable({
    messageId: v.id("messages"),
    photoStorageId: v.id("_storage"),
    videoStorageId: v.optional(v.id("_storage")),
    hedraJobId: v.optional(v.string()),
    costCents: v.number(),
  })
    .index("by_messageId", ["messageId"])
    .index("by_hedraJobId", ["hedraJobId"])
    .index("by_photoStorageId", ["photoStorageId"])
    .index("by_videoStorageId", ["videoStorageId"]),

  // How far the cleanup of unused uploads has got, by upload time.
  // One row: at least this much of today's Hedra budget is left (see limits.ts).
  budgetFloor: defineTable({ cents: v.number() }),
  sweeps: defineTable({ after: v.number() }),

  // Test messages with traps, used to compare Dūta with plain translation.
  evalCases: defineTable({
    caseId: v.string(),
    lang: v.string(),
    space: spaceKind,
    original: v.string(),
    traps: v.array(v.string()),
    expectedFacts: facts,
  }).index("by_caseId", ["caseId"]),

  // How one system did on one test message in one run.
  evalRuns: defineTable({
    runAt: v.number(),
    system: v.union(v.literal("plain"), v.literal("duta")),
    caseId: v.string(),
    meaningChanged: v.boolean(),
    caught: v.boolean(),
    falseAlarm: v.boolean(),
  })
    .index("by_runAt_and_system", ["runAt", "system"])
    .index("by_caseId", ["caseId"]),
});
