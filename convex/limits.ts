// Spending limits, checked before anything that costs money.
import { calculateRateLimit, DAY, HOUR, MINUTE, RateLimiter } from "@convex-dev/rate-limiter";
import { ConvexError, v, type Infer } from "convex/values";
import { components, internal } from "./_generated/api";
import { internalMutation, internalQuery, type ActionCtx, type MutationCtx, type QueryCtx } from "./_generated/server";

const limiter = new RateLimiter(components.rateLimiter, {
  sessionMessages: { kind: "fixed window", rate: 10, period: MINUTE },
  // The demo has no accounts, so these hold for everyone together.
  // Spread over a few rows: messages sent at one instant must not wait on one.
  allMessages: { kind: "fixed window", rate: 30, period: MINUTE, shards: 3 },
  newSessions: { kind: "fixed window", rate: 200, period: HOUR },
  sessionUploads: { kind: "fixed window", rate: 20, period: MINUTE },
  // Play and pause on the other phone, which a copy of its screen follows.
  sessionPlays: { kind: "fixed window", rate: 40, period: MINUTE },
  // Registering a number costs one of a few places. The visitor is only what
  // their browser says, so the hourly total is what really holds.
  visitorRegistrations: { kind: "fixed window", rate: 3, period: DAY },
  allRegistrations: { kind: "fixed window", rate: 10, period: HOUR },
  phoneMessages: { kind: "fixed window", rate: 8, period: MINUTE },
  phoneDaily: { kind: "fixed window", rate: 40, period: DAY },
  // Groups have no accounts either. A whole crew may scan one poster at once.
  newGroups: { kind: "fixed window", rate: 60, period: HOUR },
  groupJoins: { kind: "fixed window", rate: 600, period: HOUR },
});

// AssemblyAI does not say what a transcript cost, so each recording is charged
// this much against the cap.
export const TRANSCRIPTION_CENTS = 3;

export async function takeRegistration(ctx: MutationCtx, visitor: string) {
  const { ok } = await limiter.limit(ctx, "visitorRegistrations", { key: visitor });
  if (!ok || !(await limiter.limit(ctx, "allRegistrations")).ok) {
    throw new ConvexError("Too many numbers registered. Please try again later.");
  }
}

// What one phone number may send. null while under it; over it, which limit was
// passed and when it lifts.
export async function takePhoneSlot(ctx: MutationCtx, linkId: string) {
  const minute = await limiter.limit(ctx, "phoneMessages", { key: linkId });
  if (!minute.ok) return { wait: "minute" as const, retryAfter: minute.retryAfter };
  const day = await limiter.limit(ctx, "phoneDaily", { key: linkId });
  return day.ok ? null : { wait: "day" as const, retryAfter: day.retryAfter };
}

// At most 10 new messages a minute for one demo session.
export async function takeMessageSlot(ctx: MutationCtx, sessionKey: string) {
  const { ok } = await limiter.limit(ctx, "sessionMessages", { key: sessionKey });
  const all = ok && (await limiter.limit(ctx, "allMessages")).ok;
  if (!all) throw new ConvexError("Too many messages. Please wait a minute.");
}

export const takePlaySlot = async (ctx: MutationCtx, demoCode: string) =>
  (await limiter.limit(ctx, "sessionPlays", { key: demoCode })).ok;

export async function takeGroupSlot(ctx: MutationCtx) {
  if (!(await limiter.limit(ctx, "newGroups")).ok) {
    throw new ConvexError("Too many new groups just now. Please try again in a while.");
  }
}

export async function takeJoinSlot(ctx: MutationCtx, groupId: string) {
  if (!(await limiter.limit(ctx, "groupJoins", { key: groupId })).ok) {
    throw new ConvexError("Too many people are joining at once. Please try again in a few minutes.");
  }
}

export async function takeSessionSlot(ctx: MutationCtx) {
  if (!(await limiter.limit(ctx, "newSessions")).ok) {
    throw new ConvexError("The demo is busy. Please try again in a while.");
  }
}

