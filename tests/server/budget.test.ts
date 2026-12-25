// @vitest-environment edge-runtime
/// <reference types="vite/client" />
// The daily cap holds the most a call can cost, then gets back what was not
// spent. Spending must never pass it.
import rateLimiter from "@convex-dev/rate-limiter/test";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { internal } from "../../convex/_generated/api";
import { finalCharge, HttpError, notCharged, requireBudget, untilThrough } from "../../convex/limits";
import { chatCeilingCents, priceCents } from "../../convex/lib/models";
import schema from "../../convex/schema";

const modules = import.meta.glob("../../convex/**/*.{ts,js}");
const DAY = 86_400_000;

function setUp() {
  const t = convexTest(schema, modules);
  rateLimiter.register(t);
  const reserve = (cents: number) => t.mutation(internal.limits.reserve, { cents });
  const settle = (held: { cents: number; window: number }, actualCents: number) =>
    t.mutation(internal.limits.settle, { held, actualCents });
  const left = () => t.query(internal.limits.left, {});
  return { t, reserve, settle, left };
}

describe("the daily Hedra cap", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubEnv("HEDRA_DAILY_CAP_CENTS", "10");
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  test("returns the part of a reservation that was not spent", async () => {
    const { reserve, settle, left } = setUp();
    const held = await reserve(3);
    expect(await left()).toBeCloseTo(7);
    await settle(held, 0.5);
    expect(await left()).toBeCloseTo(9.5);
  });

  test("returns all of it for a call that was not charged", async () => {
    const { reserve, settle, left } = setUp();
    await settle(await reserve(3), 0);
    expect(await left()).toBeCloseTo(10);
  });

  test("never lets spending pass the cap", async () => {
    const { reserve, settle } = setUp();
    let spent = 0;
    for (let i = 0; i < 50; i++) {
      const held = await reserve(3).catch(() => null);
      if (!held) break;
      await settle(held, 3);
      spent += 3;
    }
    expect(spent).toBe(9);
  });

  test("counts a charge above the reservation", async () => {
    const { reserve, settle, left } = setUp();
    await settle(await reserve(3), 4);
    expect(await left()).toBeCloseTo(6);
  });

  test("does not give yesterday's money back to today", async () => {
    const { reserve, settle, left } = setUp();
    const yesterday = await reserve(8);
    vi.advanceTimersByTime(DAY);
    await reserve(6);
    await settle(yesterday, 1);
    expect(await left()).toBeCloseTo(4);
  });

  test("a send need not read the counter that every paid call changes", async () => {
    vi.stubEnv("HEDRA_DAILY_CAP_CENTS", "300");
    const { t, reserve, settle, left } = setUp();
    const floor = () => t.run((ctx) => ctx.db.query("budgetFloor").unique());
    await settle(await reserve(1), 0.4);
    const before = await floor();
    // Six messages at once: many small holds, each given back in part.
    const holds = [];
    for (let i = 0; i < 8; i++) holds.push(await reserve(1));
    for (const held of holds) await settle(held, 0.1);
    expect(await floor()).toEqual(before);
    expect(before!.cents).toBeLessThanOrEqual(await left());
    expect(before!.cents).toBeGreaterThan(250);
  });

  test("never says more is left than there is, and is exact near the end", async () => {
    vi.stubEnv("HEDRA_DAILY_CAP_CENTS", "60");
    const { t, reserve, settle, left } = setUp();
    const enough = (cents: number) => t.run((ctx) => requireBudget(ctx, cents).then(() => true, () => false));
    for (let i = 0; i < 40; i++) {
      const held = await reserve(3).catch(() => null);
      if (held) await settle(held, i % 3);
      const now = await left();
      expect((await t.run((ctx) => ctx.db.query("budgetFloor").unique()))!.cents).toBeLessThanOrEqual(now);
      for (const cents of [1, 5, 20]) expect(await enough(cents)).toBe(now >= cents);
    }
    // A lowered cap counts at once.
    vi.stubEnv("HEDRA_DAILY_CAP_CENTS", "4");
    expect(await enough(5)).toBe(false);
  });

  test("settles a voice job once, however often its end is reported", async () => {
    const { t, reserve, left } = setUp();
    const held = await reserve(5);
    const draftId = await t.run(async (ctx) => {
      const spaceId = await ctx.db.insert("spaces", { kind: "family", name: "f", channel: "web", dailyVideoBudget: 0 });
      const toId = await ctx.db.insert("members", {
        spaceId, name: "Rosa", language: "es", role: "adult", mixedLanguages: false, city: "x", country: "y", voiceConsent: false,
      });
      const messageId = await ctx.db.insert("messages", {
        spaceId, fromId: toId, toIds: [toId], transcript: "Hi.", sourceLang: "en", stage: "received", verdict: "pending", wantsVideo: false,
      });
      return ctx.db.insert("voiceDrafts", {
        messageId, toId, targetLang: "es", translation: "Hola.", state: "discarded", costCents: 0, held,
      });
    });
    const report = () => t.mutation(internal.voice.finished, { draftId, costCents: 1, chargedCents: 1 });
    await report();
    await report();
    expect(await left()).toBeCloseTo(9);
  });
});

describe("a change of the counter that lost the race", () => {
  const lost = () => new Error('{"code":"OptimisticConcurrencyControlFailure","message":"Documents changed"}');
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  test("is made again until it goes through", async () => {
    const change = vi.fn(async () => "done").mockRejectedValueOnce(lost()).mockRejectedValueOnce(lost());
    const result = untilThrough(change);
    await vi.runAllTimersAsync();
    expect(await result).toBe("done");
    expect(change).toHaveBeenCalledTimes(3);
  });

  test("but a refusal is final, and it does not try for ever", async () => {
    const refused = vi.fn(async () => { throw new Error("Today's spending cap is used up."); });
    await expect(untilThrough(refused)).rejects.toThrow(/cap/);
    expect(refused).toHaveBeenCalledTimes(1);
    const never = vi.fn(async () => { throw lost(); });
    const result = expect(untilThrough(never)).rejects.toThrow(/Optimistic/);
    await vi.runAllTimersAsync();
    await result;
    expect(never).toHaveBeenCalledTimes(8);
  });
});

describe("what Hedra charged", () => {
  test("a refused call was not charged, an unanswered one may have been", () => {
    expect(notCharged(new HttpError(400, "bad"))).toBe(true);
    expect(notCharged(new HttpError(429, "busy"))).toBe(true);
    expect(notCharged(new HttpError(500, "broke"))).toBe(false);
    expect(notCharged(new Error("timed out"))).toBe(false);
  });

  test.each([
    [{ status: "COMPLETED", cost: 0.02 }, 2],
    [{ status: "FAILED", cost: 0 }, 0],
    [{ status: "FAILED" }, 0],
    [{ status: "COMPLETED" }, undefined],
    [{ status: "IN_PROGRESS", cost: 0.02 }, undefined],
  ])("a voice job %j", (job, cents) => {
    expect(finalCharge(job)).toBe(cents);
  });

  test("the text ceiling holds even where a character is several tokens", () => {
    const hindi = "नमस्ते".repeat(500);
    const bytes = new TextEncoder().encode(hindi).length;
    expect(chatCeilingCents("glm-5.3-flash", [{ content: hindi }], 3000)).toBeGreaterThanOrEqual(
      priceCents("glm-5.3-flash", bytes, 3000),
    );
  });
});
