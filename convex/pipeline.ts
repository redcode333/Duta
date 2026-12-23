// One workflow per message:
// transcribe -> (read the original's facts, beside: translate, start locked
// voice, translate back) -> check -> (repair once) -> deliver text and release
// voice -> audio ready.
import { vResultValidator } from "@convex-dev/workpool";
import { vWorkflowId } from "@convex-dev/workflow";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalMutation, internalQuery, type MutationCtx } from "./_generated/server";
import { TRANSCRIPT_EVENT } from "./assemblyai";
import { failed, runRules, type Result } from "./check";
import { withGlossary } from "./glossary";
import { BACK_TRANSLATOR, TRANSLATOR } from "./models";
import { FACT_RULES, prepare } from "./readings";
import { change, facts } from "./schema";
import { stamp } from "./stages";
import { discard, discardAll, release, voiceEvent } from "./voice";
import { workflow } from "./workflow";

// plantedSource, used only to measure the check, is translated in place of the
// real message. Everything is still checked against the real one.
export async function startDelivery(ctx: MutationCtx, messageId: Id<"messages">, plantedSource?: string) {
  await stamp(ctx, messageId, "received");
  const workflowId = await workflow.start(
    ctx,
    internal.pipeline.deliver,
    { messageId, plantedSource },
    { onComplete: internal.pipeline.ended, context: { messageId } },
  );
  await ctx.db.patch("messages", messageId, { workflowId });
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
      sentOn: new Date(message._creationTime).toISOString().slice(0, 10),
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
  draftId: v.id("voiceDrafts"),
  translation: v.string(),
  translationFormal: v.union(v.boolean(), v.null()),
  originalFacts: facts,
  backTranslation: v.string(),
  backFacts: facts,
  wording: v.union(v.array(change), v.null()),
  repaired: v.boolean(),
  wordingRequired: v.optional(v.boolean()),
  // Ask for the original to be read again instead of failing on its facts.
  mayReread: v.boolean(),
  // No two readers agreed on what the original says.
  unreadable: v.optional(v.boolean()),
  costCents: v.number(),
};

