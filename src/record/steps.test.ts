import { expect, test } from "vitest";
import { stepsOf } from "./steps";

const base = { times: { received: 1 } as Record<string, number>, filmed: true, video: true, verdict: "pending" as const, delivered: false, ready: false, name: "Mom", language: "Hindi" };
const now = (s: Parameters<typeof stepsOf>[0]) => stepsOf(s).filter((x) => x.state === "now").map((x) => x.key);

test("only what the server reported is done, and one thing is happening", () => {
  expect(now(base)).toEqual(["heard"]);
  expect(now({ ...base, times: { received: 1, transcribed: 2, translated: 3 } })).toEqual(["back"]);
});

test("after the check it is the sender's turn, and nothing after that has started", () => {
  const seen = { ...base, verdict: "pass" as const, times: { received: 1, transcribed: 2, translated: 3, backTranslated: 4, awaitingSender: 5, voiceSubmitted: 3 } };
  expect(now(seen)).toEqual(["you"]);
  expect(stepsOf(seen).slice(-3).every((s) => s.state === "next")).toBe(true);
});

test("a held message shows the check as the place it stopped", () => {
  const steps = stepsOf({ ...base, verdict: "fail", times: { received: 1, transcribed: 2, translated: 3, backTranslated: 4, checkFailed: 5 } });
  expect(steps.find((s) => s.key === "checked")!.state).toBe("no");
  expect(steps.some((s) => s.state === "now")).toBe(false);
});

test("typed words were not heard, and without a face no video is promised", () => {
  expect(stepsOf({ ...base, filmed: false, video: false }).map((s) => s.key)).toEqual(["translated", "back", "checked", "you", "voice", "there"]);
});

test("without a voice there is no video to wait for", () => {
  const steps = stepsOf({ ...base, verdict: "pass", delivered: true, voiceFailed: true, ready: true, times: { received: 1, transcribed: 2, translated: 3, backTranslated: 4, awaitingSender: 5, textDelivered: 6, voiceFailed: 7 } });
  expect(steps.find((s) => s.key === "video")!.state).toBe("no");
  expect(steps.some((s) => s.state === "now")).toBe(false);
});
