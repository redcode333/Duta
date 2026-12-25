// A name said in one script and written in another is offered, never assumed.
import { expect, test } from "vitest";
import { addressed } from "../../convex/lib/addressed";

const people = ["Ravi", "Mei", "Omar", "Rosa", "Min-jun"].map((nickname) => ({ id: nickname, nickname }));
const result = (text: string, among = people) => {
  const found = addressed(text, among);
  return found.kind === "confirm" ? `confirm ${found.people.map((p) => p.id).join("+")}` : found.kind === "ask" ? `ask ${found.why}` : "everyone";
};

test("a name in another script is offered back", () => {
  for (const [text, expected] of [
    ["रवि को बताओ कि बैठक 6 बजे है", "confirm Ravi"],
    ["Tell रवि the meeting is at 6.", "confirm Ravi"],
    ["أخبر رافي أن الاجتماع في السادسة", "confirm Ravi"],
    ["라비에게 회의는 6시라고 해", "confirm Ravi"],
    ["告诉拉维会议六点开始", "confirm Ravi"],
    ["أخبر عمر أن البوابة مفتوحة", "confirm Omar"],
    ["रोसा, गेट खुला है", "confirm Rosa"],
    ["मिन-जुन को बताओ गेट खुला है", "confirm Min-jun"],
  ]) expect([text, result(text)]).toEqual([text, expected]);
});

test("a nickname written in another script is found from Latin letters", () => {
  expect(result("Tell Ravi the gate is open.", [{ id: "r", nickname: "रवि" }])).toBe("confirm r");
});

test("two that sound the same are asked about, and no likeness is not a match", () => {
  const two = [...people, { id: "Rafi", nickname: "Rafi" }];
  expect(result("रवि को बताओ कि गेट खुला है", two)).toBe("ask two");
  expect(result("सीता को बताओ कि गेट खुला है")).toBe("ask unknown");
  expect(result("Tell Raffa the gate is open.")).toBe("ask unknown");
  expect(result("हाँ, गेट खुला है")).toBe("everyone");
  expect(result("आज गेट खुला है")).toBe("everyone");
});
