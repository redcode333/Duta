// @vitest-environment edge-runtime
/// <reference types="vite/client" />
// The guided demo for a group. The saved run here is invented, to test how one
// is shown; the real one is in showSaved.json.
import actionRetrier from "@convex-dev/action-retrier/test";
import rateLimiter from "@convex-dev/rate-limiter/test";
import workflow from "@convex-dev/workflow/test";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api } from "../../convex/_generated/api";
import schema from "../../convex/schema";
import { CREW } from "../../convex/show";

const { invented } = vi.hoisted(() => {
  const line = (delivered: boolean) => ({ translation: "x", back: "y", delivered, failed: delivered ? [] : [{ rule: "numbers", expected: "15, not 50", found: "50, not 15" }] });
  const run = (broken?: string) => Object.fromEntries(["es", "tl", "ar", "zh", "ko", "hi"].map((l) => [l, line(l !== broken)]));
  return { invented: { all: { said: "Delivery is Saturday, not Friday.", at: "2026-12-25", languages: run() }, break: { said: "Bring fifteen boxes, not fifty.", at: "2026-12-25", languages: run("ko") } } };
});
vi.mock("../../convex/lib/showSaved.json", () => ({ default: invented }));

const modules = import.meta.glob("../../convex/**/*.{ts,js}");
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });

const secretFor = (name: string) => (name + "-".repeat(43)).slice(0, 43);
const PAGE = { numItems: 20, cursor: null };

async function setUp(cents: string) {
  vi.stubEnv("HEDRA_DAILY_CAP_CENTS", cents);
  const t = convexTest(schema, modules);
  rateLimiter.register(t);
  workflow.register(t);
  actionRetrier.register(t);
  const secrets = ["asha", "rosa", "omar", "mei", "ravi", "minjun", "lucia"].map(secretFor);
  await t.mutation(api.groups.createSample, { secrets });
  const feed = async (secret: string) => (await t.query(api.groupPosts.feed, { secret, paginationOpts: PAGE })).page;
  return { t, secrets, feed, tell: (step: "all" | "break", secret = secrets[0]) => t.mutation(api.show.tell, { secret, step }) };
}

test("with budget it is a real message, and only the second has a mistake planted", async () => {
  const { feed, secrets, tell } = await setUp("300");
  await tell("all");
  await tell("break");
  const [second, first] = await feed(secrets[0]);
  expect(first).toMatchObject({ text: CREW.all.text, state: "sending", planted: null, recordedOn: null });
  expect(second).toMatchObject({ text: CREW.break.text, state: "sending", planted: "ko", recordedOn: null });
});

test("without budget the saved run reaches every phone but the held one, with its date", async () => {
  const { t, feed, secrets, tell } = await setUp("1");
  await tell("break");
  const [mine] = await feed(secrets[0]);
  expect(mine).toMatchObject({ state: "failed", recordedOn: "2026-12-25" });
  expect(mine.lines.filter((l) => l.state === "delivered")).toHaveLength(5);
  expect(mine.lines.find((l) => l.language === "ko")).toMatchObject({ state: "held", broke: { expected: "15, not 50", found: "50, not 15" }, text: null });
  expect(await feed(secrets[1])).toHaveLength(1);
  expect(await feed(secrets[5])).toEqual([]);
  // No planted mistake is left behind for the next real message.
  expect(await t.run((ctx) => ctx.db.query("groupPlants").collect())).toEqual([]);
});

test("a phone that scans the code joins at once and is part of the next message", async () => {
  const { t, secrets, feed, tell } = await setUp("300");
  const invite = (await t.query(api.invites.current, { secret: secrets[0] }))!;
  const guest = secretFor("kofi");
  expect(await t.mutation(api.invites.join, { code: invite.code, nickname: "Kofi", language: "fr", secret: guest })).toEqual({ waiting: false });
  await tell("all");
  const [mine] = await feed(secrets[0]);
  expect(mine.lines.map((l) => l.language)).toContain("fr");
});

test("only the person who opened the demo may run it, and only in a demo group", async () => {
  const { t, secrets, tell } = await setUp("300");
  await expect(tell("all", secrets[1])).rejects.toThrow(/not allowed/i);
  const own = secretFor("own");
  await t.mutation(api.groups.create, { name: "Real crew", nickname: "Ben", language: "en", secret: own });
  await expect(tell("all", own)).rejects.toThrow(/not allowed/i);
});
