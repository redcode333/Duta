import type { FunctionReturnType } from "convex/server";
import type { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import type { Lang, T } from "./words";

export type Me = Extract<NonNullable<FunctionReturnType<typeof api.groups.me>>, { state: "active" }>;
export type Item = FunctionReturnType<typeof api.groupPosts.feed>["page"][number];
export type Person = { id: Id<"people">; nickname: string };

// Who the sender has chosen. Unset means the default for them.
export type Aim =
  | { kind: "everyone" }
  | { kind: "admins" }
  | { kind: "language"; language: string }
  | { kind: "people"; people: Person[] };

export type Draft = {
  aim?: Aim;
  replyTo?: { id: Id<"posts">; names: string[]; private: boolean };
  again?: { id: Id<"posts">; languages: string[] };
};

// Shown for a week after someone moved to a new browser with another person's code.
export const justMoved = (movedAt: number | null) => movedAt !== null && Date.now() - movedAt < 7 * 24 * 60 * 60 * 1000;

export type Ctx = { secret: string; me: Me; t: T; lang: Lang; dir: "ltr" | "rtl" };

export function list(names: string[], t: T, more = 0) {
  const all = more ? [...names, t("more", { n: more })] : names;
  return all.length < 2 ? (all[0] ?? "") : all.slice(0, -1).join(", ") + t("and") + all.at(-1);
}
