// Spending limits, checked before anything that costs money.
import { calculateRateLimit, DAY, HOUR, MINUTE, RateLimiter } from "@convex-dev/rate-limiter";
import { ConvexError, v, type Infer } from "convex/values";
import { components, internal } from "./_generated/api";
import { internalMutation, internalQuery, type ActionCtx, type MutationCtx, type QueryCtx } from "./_generated/server";

const limiter = new RateLimiter(components.rateLimiter, {
  sessionMessages: { kind: "fixed window", rate: 10, period: MINUTE },
  // The demo has no accounts, so these hold for everyone together.
  allMessages: { kind: "fixed window", rate: 30, period: MINUTE },
  newSessions: { kind: "fixed window", rate: 200, period: HOUR },
  sessionUploads: { kind: "fixed window", rate: 20, period: MINUTE },
});

// At most 10 new messages a minute for one demo session.
export async function takeMessageSlot(ctx: MutationCtx, sessionKey: string) {
  const { ok } = await limiter.limit(ctx, "sessionMessages", { key: sessionKey });
  const all = ok && (await limiter.limit(ctx, "allMessages")).ok;
  if (!all) throw new ConvexError("Too many messages. Please wait a minute.");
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
  if ((await today(ctx)).value < cents) throw new ConvexError(SPENT);
}

// For a cost the provider never reports, such as transcription: a fixed charge.
export async function spend(ctx: MutationCtx, cents: number) {
  const { ok } = await limiter.limit(ctx, HEDRA, { count: cents, config: dailyCents() });
  if (!ok) throw new ConvexError(SPENT);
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

function dailyCents() {
  const cap = Number(process.env.HEDRA_DAILY_CAP_CENTS);
  if (!(cap > 0)) throw new Error("HEDRA_DAILY_CAP_CENTS is not set");
  return { kind: "fixed window" as const, rate: cap, period: DAY };
}

// When the current day's window began, and what is left of it.
async function today(ctx: QueryCtx) {
  const config = dailyCents();
  const stored = await limiter.getValue(ctx, HEDRA, { config });
  const now = calculateRateLimit(stored, config);
  return { config, window: now.ts, value: now.value };
}

export const held = v.object({ cents: v.number(), window: v.number() });
export type Held = Infer<typeof held>;

export const reserve = internalMutation({
  args: { cents: v.number() },
  handler: async (ctx, { cents }): Promise<Held> => {
    const { ok } = await limiter.limit(ctx, HEDRA, { count: cents, config: dailyCents() });
    if (!ok) throw new ConvexError("Today's spending cap is used up.");
    return { cents, window: (await today(ctx)).window };
  },
});

// Swap a reservation for what the call really cost.
export async function settleBudget(ctx: MutationCtx, reservation: Held, actualCents: number) {
  const { config, window } = await today(ctx);
  // Money held yesterday is not added to today, which already started full.
  if (window !== reservation.window) return;
  const unused = reservation.cents - actualCents;
  if (unused > 0) await limiter.credit(ctx, HEDRA, { count: unused, config });
  // It should never cost more than was held. If it does, count it.
  else if (unused < 0) await limiter.limit(ctx, HEDRA, { count: -unused, reserve: true, config });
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

export async function takeBudget(ctx: ActionCtx, cents: number): Promise<Held> {
  return ctx.runMutation(internal.limits.reserve, { cents });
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

// What a voice job finally cost, or undefined while that is not known.
export function finalCharge(job: { status: string; cost?: number | null }): number | undefined {
  if (!["COMPLETED", "FAILED", "CANCELLED"].includes(job.status)) return undefined;
  if (typeof job.cost === "number") return job.cost * 100;
  // A job that failed and shows no cost was never charged.
  return job.status === "COMPLETED" ? undefined : 0;
}
