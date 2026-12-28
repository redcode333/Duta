// @vitest-environment edge-runtime
/// <reference types="vite/client" />
// Dūta inside WhatsApp and iMessage: who may join, what a delivery from Photon can do, and
// that nothing goes to the other person unless the check passed.
import actionRetrier from "@convex-dev/action-retrier/test";
import rateLimiter from "@convex-dev/rate-limiter/test";
import workflow from "@convex-dev/workflow/test";
import { convexTest } from "convex-test";
import { Webhook } from "standardwebhooks";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { GUESSED } from "../../convex/meaning/halfDay";
import { api, internal } from "../../convex/_generated/api";
import schema from "../../convex/schema";

const modules = import.meta.glob("../../convex/**/*.{ts,js}");
const SECRET = `whsec_${btoa("a secret only this test knows!!!")}`;
const [ANA, BEN, CARA] = ["+15550000001", "+15550000002", "+15550000003"];
const LINE = "+16280000000";

let photonFull = false;
let calls: string[] = [];
beforeEach(() => {
  // Nothing scheduled is run: the tests read what was asked for.
  vi.useFakeTimers();
  vi.stubEnv("HEDRA_DAILY_CAP_CENTS", "300");
  vi.stubEnv("PHOTON_WEBHOOK_SECRET", SECRET);
  vi.stubEnv("PHOTON_API_KEY", "test");
  vi.stubEnv("PHOTON_PROJECT_ID", "pho_prj_test");
  photonFull = false;
  calls = [];
  // Photon's answers, stubbed: its places cannot be filled for a test.
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
    calls.push(`${init?.method ?? "GET"} ${url.split("pho_prj_test")[1]}`);
    if (/\/platforms\/(whatsapp|imessage)$/.test(url)) return reply({ maxUserAssignments: 25 });
    if (init?.method === "POST") {
      if (photonFull) return reply({ title: "limit" }, 409);
      return reply({ id: `asg-${JSON.parse(String(init.body)).handle}`, assignedPhoneNumber: LINE }, 201);
    }
    return reply({ assignments: photonFull ? Array.from({ length: 25 }, () => ({ handle: "x" })) : [] });
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function setUp() {
  const t = convexTest(schema, modules);
  rateLimiter.register(t);
  workflow.register(t);
  actionRetrier.register(t);
  return t;
}
type T = ReturnType<typeof setUp>;

let count = 0;
// convex-test serves the routes without the app's /api prefix.
function deliver(t: T, from: string, content: object, { id = `msg_${++count}`, age = 0, secret = SECRET, app = "whatsapp" } = {}) {
  const body = JSON.stringify({
    type: "message.received",
    data: {
      object: {
        id,
        platform: app,
        content,
        // Only WhatsApp says the phone number apart.
        sentBy: { handle: from, details: app === "whatsapp" ? { phoneNumber: from } : {} },
        receivedBy: { id: "usr_line" },
        space: { id: `spc_${app === "whatsapp" ? "" : "i"}${from.slice(-1)}` },
      },
    },
  });
  const at = new Date(Date.now() - age * 1000);
  return t.fetch("/photon/webhook", {
    method: "POST",
    body,
    headers: {
      "webhook-id": `evt_${id}`,
      "webhook-timestamp": String(Math.floor(at.getTime() / 1000)),
      "webhook-signature": new Webhook(secret).sign(`evt_${id}`, at, body),
    },
  });
}
const text = (t: T, from: string, words: string, app = "whatsapp") => deliver(t, from, { type: "text", text: words }, { app });

async function join(t: T, handle: string, code?: string, visitor = handle, app: "whatsapp" | "imessage" = "whatsapp") {
  let done = false;
  const asked = t.action(api.photon.join, { app, handle, consent: true, visitor, code }).finally(() => (done = true));
  asked.catch(() => {});
  while (!done) await vi.advanceTimersByTimeAsync(500);
  return (await asked) as { number: string; code: string };
}

// Everything Dūta was asked to say to one phone, oldest first.
async function said(t: T, to: string, app = "whatsapp") {
  const jobs = await t.run((ctx) => ctx.db.system.query("_scheduled_functions").collect());
  return jobs
    .filter((job) => /photon.*:(say|goodbye)$/.test(job.name))
    .map((job) => job.args[0] as { chat: { spaceId: string }; text: string })
    .filter((args) => args.chat.spaceId === `spc_${app === "whatsapp" ? "" : "i"}${to.slice(-1)}`)
    .map((args) => args.text);
}
const jobsNamed = async (t: T, name: RegExp) =>
  (await t.run((ctx) => ctx.db.system.query("_scheduled_functions").collect())).filter((job) => name.test(job.name));
const links = (t: T) => t.run((ctx) => ctx.db.query("chatLinks").collect());
const messages = (t: T) => t.run((ctx) => ctx.db.query("messages").collect());

// Ana (English) and Ben (Spanish), joined under one code.
async function pair(t: T) {
  const { code } = await join(t, ANA);
  await text(t, ANA, `DUTA ${code}`);
  await text(t, ANA, "1");
  await join(t, BEN, code);
  await text(t, BEN, `duta ${code!.toLowerCase()}`);
  await text(t, BEN, "2");
  return code!;
}

test("joining gives a number and a code, and says nothing until that number texts", async () => {
  const t = setUp();
  const joined = await join(t, "+1 (555) 000-0001");
  expect(joined).toMatchObject({ number: LINE });
  expect(joined.code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
  expect((await links(t))[0].phone).toBe(ANA);
  expect(await jobsNamed(t, /say/)).toHaveLength(0);
});

test("without the tick, or with something that is not a number, nothing is registered", async () => {
  const t = setUp();
  await expect(t.action(api.photon.join, { app: "whatsapp", handle: ANA, consent: false, visitor: "v" })).rejects.toThrow(/tick/i);
  await expect(join(t, "555-0001")).rejects.toThrow(/country code/i);
  expect(await links(t)).toHaveLength(0);
});

test("one visitor can register only a few numbers", async () => {
  const t = setUp();
  for (const n of [1, 2, 3]) await join(t, `+1555000010${n}`, undefined, "same");
  await expect(join(t, "+15550000104", undefined, "same")).rejects.toThrow(/too many/i);
});

test("when Photon has no place left, it says so", async () => {
  const t = setUp();
  photonFull = true;
  expect(await join(t, ANA)).toEqual({ full: true });
});

test("the code brings in two people, each asked for their language; a third is refused", async () => {
  const t = setUp();
  const code = await pair(t);
  expect((await said(t, ANA))[0]).toContain("7. हिन्दी");
  expect((await said(t, ANA)).at(-1)).toContain("connected");
  expect((await said(t, BEN)).at(-1)).toContain("conectad");
  const members = await t.run((ctx) => ctx.db.query("members").collect());
  expect(members.map((m) => m.language).sort()).toEqual(["en", "es"]);

  await join(t, CARA, code);
  await text(t, CARA, `DUTA ${code}`);
  expect((await said(t, CARA)).at(-1)).toMatch(/two people/i);
  expect((await links(t)).find((l) => l.phone === CARA)?.roomId).toBeUndefined();
});

test("a code stops working after a day", async () => {
  const t = setUp();
  const { code } = await join(t, ANA);
  vi.advanceTimersByTime(25 * 60 * 60 * 1000);
  await expect(join(t, BEN, code)).rejects.toThrow(/expired/i);
  await text(t, ANA, `DUTA ${code}`);
  expect((await said(t, ANA)).at(-1)).toMatch(/expired/i);
});

test("a text from a joined person goes into the pipeline once, however often it is delivered", async () => {
  const t = setUp();
  await pair(t);
  const same = { type: "text", text: "Delivery is Saturday." };
  await deliver(t, ANA, same, { id: "twice" });
  await deliver(t, ANA, same, { id: "twice" });
  expect(await messages(t)).toMatchObject([{ transcript: "Delivery is Saturday.", sourceLang: "en", channel: "whatsapp" }]);
});

test("a wrong or old signature, or a number nobody registered, does nothing", async () => {
  const t = setUp();
  await pair(t);
  const wrong = `whsec_${btoa("some other secret, also 32 bytes")}`;
  expect((await deliver(t, ANA, { type: "text", text: "hi" }, { secret: wrong })).status).toBe(401);
  expect((await deliver(t, ANA, { type: "text", text: "hi" }, { age: 6 * 60 })).status).toBe(401);
  expect((await deliver(t, "+15550000009", { type: "text", text: "hi" })).status).toBe(200);
  expect(await messages(t)).toHaveLength(0);
  expect(await said(t, "+15550000009")).toHaveLength(0);
});

test("a voice note is fetched in the background", async () => {
  const t = setUp();
  await pair(t);
  await deliver(t, BEN, { type: "voice", attachmentId: "att_1", mimeType: "audio/ogg" });
  expect(await jobsNamed(t, /chatAudio.*hear/)).toHaveLength(1);
});

test("a man's voice note is said in a man's voice, and so is what he types next", async () => {
  const t = setUp();
  await pair(t);
  const linkId = (await links(t)).find((l) => l.phone === BEN)!._id;
  const storageId = await t.run((ctx) => ctx.storage.store(new Blob(["x"])));
  await t.mutation(internal.chat.spoken, { linkId, storageId, key: "k1", voice: "man" });
  await text(t, BEN, "Llego a las 6.");
  for (const { fromId } of await messages(t)) {
    expect(await t.run(async (ctx) => (await ctx.db.get("members", fromId))!.sounds)).toBe("man");
  }
  expect(await messages(t)).toHaveLength(2);
});

test("STOP, in the person's own words, deletes the number and leaves; HELP explains", async () => {
  const t = setUp();
  await pair(t);
  await text(t, BEN, "Ayuda");
  expect((await said(t, BEN)).at(-1)).toContain("PARAR");
  await text(t, BEN, "parar.");
  expect((await links(t)).map((l) => l.phone)).toEqual([ANA]);
  expect((await said(t, BEN)).at(-1)).toContain("Dūta");
  expect(await messages(t)).toHaveLength(0);
});

async function judged(t: T, verdict: "pass" | "fail") {
  await pair(t);
  await text(t, ANA, "We start at 6 am.");
  const [message] = await messages(t);
  await t.run(async (ctx) => {
    await ctx.db.patch("messages", message._id, { verdict });
    const renderId = await ctx.db.insert("renders", {
      messageId: message._id, toId: message.toIds[0], targetLang: "es",
      translation: "Empezamos a las 5.", backTranslation: "We start at 5 am.", costCents: 0,
      deliveredAt: verdict === "pass" ? Date.now() : undefined,
    });
    await ctx.db.insert("checks", { renderId, rule: "times", expected: "06:00", found: "05:00", passed: false, note: "" });
  });
  const before = (await said(t, BEN)).length;
  await t.mutation(internal.chat.report, { messageId: message._id });
  return { before };
}

test("a held message tells only the sender what changed", async () => {
  const t = setUp();
  const { before } = await judged(t, "fail");
  expect((await said(t, ANA)).at(-1)).toBe("Not sent. 06:00 came back as 05:00. Say it again?");
  expect(await said(t, BEN)).toHaveLength(before);
  expect(await jobsNamed(t, /chatAudio.*deliver/)).toHaveLength(0);
});

test("a guessed half of the day is asked about in words", async () => {
  const t = setUp();
  await pair(t);
  await text(t, ANA, "The client visits at 3.");
  const [message] = await messages(t);
  await t.run(async (ctx) => {
    await ctx.db.patch("messages", message._id, { verdict: "fail" });
    const renderId = await ctx.db.insert("renders", {
      messageId: message._id, toId: message.toIds[0], targetLang: "es",
      translation: "El cliente viene a las 15:00.", backTranslation: "The client visits at 15:00.", costCents: 0,
    });
    await ctx.db.insert("checks", { renderId, rule: "times", expected: "none", found: "15:00", passed: false, note: GUESSED });
  });
  await t.mutation(internal.chat.report, { messageId: message._id });
  expect((await said(t, ANA)).at(-1)).toBe("Not sent. You said 3. Morning or afternoon? Send it again with am or pm.");
});

test("a passed message is sent on to the other person", async () => {
  const t = setUp();
  await judged(t, "pass");
  expect(await jobsNamed(t, /chatAudio.*deliver/)).toHaveLength(1);
});

test("a number that has been quiet for a week, or never texted for a day, is deleted", async () => {
  const t = setUp();
  await pair(t);
  await join(t, CARA);
  vi.advanceTimersByTime(25 * 60 * 60 * 1000);
  await t.mutation(internal.chat.sweep, {});
  expect((await links(t)).map((l) => l.phone).sort()).toEqual([ANA, BEN]);
  vi.advanceTimersByTime(7 * 24 * 60 * 60 * 1000);
  await t.mutation(internal.chat.sweep, {});
  expect(await links(t)).toHaveLength(0);
  expect(await jobsNamed(t, /photon.*:release$/)).toHaveLength(3);
});

test("a stranger who enters a registered number learns nothing and changes nothing", async () => {
  const t = setUp();
  await pair(t);
  const state = () =>
    t.run(async (ctx) => ({
      links: await ctx.db.query("chatLinks").collect(),
      // The two people of this pair; a stranger only ever gets a pair of their own.
      languages: (await ctx.db.query("members").take(2)).map((m) => m.language),
    }));
  const before = await state();
  const heard = await said(t, ANA);

  calls = [];
  const known = await join(t, ANA, undefined, "stranger");
  const forKnown = calls;
  expect(await state()).toEqual(before);
  expect(await said(t, ANA)).toEqual(heard);
  calls = [];
  const unknown = await join(t, CARA, undefined, "stranger");
  // The same answer, after the same calls to Photon.
  expect(Object.keys(known)).toEqual(Object.keys(unknown));
  expect(known.number).toBe(unknown.number);
  const registering = (made: string[]) => made.filter((call) => call.includes("/platforms/"));
  expect(registering(forKnown)).toHaveLength(3);
  expect(registering(forKnown)).toEqual(registering(calls));
});

test("when every place is taken, a registered number is told what anyone is told", async () => {
  const t = setUp();
  await pair(t);
  photonFull = true;
  expect(await join(t, ANA, undefined, "stranger")).toEqual({ full: true });
  expect(await join(t, CARA, undefined, "stranger")).toEqual({ full: true });
});

test("over the limit, a person is told once, in their language", async () => {
  const t = setUp();
  await pair(t);
  for (let i = 0; i < 12; i++) await text(t, BEN, `Hola ${i}`);
  const notices = async () => (await said(t, BEN)).filter((line) => line.startsWith("Demasiados mensajes."));
  expect(await notices()).toEqual(["Demasiados mensajes. Este no se envió. Inténtalo de nuevo en un minuto."]);
  // A new minute, and passing it again is told again.
  vi.advanceTimersByTime(61_000);
  for (let i = 0; i < 12; i++) await text(t, BEN, `Otra ${i}`);
  expect(await notices()).toHaveLength(2);
});

test("over the daily limit, the answer says tomorrow", async () => {
  const t = setUp();
  await pair(t);
  for (let i = 0; i < 48; i++) {
    if (i % 6 === 0) vi.advanceTimersByTime(61_000);
    await text(t, ANA, `Hello ${i}`);
  }
  expect((await said(t, ANA)).filter((line) => line === "Too many messages. This one was not sent. Try again tomorrow.")).toHaveLength(1);
});

test("the planted-mistake switch works for one message, then is off", async () => {
  const t = setUp();
  const code = await pair(t);
  await t.mutation(internal.chat.plantNext, { code, plantedSource: "We start at 5 am." });
  await text(t, ANA, "We start at 6 am.");
  await text(t, ANA, "We start at 6 am.");
  expect((await messages(t)).map((m) => [m.transcript, m.planted ?? false])).toEqual([
    ["We start at 6 am.", true],
    ["We start at 6 am.", false],
  ]);
  expect((await t.run((ctx) => ctx.db.query("chatRooms").collect())).filter((r) => r.plant)).toHaveLength(0);
});

test("a send that keeps failing is tried again under the same key, then the sender is told", async () => {
  const t = setUp();
  const sent: { key: string; text: string; space: string }[] = [];
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    const { spaceId, content } = JSON.parse(String(init.body));
    sent.push({ key: new Headers(init.headers).get("Idempotency-Key")!, text: content.text, space: spaceId });
    return new Response("{}", { status: spaceId === "spc_2" ? 503 : 202 });
  });
  await t.action(internal.photon.say, {
    chat: { spaceId: "spc_2", senderId: "usr" }, text: "Hola.", key: "text-r1",
    tell: { chat: { spaceId: "spc_1", senderId: "usr" }, language: "en" },
  });
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  const tries = sent.filter((s) => s.space === "spc_2");
  expect(tries).toHaveLength(3);
  expect(new Set(tries.map((s) => s.key)).size).toBe(1);
  expect(sent.filter((s) => s.space === "spc_1").map((s) => s.text)).toEqual(["Not delivered. Please send it again."]);
});

test("when the other person has left, that is what is said", async () => {
  const t = setUp();
  await pair(t);
  await text(t, BEN, "PARAR");
  await text(t, ANA, "Hello?");
  expect((await said(t, ANA)).at(-1)).toBe("The other person has left, so nothing was sent.");
});

// ---- iMessage, and the two apps together ----
const DEV = "Dev@Example.com";

// Ana in WhatsApp (English), Dev in iMessage by his Apple email (Hindi).
async function across(t: T) {
  const { code } = await join(t, ANA);
  await text(t, ANA, `DUTA ${code}`);
  await text(t, ANA, "1");
  await join(t, DEV, code, DEV, "imessage");
  await text(t, DEV, `DUTA ${code}`, "imessage");
  await text(t, DEV, "7", "imessage");
}
async function passed(t: T) {
  const message = (await messages(t)).at(-1)!;
  await t.run(async (ctx) => {
    await ctx.db.patch("messages", message._id, { verdict: "pass" });
    await ctx.db.insert("renders", {
      messageId: message._id, toId: message.toIds[0], targetLang: "hi", translation: "x", backTranslation: "x", costCents: 0, deliveredAt: Date.now(),
    });
  });
  await t.mutation(internal.chat.report, { messageId: message._id });
}

test("one person in WhatsApp and one in iMessage talk to each other, each message going out through the listener's app", async () => {
  const t = setUp();
  await across(t);
  expect((await said(t, DEV, "imessage")).at(-1)).toContain("जुड़");
  expect((await said(t, ANA)).at(-1)).toContain("connected");
  await text(t, ANA, "We start at 6 am.");
  await passed(t);
  await text(t, DEV, "ठीक है।", "imessage");
  await passed(t);
  expect((await messages(t)).map((m) => m.channel)).toEqual(["whatsapp", "imessage"]);
  const sends = (await jobsNamed(t, /chatAudio.*deliver/)).map((job) => job.args[0] as { app: string; chat: { spaceId: string } });
  expect(sends.map((s) => [s.app, s.chat.spaceId])).toEqual([["imessage", "spc_im"], ["whatsapp", "spc_1"]]);
});

test("the page that made the code sees each person become ready, and nothing else", async () => {
  const t = setUp();
  const { code } = await join(t, ANA);
  const ready = () => t.query(api.chat.progress, { code });
  expect(await ready()).toEqual({ ready: 0 });
  await text(t, ANA, `DUTA ${code}`);
  await text(t, ANA, "1");
  expect(await ready()).toEqual({ ready: 1 });
  await join(t, DEV, code, DEV, "imessage");
  await text(t, DEV, `DUTA ${code}`, "imessage");
  await text(t, DEV, "7", "imessage");
  expect(await ready()).toEqual({ ready: 2 });
  expect(await t.query(api.chat.progress, { code: "NOSUCH" })).toBeNull();
});

test("an Apple email joins iMessage however it is typed, and does not join WhatsApp", async () => {
  const t = setUp();
  await join(t, ` ${DEV} `, undefined, DEV, "imessage");
  expect(await links(t)).toMatchObject([{ app: "imessage", phone: "dev@example.com" }]);
  expect(calls.filter((c) => c.startsWith("POST"))).toEqual(["POST /platforms/imessage/assignments"]);
  await expect(join(t, DEV)).rejects.toThrow(/country code/i);
});

test("the same number in both apps is two places, and leaving one keeps the other", async () => {
  const t = setUp();
  await join(t, ANA);
  await join(t, ANA, undefined, "again", "imessage");
  expect(await links(t)).toHaveLength(2);
  await text(t, ANA, "STOP", "imessage");
  expect((await links(t)).map((l) => l.app ?? "whatsapp")).toEqual(["whatsapp"]);
  expect((await jobsNamed(t, /photon.*:goodbye$/)).map((job) => job.args[0].app)).toEqual(["imessage"]);
});

test("a voice note from iMessage is fetched as one, and a message from an app Dūta is not in does nothing", async () => {
  const t = setUp();
  await across(t);
  await deliver(t, DEV, { type: "voice", attachmentId: "att_9" }, { app: "imessage" });
  expect((await jobsNamed(t, /chatAudio.*hear/)).map((job) => job.args[0].app)).toEqual(["imessage"]);
  const before = await messages(t);
  expect((await deliver(t, ANA, { type: "text", text: "hi" }, { app: "telegram" })).status).toBe(200);
  expect(await messages(t)).toEqual(before);
});
