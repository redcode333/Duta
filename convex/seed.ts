// Run with `npx convex run seed:routes` and `npx convex run seed:demo`.
// Both are safe to run again. The demo people are invented.
import { internalMutation, type MutationCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { LANGUAGES } from "./lib/chatWords";
import { BACK_TRANSLATOR, DEFAULT_VOICE_ID, TRANSLATOR, VOICE_MODEL } from "./lib/models";

export const routes = internalMutation({
  args: {},
  handler: async (ctx) => {
    for (const other of LANGUAGES.filter((l) => l !== "en")) {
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

type Person = Pick<Doc<"members">, "name" | "language" | "role" | "city" | "country">;

async function session(
  ctx: MutationCtx,
  demoCode: string,
  space: { kind: Doc<"spaces">["kind"]; name: string },
  a: Person,
  b: Person,
  keep: string[],
) {
  const existing = await ctx.db
    .query("sessions")
    .withIndex("by_demoCode", (q) => q.eq("demoCode", demoCode))
    .unique();
  if (existing) return;
  const spaceId = await ctx.db.insert("spaces", { ...space, channel: "web", dailyVideoBudget: 0 });
  const member = (person: Person) =>
    ctx.db.insert("members", { ...person, spaceId, mixedLanguages: false, voiceConsent: false });
  await ctx.db.insert("sessions", { demoCode, sideA: await member(a), sideB: await member(b) });
  for (const term of keep) await ctx.db.insert("glossary", { spaceId, term, keepAs: term });
}

export const demo = internalMutation({
  args: {},
  handler: async (ctx) => {
    await session(
      ctx,
      "family-es",
      { kind: "family", name: "Demo family" },
      { name: "Ana", language: "en", role: "adult", city: "Austin", country: "US" },
      { name: "Rosa", language: "es", role: "elder", city: "Oaxaca", country: "MX" },
      ["Abuela"],
    );
    await session(
      ctx,
      "work-ar",
      { kind: "work", name: "Demo site crew" },
      { name: "Sam", language: "en", role: "lead", city: "Dubai", country: "AE" },
      { name: "Omar", language: "ar", role: "worker", city: "Dubai", country: "AE" },
      [],
    );
  },
});

// Sessions for scripts/falseAlarms.ts: one per space and language.
export const evaluation = internalMutation({
  args: {},
  handler: async (ctx) => {
    const people = {
      family: { sender: "adult", listener: "elder" },
      home: { sender: "adult", listener: "helper" },
      work: { sender: "lead", listener: "worker" },
    } as const;
    for (const kind of ["family", "home", "work"] as const) {
      for (const language of LANGUAGES.filter((l) => l !== "en")) {
        const place = { city: "Testville", country: "US" };
        await session(
          ctx,
          `eval-${kind}-${language}`,
          { kind, name: "Evaluation" },
          { ...place, name: "Sender", language: "en", role: people[kind].sender },
          { ...place, name: "Listener", language, role: people[kind].listener },
          [],
        );
      }
    }
  },
});
