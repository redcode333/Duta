import { describe, expect, test } from "vitest";
import { normalizeDate, normalizeTime, parseNumberWords } from "./check";

describe("number words", () => {
  test.each([
    ["two", "en", 2],
    ["twenty-four", "en", 24],
    ["five hundred", "en", 500],
    ["one thousand two hundred", "en", 1200],
    ["veintisiete", "es", 27],
    ["treinta y uno", "es", 31],
    ["quinientos", "es", 500],
    ["dalawa", "tl", 2],
    ["dalawampu't apat", "tl", 24],
    ["limang daan", "tl", 500],
    ["दो", "hi", 2],
    ["पच्चीस", "hi", 25],
    ["पाँच सौ", "hi", 500],
    ["1,500", "en", 1500],
  ])("reads %s (%s) as %d", (words, lang, value) => {
    expect(parseNumberWords(words, lang)).toBe(value);
  });

  test("gives up on words that are not one number", () => {
    expect(parseNumberWords("one two", "en")).toBeNull();
    expect(parseNumberWords("several", "en")).toBeNull();
    expect(parseNumberWords("", "en")).toBeNull();
  });
});

describe("clock times", () => {
  test.each([
    ["8pm", "20:00"],
    ["8 AM", "08:00"],
    ["8:30 p.m.", "20:30"],
    ["12am", "00:00"],
    ["12 pm", "12:00"],
    ["20:00", "20:00"],
    ["7:05", "07:05"],
  ])("reads %s as %s", (text, time) => {
    expect(normalizeTime(text)).toBe(time);
  });

  test("gives up on times that cannot exist", () => {
    expect(normalizeTime("25:00")).toBeNull();
    expect(normalizeTime("13pm")).toBeNull();
    expect(normalizeTime("evening")).toBeNull();
  });
});

describe("dates", () => {
  test("keeps an ISO date", () => {
    expect(normalizeDate("2026-12-24")).toBe("2026-12-24");
  });
  test("reads a day above twelve as day first", () => {
    expect(normalizeDate("24/12/2026")).toBe("2026-12-24");
  });
  test("reads a second number above twelve as month first", () => {
    expect(normalizeDate("12/24/2026")).toBe("2026-12-24");
  });
  test("calls 03/04 ambiguous", () => {
    expect(normalizeDate("03/04/2026")).toBe("ambiguous");
    expect(normalizeDate("03/04")).toBe("ambiguous");
  });
  test("accepts 04/04 because both readings agree", () => {
    expect(normalizeDate("04/04/2026")).toBe("2026-04-04");
  });
  test("leaves the year open when none was said", () => {
    expect(normalizeDate("24/12")).toBe("--12-24");
  });
  test("calls a date that cannot exist ambiguous", () => {
    expect(normalizeDate("31/02/2026")).toBe("ambiguous");
  });
});
