// @vitest-environment edge-runtime
/// <reference types="vite/client" />
// Who hears a group message. The real pipeline runs; only the models and the
// voice and transcription services are stand-ins.
import actionRetrier from "@convex-dev/action-retrier/test";
import rateLimiter from "@convex-dev/rate-limiter/test";
import workflow from "@convex-dev/workflow/test";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { addressed } from "../../convex/lib/addressed";
import { shownFailure } from "../../convex/groupPosts";
import { api, internal } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import schema from "../../convex/schema";

const modules = import.meta.glob("../../convex/**/*.{ts,js}");
const NAMES: Record<string, string> = { Spanish: "es", Tagalog: "tl", Arabic: "ar", Chinese: "zh", Korean: "ko", Hindi: "hi", English: "en" };

let translations: string[] = [];
let voices = 0;
// What a test makes the stand-in translator do.
let translate = (text: string) => text;
const hour = (text: string) => [...text.matchAll(/(\d+) am/g)].map((m) => ({ value: `0${m[1]}:00`, negated: false }));
const facts = (text: string) => ({
  negations: [], numbers: [], money: [], dates: [], times: /visits at/.test(text) ? [{ value: "15:00", negated: false }] : hour(text), names: [], sentenceCount: 1,
});

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("HEDRA_DAILY_CAP_CENTS", "3000");
  vi.stubEnv("HEDRA_API_KEY", "test");
  vi.stubEnv("ASSEMBLYAI_API_KEY", "test");
  vi.stubEnv("CONVEX_SITE_URL", "https://example.test");
  translations = [];
  voices = 0;
  translate = (text) => text;
  const reply = (body: unknown) => new Response(JSON.stringify(body));
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url.endsWith("/chat/completions")) {
      const [system, asked] = JSON.parse(String(init!.body)).messages.map((m: { content: string }) => m.content);
      const user = /<message>\n([\s\S]*)\n<\/message>/.exec(asked)?.[1] ?? asked;
      const usage = { prompt_tokens: 10, completion_tokens: 10 };
      const say = (value: object) => reply({ choices: [{ message: { content: JSON.stringify(value) } }], usage });
      const into = system.match(/^You translate one spoken message from \w+ into (\w+)\. The listener/);
      if (into) {
        const code = NAMES[into[1]];
        translations.push(code);
        return say({ translation: `<${code}> ${translate(user.split("\n\nYour earlier")[0])}` });
      }
      if (system.startsWith("You write down the facts")) return say({ facts: facts(user) });
      if (system.startsWith("You compare two")) return say({ changes: [] });
      const heard = user.replace(/^<\w+> /, "");
      return say({ backTranslation: heard, backFacts: facts(heard), youForm: "polite" });
    }
    if (url.includes("/models/")) return reply({ job_id: `job_${++voices}` });
    if (url.includes("/jobs/")) return reply({ status: "COMPLETED", cost: 0.01, outputs: [{ url: "https://audio.test/a" }] });
    if (url.startsWith("https://audio.test")) return new Response(new Blob(["sound"], { type: "audio/mpeg" }));
    return reply({});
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
// Two minutes of the clock: enough for the pipeline and the voice backstop, and
// nowhere near what is due in a day. (The workflow's own jobs live in its
// component, so they cannot be counted from here.)
async function run(t: T) {
  for (let i = 0; i < 240; i++) {
    await vi.advanceTimersByTimeAsync(500);
    await t.finishInProgressScheduledFunctions();
  }
}
const secretFor = (name: string) => (name + "-".repeat(43)).slice(0, 43);
const page = { numItems: 50, cursor: null };

