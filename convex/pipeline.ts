// One workflow per message:
// transcribe -> translate -> translate back -> check -> (repair once) ->
// save checks -> deliver text -> voice -> audio ready.
import { vResultValidator } from "@convex-dev/workpool";
import { vWorkflowId } from "@convex-dev/workflow";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalMutation, internalQuery, type MutationCtx } from "./_generated/server";
import { TRANSCRIPT_EVENT } from "./assemblyai";
import { resolveDate, runRules, type Facts, type Result } from "./check";
import { withGlossary } from "./glossary";
import { BACK_TRANSLATOR, TRANSLATOR } from "./models";
import { facts } from "./schema";
import { voiceEvent } from "./voice";
import { workflow } from "./workflow";

export async function startDelivery(ctx: MutationCtx, messageId: Id<"messages">) {
  await stamp(ctx, messageId, "received");
  const workflowId = await workflow.start(
    ctx,
    internal.pipeline.deliver,
    { messageId },
    { onComplete: internal.pipeline.ended, context: { messageId } },
  );
  await ctx.db.patch("messages", messageId, { workflowId });
}

// A stage reached twice (after a repair) keeps both times, so latency is honest.
async function stamp(ctx: MutationCtx, messageId: Id<"messages">, stage: string) {
  const message = await ctx.db.get("messages", messageId);
  if (!message) return;
  const key = message.stageTimes?.[stage] ? `${stage}Again` : stage;
  await ctx.db.patch("messages", messageId, {
    stage,
    stageTimes: { ...message.stageTimes, [key]: Date.now() },
  });
}

export const reached = internalMutation({
  args: { messageId: v.id("messages"), stage: v.string() },
  handler: async (ctx, { messageId, stage }) => stamp(ctx, messageId, stage),
});

export const plan = internalQuery({
  args: { messageId: v.id("messages") },
  handler: async (ctx, { messageId }) => {
    const message = await ctx.db.get("messages", messageId);
    if (!message) throw new Error("no such message");
    const space = await ctx.db.get("spaces", message.spaceId);
    if (!space) throw new Error("message has no space");
    const glossary = await ctx.db
      .query("glossary")
      .withIndex("by_spaceId_and_term", (q) => q.eq("spaceId", message.spaceId))
      .take(100);
    const recipients = [];
    for (const toId of message.toIds) {
      const member = await ctx.db.get("members", toId);
      if (!member) continue;
      const targetLang = member.language;
      const route = await ctx.db
        .query("routes")
        .withIndex("by_sourceLang_and_targetLang", (q) =>
          q.eq("sourceLang", message.sourceLang).eq("targetLang", targetLang),
        )
        .unique();
      recipients.push({
        toId,
        targetLang,
        listenerRole: member.role,
        modelA: route?.modelA ?? TRANSLATOR,
        modelB: route?.modelB ?? BACK_TRANSLATOR,
      });
    }
    return {
      text: message.transcript,
      sourceLang: message.sourceLang,
      glossary: glossary.map(({ term, keepAs }) => ({ term, keepAs })),
      recipients,
    };
  },
});

const attempt = {
  messageId: v.id("messages"),
  toId: v.id("members"),
  targetLang: v.string(),
  translation: v.string(),
  translationFormal: v.union(v.boolean(), v.null()),
  originalFacts: facts,
  backTranslation: v.string(),
  backFacts: facts,
  costCents: v.number(),
};

// Run the check on one attempt, save it, and deliver it if it passed. This is
// one transaction, so the listener never sees text that has not passed.
export const judge = internalMutation({
  args: attempt,
  handler: async (ctx, args): Promise<{ renderId: Id<"renders">; failures: Result[] }> => {
    const message = await ctx.db.get("messages", args.messageId);
    const space = message && (await ctx.db.get("spaces", message.spaceId));
    const listener = await ctx.db.get("members", args.toId);
    if (!message || !space || !listener) throw new Error("message is incomplete");
    const glossary = await ctx.db
      .query("glossary")
      .withIndex("by_spaceId_and_term", (q) => q.eq("spaceId", message.spaceId))
      .take(100);

    const both = withGlossary({
      originalText: message.transcript,
      translation: args.translation,
      glossary,
      original: args.originalFacts,
      back: args.backFacts,
    });
    // Both sides count from the day the message was sent.
    const today = new Date(message._creationTime).toISOString().slice(0, 10);
    const dated = (facts: Facts) => ({
      ...facts,
      dates: facts.dates.map((d) => ({ ...d, value: resolveDate(d.value, today) })),
    });
    const results = runRules(dated(both.original), dated(both.back), {
      space: space.kind,
      listenerRole: listener.role,
      targetLang: args.targetLang,
      glossary,
      sourceLang: message.sourceLang,
      backTranslation: args.backTranslation,
      translationFormal: args.translationFormal,
    });
    const failures = results.filter((r) => !r.passed);

    const fields = {
      translation: args.translation,
      backTranslation: args.backTranslation,
      ...(failures.length === 0 ? { deliveredAt: Date.now() } : {}),
    };
    const earlier = await ctx.db
      .query("renders")
      .withIndex("by_messageId_and_toId", (q) => q.eq("messageId", args.messageId).eq("toId", args.toId))
      .unique();
    let renderId: Id<"renders">;
    if (earlier) {
      renderId = earlier._id;
      await ctx.db.patch("renders", renderId, { ...fields, costCents: earlier.costCents + args.costCents });
      const old = await ctx.db
        .query("checks")
        .withIndex("by_renderId", (q) => q.eq("renderId", earlier._id))
        .take(20);
      for (const row of old) await ctx.db.delete("checks", row._id);
    } else {
      renderId = await ctx.db.insert("renders", {
        ...fields,
        messageId: args.messageId,
        toId: args.toId,
        targetLang: args.targetLang,
        costCents: args.costCents,
      });
    }
    for (const r of results) await ctx.db.insert("checks", { renderId, ...r });

    await stamp(ctx, args.messageId, failures.length === 0 ? "textDelivered" : "checkFailed");
    return { renderId, failures };
  },
});

