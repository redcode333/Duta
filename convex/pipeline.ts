// One workflow per message:
// transcribe -> (read the original's facts, beside: translate, start locked
// voice, translate back) -> check -> (repair once) -> deliver text and release
// voice -> audio ready.
import { vResultValidator } from "@convex-dev/workpool";
import { vWorkflowId, type WorkflowCtx } from "@convex-dev/workflow";
import type { FunctionReturnType } from "convex/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalMutation, internalQuery, type MutationCtx } from "./_generated/server";
import { TRANSCRIPT_EVENT } from "./assemblyai";
import { failed, type Result, type Role } from "./meaning/check";
import { heldReason, judgeAttempt } from "./meaning/judge";
import { BACK_TRANSLATOR, TRANSLATOR, type Voice } from "./lib/models";
import { FACT_RULES } from "./meaning/readings";
import { change, facts } from "./schema";
import { stamp } from "./lib/stages";
import { discard, discardAll, release, voiceEvent } from "./voice";
import { workflow } from "./workflow";

// plantedSource, used only to measure the check, is translated in place of the
// real message. Everything is still checked against the real one.
export async function startDelivery(
  ctx: MutationCtx,
  messageId: Id<"messages">,
  plantedSource?: string,
  noRepair?: boolean,
) {
  await stamp(ctx, messageId, "received");
  const workflowId = await workflow.start(
    ctx,
    internal.pipeline.deliver,
    { messageId, plantedSource, noRepair: noRepair || undefined },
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
    const sender = await ctx.db.get("members", message.fromId);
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
      group: space.channel === "group",
      askFirst: message.askFirst === true,
      sentOn: new Date(message._creationTime).toISOString().slice(0, 10),
      text: message.transcript,
      sourceLang: message.sourceLang,
      speaker: message.voice ?? sender?.sounds,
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

    const results = judgeAttempt({
      ...args,
      originalText: message.transcript,
      sourceLang: message.sourceLang,
      today: new Date(message._creationTime).toISOString().slice(0, 10),
      space: space.kind,
      listenerRole: listener.role,
      glossary,
    });
    const failures = results.filter(failed);
    if (args.mayReread && failures.some((f) => FACT_RULES.includes(f.rule))) {
      return { reread: true, failures };
    }

    // Its sender still has to say yes: until then nobody else can read or hear it.
    const passed = failures.length === 0;
    const arrives = passed && !message.askFirst;
    const fields = {
      translation: args.translation,
      backTranslation: args.backTranslation,
      ...(arrives ? { deliveredAt: Date.now() } : {}),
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

    await stamp(ctx, args.messageId, arrives ? "textDelivered" : passed ? "awaitingSender" : "checkFailed");
    if (failures.length && !message.firstFailures) {
      await ctx.db.patch("messages", args.messageId, {
        firstFailures: failures.map((f) => `${f.rule}: ${f.expected} / ${f.found}`),
      });
    }
    // In the same transaction: the audio is released with the text, or deleted.
    const draft = await ctx.db.get("voiceDrafts", args.draftId);
    if (!draft) throw new Error("no voice draft");
    if (arrives) await release(ctx, draft._id, renderId);
    else if (!passed) await discard(ctx, draft);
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

type Asked = FunctionReturnType<typeof internal.llm.originalFacts>;
type Request = {
  messageId: Id<"messages">;
  toId: Id<"members">;
  text: string;
  sourceLang: string;
  targetLang: string;
  listenerRole: Role;
  glossary: { term: string; keepAs: string }[];
  modelA: string;
  modelB: string;
  polite?: boolean;
  speaker?: Voice;
};

// Check one translation, and repair it once if that can help. `made` is the
// first attempt, `original` the reading of what the sender said.
async function settle(
  step: WorkflowCtx,
  request: Request,
  original: Asked,
  made: FunctionReturnType<typeof internal.llm.translateAndBack>,
  sentOn: string,
  noRepair: boolean | undefined,
) {
  const inline = { inline: true } as const;
  const { messageId, toId, text, sourceLang, targetLang, glossary } = request;
    // The reading of the original that the check is made against.
    let reading = original.value.facts;
    let unreadable = false;

    // The original facts are read once and never change, so a repair cannot
    // pass by rewriting what the sender said.
    const judge = async (
      attempt: typeof made,
      extra: { costCents: number; repaired: boolean; mayReread: boolean },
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
    // Retranslating cannot fix a back-translation in the wrong language, words
    // nobody could check, or an original that no two readers agree on.
    const fixable = unreadable || noRepair ? [] : outcome.failures.filter((f) => f.rule !== "language" && !f.notChecked);
    if (fixable.length) {
      await step.runMutation(internal.pipeline.reached, { messageId, stage: "repaired" }, inline);
      attempt = await step.runAction(internal.llm.translateAndBack, {
        ...request,
        original: text,
        repair: { translation: attempt.translation, failures: fixable },
      });
      outcome = await judge(attempt, { costCents: 0, repaired: true, mayReread: false });
    }
  return { failures: outcome.failures.map(heldReason), draftId: attempt.draftId };
}

// One language of a group message, beside the others.
export const oneLanguage = workflow
  .define({
    args: { messageId: v.id("messages"), toId: v.id("members"), original: v.any(), planted: v.optional(v.string()) },
    returns: v.object({ failures: v.array(v.string()), draftId: v.union(v.id("voiceDrafts"), v.null()) }),
  })
  .handler(async (step, { messageId, toId, original, planted }): Promise<{ failures: string[]; draftId: Id<"voiceDrafts"> | null }> => {
    const inline = { inline: true } as const;
    const { text, sourceLang, speaker, glossary, recipients, sentOn } = await step.runQuery(internal.pipeline.plan, { messageId }, inline);
    const recipient = recipients.find((r) => r.toId === toId);
    if (!recipient) return { failures: [], draftId: null };
    // The sender's own language: nothing to translate, so nothing to check.
    if (recipient.targetLang === sourceLang) {
      return { failures: [], draftId: await step.runMutation(internal.pipeline.asSaid, { messageId, toId }, inline) };
    }
    const request = { ...recipient, messageId, text, sourceLang, speaker, glossary, polite: true };
    const made = await step.runAction(internal.llm.translateAndBack, { ...request, text: planted ?? text, original: text });
    const done = await settle(step, request, original as Asked, made, sentOn, planted !== undefined);
    return { failures: done.failures, draftId: done.failures.length ? null : done.draftId };
  });

// Listeners who speak the sender's language get the words as said: their own
// recording if there is one, and otherwise a voice made for them.
export const asSaid = internalMutation({
  args: { messageId: v.id("messages"), toId: v.id("members") },
  handler: async (ctx, { messageId, toId }): Promise<Id<"voiceDrafts"> | null> => {
    const message = (await ctx.db.get("messages", messageId))!;
    const renderId = await ctx.db.insert("renders", {
      messageId,
      toId,
      targetLang: message.sourceLang,
      translation: message.transcript,
      backTranslation: message.transcript,
      ...(message.askFirst ? {} : { deliveredAt: Date.now() }),
      costCents: 0,
    });
    // A group hears the recording itself. Between two people a voice is made, which
    // a photo needs too.
    if (message.audioInStorageId && !message.demoCode) return null;
    const draftId = await ctx.db.insert("voiceDrafts", {
      messageId,
      toId,
      targetLang: message.sourceLang,
      translation: message.transcript,
      ...(message.askFirst ? { state: "locked" as const } : { state: "released" as const, renderId }),
      costCents: 0,
    });
    await ctx.scheduler.runAfter(0, internal.hedra.voiceOnly, { draftId });
    return draftId;
  },
});

export const plantedFor = internalQuery({
  args: { messageId: v.id("messages") },
  handler: async (ctx, { messageId }) => {
    const language = (await ctx.db.get("messages", messageId))?.plantedLanguage;
    return language ? { language } : null;
  },
});

export const giveUp = internalMutation({
  args: { messageId: v.id("messages"), toId: v.id("members") },
  handler: async (ctx, { messageId, toId }) => discardAll(ctx, messageId, toId),
});

export const deliver = workflow
  .define({
    args: { messageId: v.id("messages"), plantedSource: v.optional(v.string()), noRepair: v.optional(v.boolean()) },
    returns: v.null(),
  })
  .handler(async (step, { messageId, plantedSource, noRepair }): Promise<null> => {
    const inline = { inline: true } as const;
    const first: { text: string; group: boolean; askFirst: boolean } = await step.runQuery(internal.pipeline.plan, { messageId }, inline);
    if (!first.text) {
      await step.runAction(internal.assemblyai.submit, { messageId });
      await step.awaitEvent({ name: TRANSCRIPT_EVENT });
      await step.runMutation(internal.pipeline.reached, { messageId, stage: "transcribed" }, inline);
    }
    // A recording for a group may name someone: then the sender is asked first.
    if (first.group && !(await step.runMutation(internal.groupPosts.route, { messageId }, inline))) return null;
    const { text, sourceLang, speaker, glossary, recipients, sentOn } = await step.runQuery(
      internal.pipeline.plan,
      { messageId },
      inline,
    );

    const passed: Id<"voiceDrafts">[] = [];
    const broken: string[] = [];
    if (first.group) {
      // The original is read once, then every language goes at the same time.
      const foreign = recipients.find((r) => r.targetLang !== sourceLang);
      const original = foreign
        ? await step.runAction(internal.llm.originalFacts, { messageId, text, sourceLang, model: foreign.modelB })
        : null;
      const planted = await step.runQuery(internal.pipeline.plantedFor, { messageId }, inline);
      const done = await Promise.all(
        recipients.map(async ({ toId, targetLang }) => {
          try {
            return await step.runWorkflow(internal.pipeline.oneLanguage, {
              messageId,
              toId,
              // Read once, so its cost is written down once.
              original: original && targetLang !== foreign!.targetLang ? { ...original, costCents: 0 } : original,
              planted: planted?.language === targetLang ? plantedSource : undefined,
            });
          } catch (error) {
            // One language failing does not stop the others.
            console.error(`language ${targetLang} failed: ${String(error)}`);
            await step.runMutation(internal.pipeline.giveUp, { messageId, toId }, inline);
            return { failures: [`${targetLang} could not be checked`], draftId: null, broke: true };
          }
        }),
      );
      // A ready-made message that reached nobody shows its saved run.
      if (done.some((d) => "broke" in d) && (await step.runMutation(internal.show.instead, { messageId }, inline))) return null;
      for (const { failures, draftId } of done) {
        broken.push(...failures);
        if (draftId) passed.push(draftId);
      }
    } else {
      for (const { toId, targetLang, listenerRole, modelA, modelB } of recipients) {
        // They used the listener's own language: nothing to translate or check.
        if (targetLang === sourceLang) {
          const draftId = await step.runMutation(internal.pipeline.asSaid, { messageId, toId }, inline);
          if (draftId) passed.push(draftId);
          continue;
        }
        const request = { messageId, toId, text, sourceLang, targetLang, listenerRole, speaker, glossary, modelA, modelB };

        // Side by side: neither call sees the other's work.
        const [original, made] = await Promise.all([
          step.runAction(internal.llm.originalFacts, { messageId, text, sourceLang, model: modelB }),
          step.runAction(internal.llm.translateAndBack, { ...request, text: plantedSource ?? text, original: text }),
        ]);
        const done = await settle(step, request, original, made, sentOn, noRepair);
        if (done.failures.length) broken.push(...done.failures);
        else passed.push(done.draftId);
      }
    }
    await step.runMutation(internal.pipeline.textDone, { messageId, failures: broken }, inline);

    // Sending it, and waiting for its voice, is now up to the sender: demo.decide.
    if (first.askFirst) return null;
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

// A message that came from a chat app is answered there once it is finished.
async function tellChat(ctx: MutationCtx, messageId: Id<"messages">) {
  await ctx.scheduler.runAfter(0, internal.chat.report, { messageId });
}

// If the workflow broke before a verdict, the message is not delivered.
export const ended = internalMutation({
  args: {
    workflowId: vWorkflowId,
    result: vResultValidator,
    context: v.object({ messageId: v.id("messages") }),
  },
  handler: async (ctx, { result, context }) => {
    const error = result.kind === "success" ? undefined : result.kind === "failed" ? result.error : "canceled";
    // Stage times, and what broke, go to Sentry whatever happened.
    await ctx.scheduler.runAfter(0, internal.sentry.report, { messageId: context.messageId, error });
    if (error === undefined) return tellChat(ctx, context.messageId);
    const message = await ctx.db.get("messages", context.messageId);
    if (message?.verdict !== "pending") return;
    console.error(`delivery failed: ${error}`);
    await discardAll(ctx, context.messageId);
    // The saved run of a ready-made message, if this was one.
    if (await ctx.runMutation(internal.show.instead, { messageId: context.messageId })) return;
    await ctx.db.patch("messages", context.messageId, {
      verdict: "fail",
      senderNote:
        message.audioInStorageId && !message.transcript
          ? "Not delivered: no words could be heard in the recording. Please try again."
          : "Not delivered: the message could not be checked. Please try again.",
    });
    await stamp(ctx, context.messageId, "failed");
    await tellChat(ctx, context.messageId);
  },
});