// Asha owns it; the rest joined through an open code with no waiting.
async function crew(t: T, others = [["Ravi", "hi"], ["Mei", "zh"], ["Omar", "ar"], ["Rosa", "tl"], ["Min-jun", "ko"], ["Lucia", "es"], ["Ben", "en"]]) {
  const owner = secretFor("Asha");
  await t.mutation(api.groups.create, { name: "Harbour crew", nickname: "Asha", language: "en", secret: owner });
  await t.mutation(api.groups.setPermission, { secret: owner, key: "approval", value: false });
  const code = await t.mutation(api.invites.newCode, { secret: owner });
  const who: Record<string, { secret: string; id: Id<"people"> }> = {};
  const add = async (name: string, language: string) => {
    const secret = secretFor(name);
    await t.mutation(api.invites.join, { code, nickname: name, language, secret });
    who[name] = { secret, id: (await t.query(api.groups.me, { secret }))!.me!.id };
  };
  for (const [name, language] of others) await add(name, language);
  who.Asha = { secret: owner, id: (await t.query(api.groups.me, { secret: owner }))!.me!.id };
  return { who, add };
}

const feed = async (t: T, name: string) => (await t.query(api.groupPosts.feed, { secret: secretFor(name), paginationOpts: page })).page;

async function send(t: T, from: string, text: string, extra: object = {}) {
  vi.advanceTimersByTime(10);
  const result = await t.mutation(api.groupPosts.send, { secret: secretFor(from), text, ...extra });
  await run(t);
  return result;
}

test("each language gets its own checked message, and only the sender sees how each fared", async () => {
  const t = setUp();
  await crew(t);
  await send(t, "Asha", "Work starts at 6 am tomorrow.");
  expect(translations.sort()).toEqual(["ar", "es", "hi", "ko", "tl", "zh"]);
  const [mine] = await feed(t, "Asha");
  expect(mine).toMatchObject({ mine: true, state: "done", private: false });
  expect(mine.lines.map((l) => [l.language, l.state]).sort()).toEqual(
    ["ar", "en", "es", "hi", "ko", "tl", "zh"].map((l) => [l, "delivered"]),
  );
  const [ravi] = await feed(t, "Ravi");
  expect(ravi).toMatchObject({ text: "<hi> Work starts at 6 am tomorrow.", original: "Work starts at 6 am tomorrow.", lines: [] });
  expect(ravi.audioUrl).toBeTruthy();
  // Someone who speaks the sender's language gets it as said, with a voice.
  const [ben] = await feed(t, "Ben");
  expect(ben).toMatchObject({ text: "Work starts at 6 am tomorrow.", original: null });
  expect(ben.audioUrl).toBeTruthy();
  expect(voices).toBe(7);
});

test("500 people in 6 languages make exactly 6 translations and one row", async () => {
  const t = setUp();
  await crew(t, []);
  await t.run(async (ctx) => {
    const group = (await ctx.db.query("groups").first())!;
    const languages = ["es", "tl", "ar", "zh", "ko", "hi"];
    const counts: Record<string, number> = { en: 1 };
    for (let i = 0; i < 499; i++) {
      const language = languages[i % 6];
      counts[language] = (counts[language] ?? 0) + 1;
      await ctx.db.insert("people", {
        groupId: group._id, memberId: group.slots.en, nickname: `P${i}`, nameKey: `p${i}`, language,
        role: "member", status: "active", muted: false, secretHash: `h${i}`, joinedAt: 0,
      });
    }
    await ctx.db.patch("groups", group._id, { counts });
  });
  await send(t, "Asha", "Work starts at 6 am tomorrow.");
  expect(translations).toHaveLength(6);
  expect(await t.run((ctx) => ctx.db.query("feed").collect())).toHaveLength(1);
  const [mine] = await feed(t, "Asha");
  expect(mine.lines.reduce((all, l) => all + l.people, 0)).toBe(499);
  await expect(t.mutation(api.invites.join, { code: "x", nickname: "Q", language: "en", secret: secretFor("Q") })).rejects.toThrow();
});