// All recipients have been judged: give the message its verdict.
export const textDone = internalMutation({
  args: { messageId: v.id("messages"), failures: v.array(v.string()) },
  handler: async (ctx, { messageId, failures }) => {
    await ctx.db.patch("messages", messageId, {
      verdict: failures.length === 0 ? "pass" : "fail",
      senderNote: failures.length ? `Not delivered. ${[...new Set(failures)].join("; ")}` : undefined,
    });
  },
});

export const deliver = workflow
  .define({ args: { messageId: v.id("messages") }, returns: v.null() })
  .handler(async (step, { messageId }): Promise<null> => {
    const first: { text: string } = await step.runQuery(internal.pipeline.plan, { messageId });
    if (!first.text) {
      await step.runAction(internal.assemblyai.submit, { messageId });
      await step.awaitEvent({ name: TRANSCRIPT_EVENT });
      await step.runMutation(internal.pipeline.reached, { messageId, stage: "transcribed" });
    }
    const { text, sourceLang, glossary, recipients } = await step.runQuery(internal.pipeline.plan, {
      messageId,
    });

    const passed: Id<"renders">[] = [];
    const broken: string[] = [];
    for (const { toId, targetLang, listenerRole, modelA, modelB } of recipients) {
      const common = { sourceLang, targetLang };
      const translateArgs = { ...common, text, listenerRole, glossary, model: modelA };

      const a = await step.runAction(internal.llm.translate, translateArgs);
      await step.runMutation(internal.pipeline.reached, { messageId, stage: "translated" });

      // The original facts come from the first reading and never change, so a
      // repair cannot pass by rewriting what the sender said.
      const originalFacts = a.value.originalFacts;
      const backAndJudge = async (made: typeof a) => {
        const b = await step.runAction(internal.llm.backTranslate, {
          ...common,
          translation: made.value.translation,
          model: modelB,
          allowGemini: made.provider === "hedra",
        });
        await step.runMutation(internal.pipeline.reached, { messageId, stage: "backTranslated" });
        return await step.runMutation(internal.pipeline.judge, {
          messageId,
          toId,
          targetLang,
          translation: made.value.translation,
          translationFormal: made.value.translationFormal,
          originalFacts,
          backTranslation: b.value.backTranslation,
          backFacts: b.value.backFacts,
          costCents: made.costCents + b.costCents,
        });
      };

      let outcome = await backAndJudge(a);
      if (outcome.failures.length) {
        const repaired = await step.runAction(internal.llm.translate, {
          ...translateArgs,
          repair: { translation: a.value.translation, failures: outcome.failures },
        });
        await step.runMutation(internal.pipeline.reached, { messageId, stage: "repaired" });
        outcome = await backAndJudge(repaired);
      }
      if (outcome.failures.length) {
        broken.push(...outcome.failures.map((f) => `${f.note} (you said: ${f.expected}; came back as: ${f.found})`));
      } else {
        passed.push(outcome.renderId);
      }
    }
    await step.runMutation(internal.pipeline.textDone, { messageId, failures: broken });

    // Text is already visible. Voice follows, and its failure changes nothing.
    for (const renderId of passed) {
      try {
        await step.runAction(internal.hedra.submitVoice, { renderId });
        await step.runMutation(internal.pipeline.reached, { messageId, stage: "voiceSubmitted" });
        await step.awaitEvent({ name: voiceEvent(renderId) });
        await step.runMutation(internal.pipeline.reached, { messageId, stage: "audioReady" });
      } catch (error) {
        console.warn(`voice failed: ${String(error)}`);
        await step.runMutation(internal.pipeline.reached, { messageId, stage: "voiceFailed" });
      }
    }
    return null;
  });

// If the workflow broke before a verdict, the message is not delivered.
export const ended = internalMutation({
  args: {
    workflowId: vWorkflowId,
    result: vResultValidator,
    context: v.object({ messageId: v.id("messages") }),
  },
  handler: async (ctx, { result, context }) => {
    if (result.kind === "success") return;
    const message = await ctx.db.get("messages", context.messageId);
    if (message?.verdict !== "pending") return;
    console.error(`delivery failed: ${result.kind === "failed" ? result.error : "canceled"}`);
    await ctx.db.patch("messages", context.messageId, {
      verdict: "fail",
      senderNote: "Not delivered: the message could not be checked. Please try again.",
    });
    await stamp(ctx, context.messageId, "failed");
  },
});