export async function takeUploadSlot(ctx: MutationCtx, sessionKey: string) {
  const { ok } = await limiter.limit(ctx, "sessionUploads", { key: sessionKey });
  if (!ok) throw new ConvexError("Too many recordings. Please wait a minute.");
}

const SPENT = "Today's demo budget is used up. Please come back tomorrow.";

// A message is not started if the cap has too little left to check and voice it.
export async function requireBudget(ctx: MutationCtx, cents = 5) {
  if (!(await hasBudget(ctx, cents))) throw new ConvexError(SPENT);
}

// Every paid call changes the counter twice. A send that read it too would be
// run again each time, until Convex gave up on it. So a send reads the floor,
// which seldom changes, and the counter itself only when the floor is too low.
export async function hasBudget(ctx: MutationCtx, cents: number) {
  const floor = await ctx.db.query("budgetFloor").unique();
  if (floor && Math.min(floor.cents, dailyCents().rate) >= cents) return true;
  return (await today(ctx)).value >= cents;
}

// Kept in the same transaction as every change of the counter, so there is
// always at least this much left. It only moves when the counter has moved far.
const FLOOR_GAP = 10;
async function keepFloor(ctx: MutationCtx, left: number) {
  const floor = await ctx.db.query("budgetFloor").unique();
  if (floor && left >= floor.cents && left <= floor.cents + 2 * FLOOR_GAP) return;
  const cents = Math.max(0, left - FLOOR_GAP);
  if (!floor) await ctx.db.insert("budgetFloor", { cents });
  else if (floor.cents !== cents) await ctx.db.patch("budgetFloor", floor._id, { cents });
}

// Gemini and Groq are counted in calls a day, each with its own limit.
const PROVIDER_CALLS = {
  gemini: { env: "GEMINI_DAILY_CAP_CALLS", calls: 100 },
  groq: { env: "GROQ_DAILY_CAP_CALLS", calls: 300 },
};

// false when today's calls to that provider are used up. A cap of 0 turns the
// provider off.
export async function takeCall(ctx: ActionCtx, provider: keyof typeof PROVIDER_CALLS): Promise<boolean> {
  const { env, calls } = PROVIDER_CALLS[provider];
  if (process.env[env] === "0") return false;
  const { ok } = await limiter.limit(ctx, `${provider}DailyCalls`, {
    config: { kind: "fixed window", rate: Number(process.env[env]) || calls, period: DAY },
  });
  return ok;
}

// The daily Hedra cap. The most a call can cost is held before it is made, so
// spending can never pass the cap, and what was not spent is returned after.
const HEDRA = "hedraDailyCents";

// Videos cost far more than text and voice, so they also have a cap of their own
// inside the main one. They can never use up what the messages need.
const VIDEO = "hedraVideoDailyCents";
const VIDEO_CAP_CENTS = 120;

const videoCap = () => Number(process.env.HEDRA_VIDEO_DAILY_CAP_CENTS || VIDEO_CAP_CENTS);
const videoCents = () => ({ kind: "fixed window" as const, rate: videoCap(), period: DAY });

function dailyCents() {
  const cap = Number(process.env.HEDRA_DAILY_CAP_CENTS);
  if (!(cap > 0)) throw new Error("HEDRA_DAILY_CAP_CENTS is not set");
  return { kind: "fixed window" as const, rate: cap, period: DAY };
}

// When the current day's window began, and what is left of it.
async function today(ctx: QueryCtx, name = HEDRA, config = dailyCents()) {
  const stored = await limiter.getValue(ctx, name, { config });
  const now = calculateRateLimit(stored, config);
  return { config, window: now.ts, value: now.value };
}

// videoWindow is set when the money is also held against the video cap.
export const held = v.object({ cents: v.number(), window: v.number(), videoWindow: v.optional(v.number()) });
export type Held = Infer<typeof held>;

export const reserve = internalMutation({
  args: { cents: v.number() },
  handler: async (ctx, { cents }): Promise<Held> => {
    const { ok } = await limiter.limit(ctx, HEDRA, { count: cents, config: dailyCents() });
    if (!ok) throw new ConvexError("Today's spending cap is used up.");
    const { window, value } = await today(ctx);
    await keepFloor(ctx, value);
    return { cents, window };
  },
});