// Run the check on one attempt, save it, and deliver it if it passed. This is
// one transaction, so the listener never sees text that has not passed.
export const judge = internalMutation({
  args: attempt,
  handler: async (ctx, args): Promise<{ reread: boolean; failures: Result[] }> => {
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
    const original = prepare(message.transcript, today, both.original);
    const back = prepare(args.backTranslation, today, both.back);
    const results = runRules(original, back, {
      space: space.kind,
      listenerRole: listener.role,
      targetLang: args.targetLang,
      glossary,
      sourceLang: message.sourceLang,
      backTranslation: args.backTranslation,
      translationFormal: args.translationFormal,
      originalText: message.transcript,
      wording: args.wording,
      wordingRequired: args.wordingRequired,
      repaired: args.repaired,
    });
    if (args.unreadable) {
      results.push({
        rule: "reading",
        passed: false,
        expected: "two readings that agree",
        found: "three different readings",
        note: "what the message says could not be agreed on",
      });
    }
    const failures = results.filter(failed);
    if (args.mayReread && failures.some((f) => FACT_RULES.includes(f.rule))) {
      return { reread: true, failures };
    }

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
    if (failures.length && !message.firstFailures) {
      await ctx.db.patch("messages", args.messageId, {
        firstFailures: failures.map((f) => `${f.rule}: ${f.expected} / ${f.found}`),
      });
    }
    // In the same transaction: the audio is released with the text, or deleted.
    const draft = await ctx.db.get("voiceDrafts", args.draftId);
    if (!draft) throw new Error("no voice draft");
    if (failures.length === 0) await release(ctx, draft._id, renderId);
    else await discard(ctx, draft);
    return { reread: false, failures };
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
  .define({
    args: { messageId: v.id("messages"), plantedSource: v.optional(v.string()) },
    returns: v.null(),
  })
  .handler(async (step, { messageId, plantedSource }): Promise<null> => {
    const inline = { inline: true } as const;
    const first: { text: string } = await step.runQuery(internal.pipeline.plan, { messageId }, inline);
    if (!first.text) {
      await step.runAction(internal.assemblyai.submit, { messageId });
      await step.awaitEvent({ name: TRANSCRIPT_EVENT });
      await step.runMutation(internal.pipeline.reached, { messageId, stage: "transcribed" }, inline);
    }
    const { text, sourceLang, glossary, recipients, sentOn } = await step.runQuery(
      internal.pipeline.plan,
      { messageId },
      inline,
    );

    const passed: Id<"voiceDrafts">[] = [];
    const broken: string[] = [];
    for (const { toId, targetLang, listenerRole, modelA, modelB } of recipients) {
      const request = { messageId, toId, text, sourceLang, targetLang, listenerRole, glossary, modelA, modelB };

      // Side by side: neither call sees the other's work.
      const [original, made] = await Promise.all([
        step.runAction(internal.llm.originalFacts, { messageId, text, sourceLang, model: modelB }),
        step.runAction(internal.llm.translateAndBack, { ...request, text: plantedSource ?? text, original: text }),
      ]);
      // The reading of the original that the check is made against.
      let reading = original.value.facts;
      let unreadable = false;

      // The original facts are read once and never change, so a repair cannot
      // pass by rewriting what the sender said.
      const judge = async (
        attempt: typeof made,
        extra: { costCents: number; repaired: boolean; mayReread: boolean; wordingRequired?: boolean },
      ) => {
        if (attempt.provider === "gemini" && original.provider === "gemini") {
          throw new Error("one model family would be checking itself");
        }
        const { provider: _provider, costCents, ...result } = attempt;
        return await step.runMutation(
          internal.pipeline.judge,
          {
            messageId,
            toId,
            targetLang,
            originalFacts: reading,
            unreadable,
            ...result,
            ...extra,
            costCents: costCents + extra.costCents,
          },
          inline,
        );
      };

      let attempt = made;
      let outcome = await judge(attempt, { costCents: original.costCents, repaired: false, mayReread: true });
      // Before any repair, make sure the original itself was read correctly.
      if (outcome.reread) {
        const again = await step.runAction(internal.llm.secondReading, {
          messageId,
          text,
          sourceLang,
          glossary,
          today: sentOn,
          first: reading,
        });
        if (again) reading = again;
        else unreadable = true;
        outcome = await judge(attempt, { costCents: 0, repaired: false, mayReread: false });
      }
      // Retranslating cannot fix a back-translation in the wrong language, or
      // an original that no two readers agree on.
      const fixable = unreadable ? [] : outcome.failures.filter((f) => f.rule !== "language");
      if (fixable.length) {
        await step.runMutation(internal.pipeline.reached, { messageId, stage: "repaired" }, inline);
        const wordingRequired = fixable.some((f) => f.rule === "wording");
        attempt = await step.runAction(internal.llm.translateAndBack, {
          ...request,
          original: text,
          repair: { translation: attempt.translation, failures: fixable },
        });
        outcome = await judge(attempt, { costCents: 0, repaired: true, mayReread: false, wordingRequired });
      }
      if (outcome.failures.length) {
        broken.push(...outcome.failures.map((f) => `${f.note} (you said: ${f.expected}; came back as: ${f.found})`));
      } else {
        passed.push(attempt.draftId);
      }
    }
    await step.runMutation(internal.pipeline.textDone, { messageId, failures: broken }, inline);

    // Text is already visible. Voice follows, and its failure changes nothing.
    for (const draftId of passed) {
      try {
        await step.awaitEvent({ name: voiceEvent(draftId) });
      } catch (error) {
        console.warn(`voice failed: ${String(error)}`);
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
    await discardAll(ctx, context.messageId);
    await stamp(ctx, context.messageId, "failed");
  },
});