test("a private message does not exist for anyone not chosen, the owner included", async () => {
  const t = setUp();
  const { who } = await crew(t);
  await t.mutation(api.groups.setAdmin, { secret: who.Asha.secret, personId: who.Rosa.id, on: true });
  const to = { kind: "people" as const, people: [who.Mei.id, who.Omar.id] };
  const { sent } = (await send(t, "Ben", "The client visits at 6 am.", { to })) as { sent: Id<"posts"> };
  expect(translations.sort()).toEqual(["ar", "zh"]);
  expect((await feed(t, "Mei"))[0]).toMatchObject({ private: true, with: ["Omar"] });
  for (const name of ["Asha", "Rosa", "Ravi", "Lucia"]) {
    const secret = who[name].secret;
    expect(await feed(t, name)).toEqual([]);
    await expect(t.mutation(api.groupPosts.send, { secret, text: "What?", replyTo: sent })).rejects.toThrow(/not there/);
    await expect(t.mutation(api.groupPosts.sayAgain, { secret, postId: sent, text: "x" })).rejects.toThrow(/not yours/);
    await expect(t.mutation(api.groupPosts.confirm, { secret, postId: sent, yes: false })).rejects.toThrow(/not yours/);
  }
  // Nothing an admin can read counts it or mentions it.
  const seen = [
    await t.query(api.groups.me, { secret: who.Asha.secret }),
    await t.query(api.groups.activity, { secret: who.Asha.secret, paginationOpts: page }),
  ];
  expect(JSON.stringify(seen)).not.toMatch(/client|visits/);
  expect(await t.query(api.demo.getSession, { demoCode: "" })).toBeNull();

  // A reply goes to the same people; to everyone is a separate choice.
  await send(t, "Mei", "到时见。", { replyTo: sent });
  expect((await feed(t, "Ben")).map((m) => m.text)).toContain("<en> 到时见。");
  expect((await feed(t, "Omar")).map((m) => m.text)).toContain("<ar> 到时见。");
  expect(await feed(t, "Asha")).toEqual([]);
});

test("a new person sees messages from when they joined, not before", async () => {
  const t = setUp();
  const { add } = await crew(t, [["Ravi", "hi"]]);
  await send(t, "Asha", "Before.");
  vi.advanceTimersByTime(10);
  await add("Mei", "zh");
  await send(t, "Asha", "After.");
  expect((await feed(t, "Mei")).map((m) => m.text)).toEqual(["<zh> After."]);
});

test("one held language does not stop the others, and saying it again reaches only that one", async () => {
  const t = setUp();
  await crew(t, [["Ravi", "hi"], ["Min-jun", "ko"], ["Mei", "zh"]]);
  const group = await t.run((ctx) => ctx.db.query("groups").first());
  await t.mutation(internal.groupPosts.plantNext, { groupId: group!._id, language: "ko", source: "Work starts at 5 am." });
  await send(t, "Asha", "Work starts at 6 am.");
  expect(await feed(t, "Min-jun")).toEqual([]);
  expect(await feed(t, "Ravi")).toHaveLength(1);
  const [mine] = await feed(t, "Asha");
  expect(mine).toMatchObject({ state: "failed", planted: "ko" });
  expect(mine.lines.find((l) => l.language === "ko")).toMatchObject({ state: "held", broke: { expected: "06:00", found: "05:00" } });
  expect(mine.lines.filter((l) => l.state === "delivered")).toHaveLength(2);

  translations = [];
  vi.advanceTimersByTime(10);
  await t.mutation(api.groupPosts.sayAgain, { secret: secretFor("Asha"), postId: mine.id, text: "We start at 6 am." });
  await run(t);
  expect(translations).toEqual(["ko"]);
  expect((await feed(t, "Min-jun")).map((m) => m.text)).toEqual(["<ko> We start at 6 am."]);
  expect(await feed(t, "Ravi")).toHaveLength(1);
});

test("the whole cost is checked before anything starts", async () => {
  const t = setUp();
  await crew(t);
  vi.stubEnv("HEDRA_DAILY_CAP_CENTS", "6");
  await expect(t.mutation(api.groupPosts.send, { secret: secretFor("Asha"), text: "x".repeat(200) })).rejects.toThrow(/not enough for 7 languages/);
  expect(await t.run((ctx) => ctx.db.query("messages").collect())).toEqual([]);
});

