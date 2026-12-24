import { expect, test } from "vitest";
import spoken from "../app/examples.json";
import clips from "./clips.json";
import saved from "./examples.json";
import { WHEN, WHEN_BROKEN } from "./catalogue";

test("every example shown as delivered was delivered, and every broken one was held for what the card says", () => {
  for (const one of [saved.wake, saved.start, saved.pharmacy]) {
    for (const line of Object.values(one.languages)) expect(line).toMatchObject({ delivered: true, failed: [] });
  }
  for (const [lang, one] of Object.entries(saved.wakeBroken)) {
    const [line] = Object.values(one.languages);
    expect([lang, line.delivered]).toEqual([lang, false]);
    expect(line.back).toMatch(/\b9\b/);
  }
  const { ko, ...rest } = saved.startBroken.languages;
  expect(ko.delivered).toBe(false);
  expect(ko.back).toMatch(/\b5\b/);
  expect(Object.values(rest).every((l) => l.delivered)).toBe(true);
  expect(saved.tabletBroken.languages.tl.delivered).toBe(false);
});

test("every answer shown was delivered, and each planted mistake was stopped for what the card says", () => {
  for (const { sent, reply } of saved.talks) expect([sent.delivered, reply.delivered]).toEqual([true, true]);
  const [right, ...wrong] = saved.wrong;
  expect(right).toMatchObject({ delivered: true, failed: [] });
  expect(wrong.map((one) => [one.delivered, one.failed[0].rule])).toEqual([[false, "negation"], [false, "times"], [false, "wording"]]);
  for (const one of spoken) expect(one.delivered && one.voiced).toBe(true);
});

test("the times on the group card are words of the saved translations", () => {
  for (const [lang, when] of Object.entries(WHEN)) expect(saved.start.languages[lang as "ko"].translation).toContain(when);
  expect(saved.startBroken.languages.ko.translation).toContain(WHEN_BROKEN);
});

test("each clip's words are its checked translation", () => {
  for (const clip of Object.values(clips)) expect(clip.words.map((w) => w.text).join(" ")).toBe(clip.translation);
});
