// The calls to Photon for WhatsApp that need no audio work: registering a number,
// saying something, and freeing a place.
import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import { action, internalAction } from "./_generated/server";
import { WORDS, type Language } from "./chatWords";

export async function photon(path: string, init?: RequestInit) {
  const { PHOTON_API_KEY: key, PHOTON_PROJECT_ID: project } = process.env;
  if (!key || !project) throw new Error("PHOTON_API_KEY or PHOTON_PROJECT_ID is not set");
  const response = await fetch(`https://api.photon.codes/v1/projects/${project}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${key}`, "Photon-Version": "2026-07-01", ...init?.headers },
    signal: AbortSignal.timeout(20_000),
  });
  // Photon's error text can quote what was sent, so only the status is kept.
  if (!response.ok) throw new Error(`Photon answered ${response.status}`);
  return response.status === 204 ? null : await response.json();
}

const post = (path: string, body: unknown, key: string) =>
  photon(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Idempotency-Key": key },
    body: JSON.stringify(body),
  });

const assignments = "/platforms/whatsapp/assignments";

// A place for this number: the one it already has, or a new one. A number Dūta
// knows and one it does not are asked about with the same calls in the same
// order, so that nobody can tell them apart from the web page.
async function assign(phone: string): Promise<{ id: string; line: string } | "full"> {
  const { maxUserAssignments } = await photon("/platforms/whatsapp");
  const { assignments: all } = await photon(assignments);
  // Full is full for everyone, a number that has a place included.
  if (all.length >= maxUserAssignments) return "full";
  try {
    const made = await post(assignments, { handle: phone }, crypto.randomUUID());
    return { id: made.id, line: made.assignedPhoneNumber };
  } catch (error) {
    const mine = all.find((a: { handle: string }) => a.handle === phone);
    if (mine) return { id: mine.id, line: mine.assignedPhoneNumber };
    throw error;
  }
}

// No answer comes back sooner than this, so how long it took says nothing either.
const ANSWER_MS = 3000;

// The one thing anyone can ask for from the web page.
export const join = action({
  args: { phone: v.string(), consent: v.boolean(), visitor: v.string(), code: v.optional(v.string()) },
  handler: async (ctx, args): Promise<{ full: true } | { full?: undefined; number: string; code: string }> => {
    if (!args.consent) throw new ConvexError("Tick the box: the number must be yours.");
    const phone = args.phone.replace(/[\s().-]/g, "");
    if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
      throw new ConvexError("Type your number with + and the country code, such as +91 98765 43210.");
    }
    const code = args.code?.trim().toUpperCase() || undefined;
    await ctx.runMutation(internal.chat.reserve, { visitor: args.visitor.slice(0, 64), code });
    const soonest = new Promise((resolve) => setTimeout(resolve, ANSWER_MS));
    let made;
    try {
      made = await assign(phone);
    } catch {
      throw new ConvexError("WhatsApp could not take that number. Check it and try again.");
    } finally {
      await soonest;
    }
    if (made === "full") return { full: true };
    const { line, id: assignmentId } = made;
    const room: string = await ctx.runMutation(internal.chat.registered, { phone, assignmentId, line, code });
    return { number: line, code: room };
  },
});

const chat = v.object({ spaceId: v.string(), senderId: v.string() });

// `key` makes a repeated send the same message, not a second one.
export async function sendContent(to: { spaceId: string; senderId: string }, content: object, key: string) {
  return (await post("/messages", { ...to, content }, key)) as { id: string };
}

const TRIES = 3;

// A send that fails is tried again with the same key, so it cannot arrive twice.
// If it still fails, `tell` (the person who sent it, or else whoever it was for)
// hears that it was not delivered.
export const say = internalAction({
  args: {
    chat,
    text: v.string(),
    key: v.string(),
    tell: v.optional(v.object({ chat, language: v.string() })),
    tries: v.optional(v.number()),
  },
  handler: async (ctx, { tries = 1, ...args }) => {
    try {
      await sendContent(args.chat, { type: "text", format: "plain", text: args.text }, `say-${args.key}`);
    } catch (error) {
      console.error(`send failed, try ${tries}: ${(error as Error).message}`);
      if (tries < TRIES) {
        await ctx.scheduler.runAfter(tries * 3_000, internal.photon.say, { ...args, tries: tries + 1 });
        return;
      }
      const words = WORDS[(args.tell?.language ?? "en") as Language] ?? WORDS.en;
      await sendContent(args.tell?.chat ?? args.chat, { type: "text", format: "plain", text: words.notDelivered }, `lost-${args.key}`)
        .catch(() => console.error("could not say that it was not delivered"));
    }
  },
});

export const release = internalAction({
  args: { assignmentId: v.string(), tries: v.optional(v.number()) },
  handler: async (ctx, { assignmentId, tries = 1 }) => {
    try {
      await photon(`${assignments}/${assignmentId}`, { method: "DELETE" });
    } catch (error) {
      console.error(`release failed: ${String(error)}`);
      if (tries < 5) await ctx.scheduler.runAfter(tries * 60_000, internal.photon.release, { assignmentId, tries: tries + 1 });
    }
  },
});

// STOP: the last word first, because a released place cannot be written to.
export const goodbye = internalAction({
  args: { chat, text: v.string(), key: v.string(), assignmentId: v.string() },
  handler: async (ctx, args) => {
    try {
      await sendContent(args.chat, { type: "text", format: "plain", text: args.text }, `say-${args.key}`);
    } finally {
      await ctx.runAction(internal.photon.release, { assignmentId: args.assignmentId });
    }
  },
});