test("who may speak to whom", async () => {
  const t = setUp();
  const { who } = await crew(t);
  const secret = who.Omar.secret;
  await expect(t.mutation(api.groupPosts.send, { secret, text: "Hello." })).rejects.toThrow(/not allowed/);
  await t.mutation(api.groups.setPermission, { secret: who.Asha.secret, key: "messageChosen", value: "admins" });
  const toRavi = { kind: "people" as const, people: [who.Ravi.id] };
  await expect(t.mutation(api.groupPosts.send, { secret, text: "Hello.", to: toRavi })).rejects.toThrow(/not allowed/);
  // An admin's message can still be answered privately.
  const { sent } = (await send(t, "Asha", "Are you there?")) as { sent: Id<"posts"> };
  const toAsha = { kind: "people" as const, people: [who.Asha.id] };
  await send(t, "Omar", "Yes.", { replyTo: sent, to: toAsha });
  await expect(t.mutation(api.groupPosts.send, { secret, text: "Psst.", replyTo: sent, to: toRavi })).rejects.toThrow(/not allowed/);
  await t.mutation(api.groups.mute, { secret: who.Asha.secret, personId: who.Omar.id, on: true });
  await expect(t.mutation(api.groupPosts.send, { secret, text: "Yes.", replyTo: sent, to: toAsha })).rejects.toThrow(/muted/);
});

test("names are matched in code, and a doubtful one is never everyone", () => {
  const people = ["Ravi", "Mei", "Min-jun", "Min-ho", "Rosa", "Ana Maria"].map((nickname) => ({ id: nickname, nickname }));
  const names = (text: string) => {
    const found = addressed(text, people);
    return found.kind === "everyone" ? "everyone" : found.kind === "confirm" ? found.people.map((p) => p.id).join("+") : found.why;
  };
  expect(names("Tell Ravi the meeting is at 6.")).toBe("Ravi");
  expect(names("Please tell Ravi and Mei to come.")).toBe("Ravi+Mei");
  expect(names("Ravi, the meeting is at 6.")).toBe("Ravi");
  expect(names("Dile a Rosa que venga.")).toBe("Rosa");
  expect(names("Sabihin mo kay Ana Maria na dumating na.")).toBe("Ana Maria");
  expect(names("告诉Mei六点开会。")).toBe("Mei");
  expect(names("Ravi에게 6시에 온다고 전해.")).toBe("Ravi");
  expect(names("Rosa को बताओ कि मीटिंग 6 बजे है।")).toBe("Rosa");
  expect(names("Tell Min the gate is open.")).toBe("two");
  expect(names("Tell Raul the gate is open.")).toBe("unknown");
  expect(names("Tell him the gate is open.")).toBe("unclear");
  expect(names("Tell everyone the gate is open.")).toBe("everyone");
  expect(names("The gate is open. Ravi has the key.")).toBe("everyone");
  expect(names("Yes, the gate is open.")).toBe("everyone");
});

test("a message that may be private is never sent to everyone without asking", () => {
  const people = ["Ravi", "Mei", "Omar", "Rosa"].map((nickname) => ({ id: nickname, nickname }));
  const kind = (text: string) => {
    const found = addressed(text, people);
    return found.kind === "confirm" ? found.people.map((p) => p.id).join("+") : found.kind;
  };
  for (const text of [
    "Hey Ravi, the client visits at 3.",
    "This is only for Ravi: the client visits at 3.",
    "Can you tell Ravi the client visits at 3?",
    "Only Ravi: the client visits at 3.",
    "Let Ravi know the client visits at 3.",
    "Oye Ravi, el cliente viene a las 3.",
  ]) expect([text, kind(text)]).toEqual([text, "Ravi"]);
  for (const text of [
    "Hi Ravi the client visits at 3",
    "Ravi the client visits at 3, keep it between us",
    "The client visits at 3. Keep this between us.",
    "Don't tell Omar, but the client visits at 3.",
    "El cliente viene a las 3, no le digas a Omar.",
  ]) expect([text, kind(text)]).toEqual([text, "ask"]);
  for (const text of [
    "Omar is at the east gate.",
    "Only six people are coming.",
    "To finish early, we start at 6.",
    "Thank you Rosa for the lunch.",
    "Hello everyone, work starts at 6 am.",
    "Just start at 6.",
  ]) expect([text, kind(text)]).toEqual([text, "everyone"]);
});

