// Spending limits, checked before anything that costs money.
import { DAY, MINUTE, RateLimiter } from "@convex-dev/rate-limiter";
import { ConvexError } from "convex/values";
import { components } from "./_generated/api";
import type { ActionCtx, MutationCtx } from "./_generated/server";

const limiter = new RateLimiter(components.rateLimiter, {
  sessionMessages: { kind: "fixed window", rate: 10, period: MINUTE },
});

// At most 10 new messages a minute for one demo session.
export async function takeMessageSlot(ctx: MutationCtx, sessionKey: string) {
  const { ok } = await limiter.limit(ctx, "sessionMessages", { key: sessionKey });
  if (!ok) throw new ConvexError("Too many messages. Please wait a minute.");
}

// Gemini and Groq are counted in calls a day, each with its own limit.
const PROVIDER_CALLS = {
  gemini: { env: "GEMINI_DAILY_CAP_CALLS", calls: 100 },
  groq: { env: "GROQ_DAILY_CAP_CALLS", calls: 300 },
};

// false when today's calls to that provider are used up.
export async function takeCall(ctx: ActionCtx, provider: keyof typeof PROVIDER_CALLS): Promise<boolean> {
  const { env, calls } = PROVIDER_CALLS[provider];
  const { ok } = await limiter.limit(ctx, `${provider}DailyCalls`, {
    config: { kind: "fixed window", rate: Number(process.env[env]) || calls, period: DAY },
  });
  return ok;
}

// Reserve the most a paid call can cost against one daily cap for everyone.
export async function takeBudget(ctx: ActionCtx, cents: number) {
  const cap = Number(process.env.HEDRA_DAILY_CAP_CENTS);
  if (!(cap > 0)) throw new Error("HEDRA_DAILY_CAP_CENTS is not set");
  const { ok } = await limiter.limit(ctx, "hedraDailyCents", {
    count: cents,
    config: { kind: "fixed window", rate: cap, period: DAY },
  });
  if (!ok) throw new ConvexError("Today's spending cap is used up.");
}
