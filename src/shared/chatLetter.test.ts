// What lands in someone's own chat when a checked message is handed on.
import { expect, test } from "vitest";
import { LANGS } from "../group/words";
import { letterFor, messagesLink, onApple, phoneLink, scannable, SEND_ON, whatsAppLink } from "./chatLetter";

test("the words come first, then where to answer, both in the reader's language", () => {
  const link = phoneLink("https://duta.example", "abc");
  expect(letterFor("Kann am Freitag jemand kommen?", "de", link)).toBe(
    "Kann am Freitag jemand kommen?\n\nAntworten Sie in Ihrer Sprache:\nhttps://duta.example/phone.html?code=abc&chat=1",
  );
});

test("WhatsApp gets the whole text, and no number: the sender picks the chat", () => {
  const text = "50 € & 6 pm?\n#1 é 你好";
  const url = new URL(whatsAppLink(text));
  expect([url.host, url.pathname, url.searchParams.get("text")]).toEqual(["wa.me", "/", text]);
});

test("Messages gets the whole text and no recipient", () => {
  const text = "50 € & 6 pm?\n#1 é 你好";
  expect(messagesLink(text).startsWith("sms:?&body=")).toBe(true);
  expect(decodeURIComponent(messagesLink(text).split("body=")[1])).toBe(text);
});

test("a code stays readable: a long message gives way to its link", () => {
  const link = phoneLink("https://duta.example", "abc");
  expect(scannable(letterFor("Bis Freitag.", "de", link))).toContain("Bis");
  const long = letterFor("मैं कल आऊँगा। ".repeat(20), "hi", link);
  expect(scannable(long)).toBe(messagesLink(link));
});

test("Apple devices open Messages, the others are given a code", () => {
  expect(["Mozilla/5.0 (iPhone; CPU", "Mozilla/5.0 (Macintosh; Intel", "Mozilla/5.0 (Windows NT 10.0", "Mozilla/5.0 (Linux; Android 16"].map(onApple)).toEqual([true, true, false, false]);
});

test.each(LANGS.map((l) => [l]))("%s has every line in its own words", (lang) => {
  for (const [key, line] of Object.entries(SEND_ON[lang])) {
    expect(line.trim(), key).not.toBe("");
    if (lang !== "en") expect(line, key).not.toBe(SEND_ON.en[key as "answer"]);
  }
});