test("a word that only looks private is not asked about", () => {
  const people = [{ id: "Ravi", nickname: "Ravi" }];
  for (const text of [
    "تعال سريعًا إلى البوابة",
    "게이트 비밀번호는 1234입니다",
    "गुप्ता जी आ गए हैं",
    "Don't let anyone in without a helmet.",
    "Don't show up late.",
  ]) expect([text, addressed(text, people).kind]).toEqual([text, "everyone"]);
  for (const text of ["هذا سري", "이건 비밀이야", "यह बात गुप्त रखना", "Don't let Omar know.", "Do not show this to anyone."]) {
    expect([text, addressed(text, people).kind]).toEqual([text, "ask"]);
  }
});

test("a code made by someone else never opens a person's older private messages", async () => {
  const t = setUp();
  const { who } = await crew(t);
  const to = { kind: "people" as const, people: [who.Mei.id] };
  const { sent } = (await send(t, "Ben", "The client visits at 6 am.", { to })) as { sent: Id<"posts"> };
  await send(t, "Asha", "We start at 7 am.", { confirmed: true });
  await t.mutation(api.groupPosts.send, { secret: who.Mei.secret, text: "好", replyTo: sent });
  await run(t);
  const move = async (by: string, name: string, secret: string) => {
    const code = await t.mutation(api.invites.personalCode, { secret: by, personId: who[name].id });
    await t.mutation(api.invites.join, { code, nickname: "x", language: "en", secret });
    return (await t.query(api.groupPosts.feed, { secret, paginationOpts: page })).page;
  };

  // The owner makes a code for Mei and uses it: nothing private from before.
  vi.setSystemTime(Date.now() + 1000);
  const taken = secretFor("taken-by-owner");
  const seen = await move(who.Asha.secret, "Mei", taken);
  expect(seen.map((m) => m.private)).toEqual([false]);
  await expect(t.mutation(api.groupPosts.send, { secret: taken, text: "x", replyTo: sent })).rejects.toThrow(/not there/);
  // And everyone who can see the list sees that Mei has a new browser.
  const list = await t.query(api.groups.people, { secret: who.Rosa.secret, paginationOpts: page });
  expect(list.page.filter((p) => p.movedAt !== null).map((p) => p.nickname)).toEqual(["Mei"]);

  // A code someone makes for themselves keeps what is theirs.
  const own = await move(who.Ben.secret, "Ben", secretFor("ben-second-phone")).catch((e) => String(e));
  expect(own).toMatch(/allowed/);
  await t.mutation(api.groups.setAdmin, { secret: who.Asha.secret, personId: who.Ben.id, on: true });
  const kept = await move(who.Ben.secret, "Ben", secretFor("ben-second-phone"));
  expect(kept.some((m) => m.private)).toBe(true);
});

test("a doubtful name sends nothing until the sender chooses", async () => {
  const t = setUp();
  const { who } = await crew(t, [["Ravi", "hi"], ["Min-jun", "ko"], ["Min-ho", "ko"]]);
  const secret = who.Asha.secret;
  for (const text of ["Tell Min the gate is open.", "Tell Raul the gate is open.", "Tell him the gate is open."]) {
    expect(await t.mutation(api.groupPosts.send, { secret, text })).toHaveProperty("ask");
  }
  expect(await t.mutation(api.groupPosts.send, { secret, text: "Tell Ravi the gate is open." })).toEqual({
    confirm: [{ id: who.Ravi.id, nickname: "Ravi" }],
  });
  await run(t);
  expect(await t.run((ctx) => ctx.db.query("messages").collect())).toEqual([]);
});

