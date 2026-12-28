"use node";
// The language model calls. Model A only translates. Model B, from a different
// family, reads the facts of the original and translates A's work back. Gemini
// stands in when Hedra fails.
import { ActionRetrier, type RunId } from "@convex-dev/action-retrier";
import { v } from "convex/values";
import { components, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalAction, type ActionCtx } from "./_generated/server";
import type { Change, Facts } from "./meaning/check";
import { startVoice } from "./hedra";
import { HttpError, notCharged, takeBudget, takeCall, untilThrough, walletEmpty } from "./limits";
import { isWrittenIn } from "./meaning/language";
import {
  backTranslatorMessages,
  languageName,
  originalFactsMessages,
  translatorMessages,
  wordingMessages,
  type ChatMessage,
} from "./meaning/prompts";
import { agree, pickReading } from "./meaning/readings";
import {
  parseBackTranslation,
  parseOriginalFacts,
  parseTranslation,
  parseWording,
  type OriginalFacts,
} from "./meaning/replies";
import { facts, memberRole } from "./schema";
import { chatCeilingCents, GEMINI_MODEL, GROQ_MODELS, priceCents, reasoningFor, WORD_CHECKER } from "./lib/models";
import { voice } from "./schema";

const retrier = new ActionRetrier(components.actionRetrier, {
  initialBackoffMs: 500,
  base: 2,
  maxFailures: 3,
});

const MAX_TOKENS = 3000;

// metered: the reply said how many tokens it used, so its price is known.
type Reply = { content: string; inputTokens: number; outputTokens: number; metered: boolean };

