// Tells Sentry how long each stage of a message took, and what broke. It posts
// to Sentry's envelope endpoint directly. No message text, translation or name
// is ever sent.
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction, internalQuery } from "./_generated/server";

export function envelopeUrl(dsn: string): string | null {
  try {
    const { protocol, username, host, pathname } = new URL(dsn);
    const project = pathname.replace(/^\//, "");
    if (!username || !project) return null;
    return `${protocol}//${host}/api/${project}/envelope/?sentry_key=${username}&sentry_version=7`;
  } catch {
    return null;
  }
}

const hex = (length: number) =>
  Array.from({ length }, () => Math.floor(Math.random() * 16).toString(16)).join("");

type Timed = {
  messageId: string;
  verdict: string;
  sourceLang: string;
  stageTimes: Record<string, number>;
};

// One transaction per message, with one span for each stage, from the stage
// before it.
export function timingEvent({ messageId, verdict, sourceLang, stageTimes }: Timed) {
  const stages = Object.entries(stageTimes).sort((a, b) => a[1] - b[1]);
  const start = stages[0]?.[1] ?? 0;
  const trace_id = hex(32);
  const root = hex(16);
  return {
    event_id: hex(32),
    type: "transaction",
    platform: "javascript",
    environment: "convex",
    transaction: "message",
    start_timestamp: start / 1000,
    timestamp: (stages.at(-1)?.[1] ?? 0) / 1000,
    contexts: { trace: { trace_id, span_id: root, op: "message.delivery" } },
    tags: { verdict, sourceLang },
    extra: { messageId },
    spans: stages.slice(1).map(([stage, at], i) => ({
      trace_id,
      span_id: hex(16),
      parent_span_id: root,
      op: `stage.${stage}`,
      description: stage,
      start_timestamp: stages[i][1] / 1000,
      timestamp: at / 1000,
    })),
    measurements: Object.fromEntries(
      stages.slice(1).map(([stage, at]) => [stage, { value: at - start, unit: "millisecond" }]),
    ),
  };
}

export function errorEvent(messageId: string, error: string) {
  return {
    event_id: hex(32),
    platform: "javascript",
    environment: "convex",
    timestamp: Date.now() / 1000,
    level: "error",
    exception: { values: [{ type: "DeliveryError", value: error.slice(0, 500) }] },
    tags: { messageId },
  };
}

export const facts = internalQuery({
  args: { messageId: v.id("messages") },
  handler: async (ctx, { messageId }) => {
    const message = await ctx.db.get("messages", messageId);
    if (!message) return null;
    const renders = await ctx.db
      .query("renders")
      .withIndex("by_messageId_and_toId", (q) => q.eq("messageId", messageId))
      .take(10);
    const { verdict, sourceLang, stageTimes } = message;
    return {
      timed: { messageId: messageId as string, verdict, sourceLang, stageTimes: stageTimes ?? {} },
      voiceError: renders.find((r) => r.voiceError)?.voiceError,
    };
  },
});

export const report = internalAction({
  args: { messageId: v.id("messages"), error: v.optional(v.string()) },
  handler: async (ctx, { messageId, error }) => {
    const url = envelopeUrl(process.env.SENTRY_DSN ?? "");
    const found = url && (await ctx.runQuery(internal.sentry.facts, { messageId }));
    if (!url || !found) return;
    const events: { event_id: string; type?: string }[] = [timingEvent(found.timed)];
    const broke = error ?? found.voiceError;
    if (broke) events.push(errorEvent(messageId, broke));
    for (const event of events) {
      const type = event.type ?? "event";
      const body = [{ event_id: event.event_id, sent_at: new Date().toISOString() }, { type }, event]
        .map((part) => JSON.stringify(part))
        .join("\n");
      const response = await fetch(url, { method: "POST", body, signal: AbortSignal.timeout(10_000) });
      console.log(`sentry ${type} ${event.event_id}: ${response.status}`);
    }
  },
});