// A recording, transcribed as `words`.
async function speak(t: T, from: string, words: string) {
  vi.advanceTimersByTime(10);
  const storageId = await t.run((ctx) => ctx.storage.store(new Blob(["sound"], { type: "audio/webm" })));
  const postId = await t.mutation(api.groupPosts.sendAudio, { secret: secretFor(from), storageId });
  let token: string | undefined;
  let messageId: Id<"messages"> | undefined;
  for (let i = 0; !token && i < 50; i++) {
    await vi.advanceTimersByTimeAsync(10);
    await t.finishInProgressScheduledFunctions();
    const message = await t.run((ctx) => ctx.db.query("messages").order("desc").first());
    token = message?.transcribeToken;
    messageId = message?._id;
  }
  await t.mutation(internal.assemblyai.finish, { messageId: messageId!, token: token!, text: words });
  await run(t);
  return postId;
}

test("a spoken name is offered back first, and only then sent", async () => {
  const t = setUp();
  const { who } = await crew(t, [["Ravi", "hi"], ["Mei", "zh"]]);
  const postId = await speak(t, "Asha", "Tell Ravi the meeting is at 6 am.");
  expect(translations).toEqual([]);
  expect((await feed(t, "Asha"))[0]).toMatchObject({ state: "confirm", heard: { why: "confirm", people: [{ nickname: "Ravi" }] } });
  expect(await feed(t, "Ravi")).toEqual([]);
  await t.mutation(api.groupPosts.confirm, { secret: who.Asha.secret, postId, yes: true });
  await run(t);
  expect(translations).toEqual(["hi"]);
  expect(await feed(t, "Ravi")).toHaveLength(1);
  expect(await feed(t, "Mei")).toEqual([]);
});

test("a spoken message with no name goes to everyone", async () => {
  const t = setUp();
  await crew(t, [["Ravi", "hi"], ["Mei", "zh"]]);
  await speak(t, "Asha", "The gate is open.");
  expect(translations.sort()).toEqual(["hi", "zh"]);
  expect(await feed(t, "Mei")).toHaveLength(1);
  expect(await feed(t, "Asha")).toHaveLength(1);
});

test("files go after a day and words after seven", async () => {
  const t = setUp();
  await crew(t, [["Ravi", "hi"]]);
  await send(t, "Asha", "Hello.");
  const DAY = 24 * 60 * 60 * 1000;
  vi.advanceTimersByTime(DAY + 1000);
  await t.mutation(internal.groupCleanup.old, {});
  expect((await feed(t, "Ravi"))[0]).toMatchObject({ audioUrl: null, text: "<hi> Hello." });
  vi.advanceTimersByTime(7 * DAY);
  await t.mutation(internal.groupCleanup.old, {});
  await run(t);
  for (const table of ["posts", "messages", "renders", "checks", "feed", "voiceDrafts"] as const) {
    expect([table, await t.run((ctx) => ctx.db.query(table).collect())]).toEqual([table, []]);
  }
});

test("a deleted group leaves nothing behind", async () => {
  const t = setUp();
  await crew(t, [["Ravi", "hi"]]);
  await send(t, "Asha", "Hello.");
  await t.mutation(api.groups.deleteGroup, { secret: secretFor("Asha") });
  await run(t);
  for (const table of ["groups", "spaces", "members", "people", "invites", "activity", "posts", "messages", "renders", "feed", "groupPlants"] as const) {
    expect([table, await t.run((ctx) => ctx.db.query(table).collect())]).toEqual([table, []]);
  }
});