async function complete(url: string, authorization: string, body: object, timeoutMs = 60_000): Promise<Reply> {
  const response = await fetch(url, {
    method: "POST",
    headers: { Authorization: authorization, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) {
    throw new HttpError(response.status, `model call failed: ${response.status} ${(await response.text()).slice(0, 300)}`);
  }
  const data = await response.json();
  return {
    content: data.choices?.[0]?.message?.content ?? "",
    inputTokens: data.usage?.prompt_tokens ?? 0,
    outputTokens: data.usage?.completion_tokens ?? 0,
    metered: data.usage?.prompt_tokens !== undefined && data.usage?.completion_tokens !== undefined,
  };
}

function hedraChat(model: string, messages: ChatMessage[], timeoutMs?: number): Promise<Reply> {
  const key = process.env.HEDRA_API_KEY;
  if (!key) throw new Error("HEDRA_API_KEY is not set");
  return complete("https://api.hedra.com/v3/chat/completions", `Key ${key}`, {
    model,
    messages,
    max_tokens: MAX_TOKENS,
    temperature: 0,
    response_format: { type: "json_object" },
    reasoning_effort: reasoningFor(model),
  }, timeoutMs);
}

export const geminiChat = internalAction({
  args: {
    messages: v.array(
      v.object({ role: v.union(v.literal("system"), v.literal("user")), content: v.string() }),
    ),
  },
  handler: async (ctx, { messages }): Promise<Reply> => {
    const key = process.env.GEMINI_API_KEY;
    if (!key) throw new Error("GEMINI_API_KEY is not set");
    if (!(await takeCall(ctx, "gemini"))) throw new Error("today's Gemini calls are used up");
    return complete(
      "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
      `Bearer ${key}`,
      { model: GEMINI_MODEL, messages, response_format: { type: "json_object" } },
      20_000,
    );
  },
});

// Runs the Gemini call through the action retrier and waits for it.
async function geminiWithRetries(ctx: ActionCtx, messages: ChatMessage[], waitMs = 90_000, begun?: (run: RunId) => void): Promise<Reply> {
  const runId: RunId = await retrier.run(ctx, internal.llm.geminiChat, { messages });
  begun?.(runId);
  for (let waited = 0; waited < waitMs; waited += 500) {
    const status = await retrier.status(ctx, runId);
    if (status.type === "completed") {
      if (status.result.type === "success") return status.result.returnValue as Reply;
      throw new Error("Gemini fallback failed");
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error("Gemini fallback timed out");
}

// Groq only ever adds a check, so when it cannot answer the caller gets null and
// carries on without it.
async function askGroq<T>(
  ctx: ActionCtx,
  messages: ChatMessage[],
  parse: (content: string) => T,
  models: string[] = GROQ_MODELS,
): Promise<{ value: T; model: string } | null> {
  const key = process.env.GROQ_API_KEY;
  // One question is one call of our daily limit, whichever model answers it.
  if (!key || !(await takeCall(ctx, "groq"))) return null;
  for (const model of models) {
    try {
      const reply = await complete(
        "https://api.groq.com/openai/v1/chat/completions",
        `Bearer ${key}`,
        {
          model,
          messages,
          temperature: 0,
          response_format: { type: "json_object" },
          ...(model.startsWith("openai/") ? { reasoning_effort: "low" } : {}),
        },
        8_000,
      );
      const value = parse(reply.content);
      console.log(`Groq answered with ${model}`);
      return { value, model };
    } catch (error) {
      console.warn(`Groq ${model} failed: ${String(error)}`);
    }
  }
  return null;
}

type Asked<T> = { value: T; provider: "hedra" | "gemini"; model: string; costCents: number };

// Ask Hedra, once more if the reply is not the JSON we asked for, then Gemini.
async function ask<T>(
  ctx: ActionCtx,
  model: string,
  messages: ChatMessage[],
  parse: (content: string) => T,
  // "unlessEmpty": not when Hedra's wallet is empty. Gemini would then have to
  // translate and check its own work, so the message could only fail later.
  allowGemini: boolean | "unlessEmpty",
  timeoutMs?: number,
): Promise<Asked<T>> {
  let costCents = 0;
  let problem: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    let reply: Reply;
    // Outside the try: a used-up cap stops the message, it does not fall back.
    const held = await takeBudget(ctx, chatCeilingCents(model, messages, MAX_TOKENS));
    try {
      reply = await hedraChat(model, messages, timeoutMs);
    } catch (error) {
      if (notCharged(error)) await untilThrough(() => ctx.runMutation(internal.limits.settle, { held, actualCents: 0 }));
      problem = error;
      break;
    }
    const actualCents = priceCents(model, reply.inputTokens, reply.outputTokens);
    if (reply.metered) await untilThrough(() => ctx.runMutation(internal.limits.settle, { held, actualCents }));
    costCents += actualCents;
    try {
      return { value: parse(reply.content), provider: "hedra", model, costCents };
    } catch (error) {
      problem = error;
    }
  }
  console.warn(`Hedra ${model} failed: ${String(problem)}`);
  if (!allowGemini || (allowGemini === "unlessEmpty" && walletEmpty(problem)) || !process.env.GEMINI_API_KEY) {
    throw new Error(`No usable reply from ${model} and no fallback: ${String(problem)}`);
  }
  const reply = await geminiWithRetries(ctx, messages);
  return { value: parse(reply.content), provider: "gemini", model: GEMINI_MODEL, costCents };
}

type Texts = { original: string; back: string; sourceLang: string };

// The word question put to the third model, with the raw reply.
const askWordChecker = (ctx: ActionCtx, texts: Texts) =>
  ask(ctx, WORD_CHECKER, wordingMessages(texts), (content) => (parseWording(content), content), false, 20_000);

// For scripts/label.ts only.
export const wordReply = internalAction({
  args: { original: v.string(), back: v.string(), sourceLang: v.string() },
  handler: async (ctx, texts): Promise<{ reply: string; model: string; costCents: number }> => {
    const { value, model, costCents } = await askWordChecker(ctx, texts);
    return { reply: value, model, costCents };
  },
});

// The third model compares the words. Groq stands in, then Gemini. null means
// none could, and the message is held. Gemini never checks work it made itself.
export async function compareWords(
  ctx: ActionCtx,
  texts: Texts,
  geminiAllowed: boolean,
): Promise<{ changes: Change[] | null; costCents: number }> {
  try {
    const { value, costCents } = await askWordChecker(ctx, texts);
    return { changes: parseWording(value).changes, costCents };
  } catch (error) {
    console.warn(`Hedra could not compare the words: ${String(error)}`);
  }
  const messages = wordingMessages(texts);
  const words = await askGroq(ctx, messages, parseWording);
  if (words) return { changes: words.value.changes, costCents: 0 };
  if (geminiAllowed && process.env.GEMINI_API_KEY) {
    try {
      return { changes: parseWording((await geminiWithRetries(ctx, messages)).content).changes, costCents: 0 };
    } catch (error) {
      console.warn(`Gemini could not compare the words: ${String(error)}`);
    }
  }
  return { changes: null, costCents: 0 };
}

const glossary = v.array(v.object({ term: v.string(), keepAs: v.string() }));
const failures = v.array(
  v.object({
    rule: v.union(
      v.literal("negation"),
      v.literal("numbers"),
      v.literal("money"),
      v.literal("dates"),
      v.literal("times"),
      v.literal("names"),
      v.literal("respect"),
      v.literal("coverage"),
      v.literal("language"),
      v.literal("wording"),
      v.literal("reading"),
    ),
    passed: v.boolean(),
    expected: v.string(),
    found: v.string(),
    note: v.string(),
    notChecked: v.optional(v.boolean()),
  }),
);

// Model B reads the facts of the original. Runs beside the translation.
export const originalFacts = internalAction({
  args: { messageId: v.id("messages"), text: v.string(), sourceLang: v.string(), model: v.string() },
  handler: async (ctx, { messageId, model, ...input }): Promise<Asked<OriginalFacts>> => {
    const read = await ask(ctx, model, originalFactsMessages(input), parseOriginalFacts, true);
    await ctx.runMutation(internal.pipeline.reached, { messageId, stage: "originalRead" });
    return read;
  },
});

// Gemini usually gives a third reading in 5 to 10 seconds, but under heavy load
// it once took 23. So Groq is asked as well as soon as Gemini fails or is late,
// and the first usable reading counts, whatever it says. The Groq model is never
// of the family that gave the second reading: it would agree with itself.
const GEMINI_LATE_MS = 7_000;
const THIRD_READING_MS = 15_000;

async function thirdReading(ctx: ActionCtx, messages: ChatMessage[], second: string): Promise<Facts | null> {
  const family = (model: string) => model.split("/")[0];
  let late: ReturnType<typeof setTimeout> | undefined;
  let run: RunId | undefined;
  const gemini = geminiWithRetries(ctx, messages, THIRD_READING_MS, (id) => { run = id; }).then((reply) => parseOriginalFacts(reply.content).facts);
  const waited = new Promise<void>((resolve) => { late = setTimeout(resolve, GEMINI_LATE_MS); });
  const groq = Promise.race([waited, gemini.then(() => new Promise<never>(() => {}), () => undefined)]).then(async () => {
    const others = GROQ_MODELS.filter((m) => family(m) !== family(second));
    const reply = await askGroq(ctx, messages, parseOriginalFacts, others);
    if (!reply) throw new Error("Groq had no third reading either");
    return reply.value.facts;
  });
  try {
    return await Promise.any([gemini, groq]);
  } catch (error) {
    console.warn(`Nobody could give a third reading: ${(error as AggregateError).errors.map(String).join("; ")}`);
    return null;
  } finally {
    clearTimeout(late);
    // Nobody waits for Gemini any more. If it has already ended, this says so.
    if (run) await retrier.cancel(ctx, run).catch(() => null);
  }
}

// A check failed, so the original is read again: by Groq, and by a third model
// too if Groq disagrees with the first reading. Returns the reading two of them share,
// or null when none agree. If Groq cannot be reached the first reading stands.
export const secondReading = internalAction({
  args: {
    messageId: v.id("messages"),
    text: v.string(),
    sourceLang: v.string(),
    glossary,
    today: v.string(),
    first: facts,
  },
  handler: async (ctx, { messageId, text, sourceLang, glossary, today, first }): Promise<Facts | null> => {
    const messages = originalFactsMessages({ text, sourceLang });
    const second = await askGroq(ctx, messages, parseOriginalFacts);
    if (!second) return first;
    const same = (a: Facts, b: Facts) => agree(a, b, { originalText: text, today, sourceLang, glossary });
    const third = same(first, second.value.facts) ? null : await thirdReading(ctx, messages, second.model);
    await ctx.runMutation(internal.pipeline.reached, { messageId, stage: "readAgain" });
    return pickReading(first, second.value.facts, third, same);
  },
});

type Made = {
  draftId: Id<"voiceDrafts">;
  translation: string;
  translationFormal: boolean | null;
  backTranslation: string;
  backFacts: Facts;
  wording: Change[] | null;
  provider: "hedra" | "gemini";
  costCents: number;
};

// Model A translates, the voice job starts at once (locked), then model B
// translates back. Model B is given the translation only.
export const translateAndBack = internalAction({
  args: {
    messageId: v.id("messages"),
    toId: v.id("members"),
    text: v.string(),
    // What the sender really said, for comparing words. Differs from text only
    // when a mistake has been planted to test the check.
    original: v.string(),
    sourceLang: v.string(),
    targetLang: v.string(),
    listenerRole: memberRole,
    glossary,
    modelA: v.string(),
    modelB: v.string(),
    repair: v.optional(v.object({ translation: v.string(), failures })),
    polite: v.optional(v.boolean()),
    speaker: v.optional(voice),
  },
  handler: async (ctx, args): Promise<Made> => {
    const { messageId, toId, modelA, modelB, original, ...input } = args;
    const { sourceLang, targetLang } = input;
    const a = await ask(ctx, modelA, translatorMessages(input), parseTranslation, "unlessEmpty");
    const { translation } = a.value;
    const draftId: Id<"voiceDrafts"> = await ctx.runMutation(internal.voice.draft, {
      messageId,
      toId,
      targetLang,
      translation,
    });

    // Voice is submitted while model B works. It stays locked until the check.
    const voice = startVoice(ctx, draftId);

    // False when model A already used Gemini: one family must not check itself.
    const allowGemini = a.provider === "hedra";
    const messages = backTranslatorMessages({ translation, sourceLang, targetLang });
    let b = await ask(ctx, modelB, messages, parseBackTranslation, allowGemini);
    let costCents = a.costCents + b.costCents;
    if (!isWrittenIn(b.value.backTranslation, sourceLang)) {
      // One reminder. If it is still wrong, the check blocks the message.
      const reminder: ChatMessage = {
        role: "system",
        content: `Your "backTranslation" must be written in ${languageName(sourceLang)}.`,
      };
      b = await ask(ctx, modelB, [...messages, reminder], parseBackTranslation, allowGemini);
      costCents += b.costCents;
    }
    await ctx.runMutation(internal.pipeline.reached, { messageId, stage: "backTranslated" });
    const words = await compareWords(
      ctx,
      { original, back: b.value.backTranslation, sourceLang },
      a.provider === "hedra" && b.provider === "hedra",
    );
    costCents += words.costCents;
    await voice;

    return {
      draftId,
      translation,
      ...b.value,
      wording: words.changes,
      provider: a.provider === "gemini" || b.provider === "gemini" ? "gemini" : "hedra",
      costCents,
    };
  },
});
