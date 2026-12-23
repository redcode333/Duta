// Run with `npx convex run seed:routes`. Safe to run again.
import { internalMutation } from "./_generated/server";
import { BACK_TRANSLATOR, DEFAULT_VOICE_ID, TRANSLATOR, VOICE_MODEL } from "./models";

export const routes = internalMutation({
  args: {},
  handler: async (ctx) => {
    for (const other of ["es", "tl", "ar", "zh", "ko", "hi"]) {
      for (const [sourceLang, targetLang] of [["en", other], [other, "en"]]) {
        const route = {
          sourceLang,
          targetLang,
          modelA: TRANSLATOR,
          modelB: BACK_TRANSLATOR,
          voiceModel: VOICE_MODEL,
          voiceId: DEFAULT_VOICE_ID,
        };
        const existing = await ctx.db
          .query("routes")
          .withIndex("by_sourceLang_and_targetLang", (q) =>
            q.eq("sourceLang", sourceLang).eq("targetLang", targetLang),
          )
          .unique();
        if (existing) await ctx.db.replace("routes", existing._id, route);
        else await ctx.db.insert("routes", route);
      }
    }
  },
});