test("the sender is shown the failure that names both sides", () => {
  const checks = [
    { rule: "numbers", passed: false, expected: "none", found: "5" },
    { rule: "times", passed: false, expected: "06:00", found: "05:00" },
  ];
  expect(shownFailure(checks)?.rule).toBe("times");
  expect(shownFailure(checks.slice(0, 1))?.rule).toBe("numbers");
});

test("a sample group is deleted seven days after its last message, and no other group", async () => {
  const t = setUp();
  await crew(t, [["Ravi", "hi"]]);
  const secrets = Array.from({ length: 7 }, (_, i) => secretFor(`sample-${i}`));
  await t.mutation(api.groups.createSample, { secrets });
  const names = async () => (await t.run((ctx) => ctx.db.query("groups").collect())).map((g) => g.name);
  const sweep = async (days: number) => {
    vi.setSystemTime(Date.now() + days * 86_400_000);
    await t.mutation(internal.groupCleanup.samples, {});
    await run(t);
  };
  await sweep(6);
  await t.mutation(api.groupPosts.send, { secret: secrets[0], text: "Hello.", confirmed: true });
  await run(t);
  await sweep(2);
  expect(await names()).toContain("Harbour site crew");
  expect((await names()).length).toBe(2);
  await sweep(6);
  expect((await names()).length).toBe(1);
  expect(await names()).not.toContain("Harbour site crew");
});

test("a guessed time is asked about, and a tap sends it again to that language only", async () => {
  translate = (text) => text.replace("at 3.", "at 15:00.");
  const t = setUp();
  await crew(t, [["Lucia", "es"], ["Ben", "en"]]);
  await send(t, "Asha", "The client visits at 3.");
  const [held] = await feed(t, "Asha");
  expect(held.half).toEqual({ said: "3", am: "The client visits at 3 am.", pm: "The client visits at 3 pm." });
  expect(await feed(t, "Lucia")).toEqual([]);
  vi.advanceTimersByTime(10);
  await t.mutation(api.groupPosts.sayAgain, { secret: secretFor("Asha"), postId: held.id, text: held.half!.pm });
  await run(t);
  const [again] = await feed(t, "Asha");
  expect(again).toMatchObject({ state: "done", again: ["es"], half: null });
  expect((await feed(t, "Lucia"))[0].text).toBe("<es> The client visits at 3 pm.");
  expect((await feed(t, "Ben")).length).toBe(1);
});

test("the sender sees what each language heard, and nobody else sees the lines", async () => {
  const t = setUp();
  await crew(t);
  await send(t, "Asha", "We start at 6 am.", { confirmed: true });
  const [mine] = await feed(t, "Asha");
  const spanish = mine.lines.find((l) => l.language === "es")!;
  expect(spanish).toMatchObject({ state: "delivered", text: "<es> We start at 6 am.", back: "We start at 6 am." });
  expect((await feed(t, "Rosa"))[0].lines).toEqual([]);
});

test("one language can be spoiled on purpose, only in the group to try alone", async () => {
  const t = setUp();
  const { who } = await crew(t);
  await expect(t.mutation(api.groupPosts.sendSpoiled, { secret: who.Asha.secret })).rejects.toThrow(/allowed/);
  const names = ["s0", "s1", "s2", "s3", "s4", "s5", "s6"];
  await t.mutation(api.groups.createSample, { secrets: names.map(secretFor) });
  await t.mutation(api.groupPosts.sendSpoiled, { secret: secretFor("s0") });
  await run(t);
  const [mine] = await feed(t, "s0");
  expect(mine.planted).toBe("ko");
  expect(mine.lines.filter((l) => l.state !== "delivered").map((l) => l.language)).toEqual(["ko"]);
  expect(await feed(t, "s5")).toEqual([]);
  // The next message is not touched.
  await t.mutation(api.groupPosts.send, { secret: secretFor("s0"), text: "We start at 7 am.", confirmed: true });
  await run(t);
  expect((await feed(t, "s5")).length).toBe(1);
});
