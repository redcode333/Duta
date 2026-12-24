import { expect, test } from "vitest";
import { timeLine } from "./subtitles";

const word = (text: string, start: number) => ({ text, start, end: start + 100 });

test("each word of the line takes the time it was heard at", () => {
  const heard = [word("firmamos", 0), word("el", 200), word("jueves", 300), word("no", 500), word("el", 600), word("martes.", 700)];
  expect(timeLine("Firmamos el jueves, no el martes.", heard)).toEqual([
    { text: "Firmamos ", start: 0, end: 100 },
    { text: "el ", start: 200, end: 300 },
    { text: "jueves, ", start: 300, end: 400 },
    { text: "no ", start: 500, end: 600 },
    { text: "el ", start: 600, end: 700 },
    { text: "martes.", start: 700, end: 800 },
  ]);
});

test("Chinese is timed character by character from longer heard words", () => {
  expect(timeLine("星期四。", [word("星期", 0), word("四", 200)])?.map((p) => [p.text, p.start])).toEqual([
    ["星", 0], ["期", 0], ["四。", 200],
  ]);
});

test("a number heard as digits keeps its place", () => {
  const heard = [word("a", 0), word("las", 200), word("8.", 400)];
  expect(timeLine("a las ocho.", heard)?.map((p) => p.start)).toEqual([0, 200, 400]);
});

test.each([
  ["nothing was heard", []],
  ["other words were heard", [word("firmamos", 0), word("el", 200), word("martes", 300)]],
  ["a word is missing", [word("firmamos", 0)]],
])("no timing is made up when %s", (_, heard) => {
  expect(timeLine("Firmamos el jueves.", heard)).toBeNull();
});
