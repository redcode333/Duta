"use node";
// The only two language model calls: translate (call A) and translate back
// (call B), made by two different model families on Hedra. Gemini stands in when
// Hedra fails.
import { ActionRetrier, type RunId } from "@convex-dev/action-retrier";
import { v } from "convex/values";
import { components, internal } from "./_generated/api";
import { internalAction, type ActionCtx } from "./_generated/server";
import { takeBudget } from "./limits";
import { isWrittenIn } from "./language";
import { backTranslatorMessages, languageName, translatorMessages, type ChatMessage } from "./prompts";
import { parseBackTranslation, parseTranslation } from "./replies";
import { memberRole } from "./schema";
import { BACK_TRANSLATOR, GEMINI_MODEL, TRANSLATOR, priceCents, reasoningFor } from "./models";

const retrier = new ActionRetrier(components.actionRetrier, {
  initialBackoffMs: 500,
  base: 2,
  maxFailures: 3,
});

const MAX_TOKENS = 3000;

type Reply = { content: string; inputTokens: number; outputTokens: number };

async function complete(url: string, authorization: string, body: object): Promise<Reply> {
  const response = await fetch(url, {
    method: "POST",
    headers: { Authorization: authorization, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) {
    throw new Error(`model call failed: ${response.status} ${(await response.text()).slice(0, 300)}`);
  }
  const data = await response.json();
  return {
    content: data.choices?.[0]?.message?.content ?? "",
    inputTokens: data.usage?.prompt_tokens ?? 0,
    outputTokens: data.usage?.completion_tokens ?? 0,
  };
}

function hedraChat(model: string, messages: ChatMessage[]): Promise<Reply> {
  const key = process.env.HEDRA_API_KEY;
  if (!key) throw new Error("HEDRA_API_KEY is not set");
  return complete("https://api.hedra.com/v3/chat/completions", `Key ${key}`, {
    model,
    messages,
    max_tokens: MAX_TOKENS,
    temperature: 0,
    response_format: { type: "json_object" },
    reasoning_effort: reasoningFor(model),
  });
}

export const geminiChat = internalAction({
  args: {
    messages: v.array(
      v.object({ role: v.union(v.literal("system"), v.literal("user")), content: v.string() }),
    ),
  },
  handler: async (_ctx, { messages }): Promise<Reply> => {
    const key = process.env.GEMINI_API_KEY;
    if (!key) throw new Error("GEMINI_API_KEY is not set");
    return complete(
      "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
      `Bearer ${key}`,
      { model: GEMINI_MODEL, messages, response_format: { type: "json_object" } },
    );
  },
});

// Runs the Gemini call through the action retrier and waits for it.
async function geminiWithRetries(ctx: ActionCtx, messages: ChatMessage[]): Promise<Reply> {
  const runId: RunId = await retrier.run(ctx, internal.llm.geminiChat, { messages });
  for (let waited = 0; waited < 90_000; waited += 500) {
    const status = await retrier.status(ctx, runId);
    if (status.type === "completed") {
      if (status.result.type === "success") return status.result.returnValue as Reply;
      throw new Error("Gemini fallback failed");
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error("Gemini fallback timed out");
}

type Asked<T> = { value: T; provider: "hedra" | "gemini"; model: string; costCents: number };

// Ask Hedra, once more if the reply is not the JSON we asked for, then Gemini.
async function ask<T>(
  ctx: ActionCtx,
  model: string,
  messages: ChatMessage[],
  parse: (content: string) => T,
  allowGemini: boolean,
): Promise<Asked<T>> {
  let costCents = 0;
  let problem: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    let reply: Reply;
    const characters = messages.reduce((total, m) => total + m.content.length, 0);
    // Outside the try: a used-up cap stops the message, it does not fall back.
    await takeBudget(ctx, priceCents(model, characters, MAX_TOKENS));
    try {
      reply = await hedraChat(model, messages);
    } catch (error) {
      problem = error;
      break;
    }
    costCents += priceCents(model, reply.inputTokens, reply.outputTokens);
    try {
      return { value: parse(reply.content), provider: "hedra", model, costCents };
    } catch (error) {
      problem = error;
    }
  }
  console.warn(`Hedra ${model} failed: ${String(problem)}`);
  if (!allowGemini || !process.env.GEMINI_API_KEY) {
    throw new Error(`No usable reply from ${model} and no fallback: ${String(problem)}`);
  }
  const reply = await geminiWithRetries(ctx, messages);
  return { value: parse(reply.content), provider: "gemini", model: GEMINI_MODEL, costCents };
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
    ),
    passed: v.boolean(),
    expected: v.string(),
    found: v.string(),
    note: v.string(),
  }),
);

// Call A.
export const translate = internalAction({
  args: {
    text: v.string(),
    sourceLang: v.string(),
    targetLang: v.string(),
    listenerRole: memberRole,
    glossary,
    model: v.optional(v.string()),
    repair: v.optional(v.object({ translation: v.string(), failures })),
  },
  handler: async (ctx, { model, ...input }) =>
    ask(ctx, model ?? TRANSLATOR, translatorMessages(input), parseTranslation, true),
});

// Call B. It is given the translation only, never the original message.
export const backTranslate = internalAction({
  args: {
    translation: v.string(),
    sourceLang: v.string(),
    targetLang: v.string(),
    model: v.optional(v.string()),
    // False when call A already used Gemini: one family must not check itself.
    allowGemini: v.boolean(),
  },
  handler: async (ctx, { model, allowGemini, ...input }) => {
    const messages = backTranslatorMessages(input);
    const use = model ?? BACK_TRANSLATOR;
    const first = await ask(ctx, use, messages, parseBackTranslation, allowGemini);
    if (isWrittenIn(first.value.backTranslation, input.sourceLang)) return first;
    // One reminder. If it is still wrong, the check blocks the message.
    const reminder: ChatMessage = {
      role: "system",
      content: `Your "backTranslation" must be written in ${languageName(input.sourceLang)}.`,
    };
    const second = await ask(ctx, use, [...messages, reminder], parseBackTranslation, allowGemini);
    return { ...second, costCents: first.costCents + second.costCents };
  },
});
