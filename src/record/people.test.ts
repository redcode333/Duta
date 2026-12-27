// @vitest-environment node
import { beforeEach, expect, test, vi } from "vitest";
import { LANGS } from "../group/words";
import { letterOf, PEOPLE, remember, speaks } from "./people";

beforeEach(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
});

test("everyone has a language, and never the sender's own", () => {
  for (const mine of LANGS) for (const { id } of PEOPLE) expect(speaks(id, mine)).not.toBe(mine);
});

test("a changed language is remembered for that person only", () => {
  remember("mom", "ko");
  expect(speaks("mom", "en")).toBe("ko");
  expect(speaks("friend", "en")).toBe("ja");
});

test("a sample person is used only in the language they speak", () => {
  expect(letterOf("grandma", "es")).toBe("grandma");
  expect(letterOf("grandma", "fr")).toBe("someone");
  expect(letterOf("mom", "hi")).toBe("someone");
});

test("a browser without storage still works", () => {
  vi.stubGlobal("localStorage", { getItem: () => { throw new Error("closed"); }, setItem: () => { throw new Error("closed"); } });
  remember("mom", "ko");
  expect(speaks("mom", "en")).toBe("hi");
});
