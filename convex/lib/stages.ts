// When each stage of a message was reached, so real latency can be reported.
import type { Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";

// A stage reached twice (after a repair) keeps both times.
export async function stamp(ctx: MutationCtx, messageId: Id<"messages">, stage: string) {
  const message = await ctx.db.get("messages", messageId);
  if (!message) return;
  const key = message.stageTimes?.[stage] ? `${stage}Again` : stage;
  await ctx.db.patch("messages", messageId, {
    stage,
    stageTimes: { ...message.stageTimes, [key]: Date.now() },
  });
}