// Hold a video's price against both caps, or against neither.
export async function takeVideoBudget(ctx: MutationCtx, cents: number): Promise<Held | null> {
  // The limiter throws, rather than saying no, for more than a whole day's cap.
  if (!(cents <= videoCap() && cents <= dailyCents().rate)) return null;
  const video = { count: cents, config: videoCents() };
  const main = { count: cents, config: dailyCents() };
  if (!(await limiter.check(ctx, VIDEO, video)).ok || !(await limiter.check(ctx, HEDRA, main)).ok) return null;
  await limiter.limit(ctx, VIDEO, video);
  await limiter.limit(ctx, HEDRA, main);
  const { window, value } = await today(ctx);
  await keepFloor(ctx, value);
  return { cents, window, videoWindow: (await today(ctx, VIDEO, videoCents())).window };
}

// Swap a reservation for what the call really cost.
export async function settleBudget(ctx: MutationCtx, reservation: Held, actualCents: number) {
  const unused = reservation.cents - actualCents;
  const giveBack = async (name: string, of: ReturnType<typeof dailyCents>, heldIn: number) => {
    const { config, window, value } = await today(ctx, name, of);
    // Money held yesterday is not added to today, which already started full.
    if (window !== heldIn) return undefined;
    if (unused > 0) await limiter.credit(ctx, name, { count: unused, config });
    // It should never cost more than was held. If it does, count it.
    else if (unused < 0) await limiter.limit(ctx, name, { count: -unused, reserve: true, config });
    return Math.min(value + unused, config.rate);
  };
  const left = await giveBack(HEDRA, dailyCents(), reservation.window);
  if (left !== undefined) await keepFloor(ctx, left);
  if (reservation.videoWindow !== undefined && videoCap() > 0) {
    await giveBack(VIDEO, videoCents(), reservation.videoWindow);
  }
}

export const settle = internalMutation({
  args: { held, actualCents: v.number() },
  handler: async (ctx, args) => settleBudget(ctx, args.held, args.actualCents),
});

// For looking at the cap: `npx convex run limits:left`.
export const left = internalQuery({
  args: {},
  handler: async (ctx): Promise<number> => (await today(ctx)).value,
});

export const videoLeft = internalQuery({
  args: {},
  handler: async (ctx): Promise<number> =>
    videoCap() > 0 ? (await today(ctx, VIDEO, videoCents())).value : 0,
});

export async function takeBudget(ctx: ActionCtx, cents: number): Promise<Held> {
  return untilThrough(() => ctx.runMutation(internal.limits.reserve, { cents }));
}

// Every paid call changes the one counter, so when many run at once Convex can
// give up on a change. Nothing was saved then, so it is safe to make it again.
const LOST_RACE = /OptimisticConcurrencyControlFailure|changed while this mutation was being run/;
export async function untilThrough<T>(change: () => Promise<T>): Promise<T> {
  for (let tries = 1; ; tries++) {
    try {
      return await change();
    } catch (error) {
      if (tries === 8 || !LOST_RACE.test(String(error))) throw error;
      await new Promise((resolve) => setTimeout(resolve, 50 + Math.random() * Math.min(1000, 100 * 2 ** tries)));
    }
  }
}

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

// Only a request Hedra refused is certain to have cost nothing. After a timeout
// or a server error it may have been charged, so the reservation is kept.
export const notCharged = (error: unknown) =>
  error instanceof HttpError && error.status >= 400 && error.status < 500;

// Hedra's wallet is empty: 402 INSUFFICIENT_BALANCE. Trying again cannot help.
export const walletEmpty = (error: unknown) => error instanceof HttpError && error.status === 402;

// What a voice job finally cost, or undefined while that is not known.
export function finalCharge(job: { status: string; cost?: number | null }): number | undefined {
  if (!["COMPLETED", "FAILED", "CANCELLED"].includes(job.status)) return undefined;
  if (typeof job.cost === "number") return job.cost * 100;
  // A job that failed and shows no cost was never charged.
  return job.status === "COMPLETED" ? undefined : 0;
}
