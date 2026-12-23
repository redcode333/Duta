// Reading what the language models send back. A reply that is not exactly the
// shape we asked for is rejected, so a half-answer can never reach the check.
import type { Facts } from "./check";

export type Translation = { translation: string };

export type OriginalFacts = { facts: Facts };

export type BackTranslation = {
  backTranslation: string;
  backFacts: Facts;
  translationFormal: boolean | null;
};

type Json = Record<string, unknown>;

function object(value: unknown, what: string): Json {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`${what} must be an object`);
  }
  return value as Json;
}

function list<T>(value: unknown, what: string, item: (value: unknown) => T): T[] {
  if (!Array.isArray(value)) throw new Error(`${what} must be a list`);
  return value.map(item);
}

function text(value: unknown, what: string): string {
  if (typeof value !== "string" || !value.trim()) throw new Error(`${what} must be text`);
  return value;
}

function number(value: unknown, what: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) throw new Error(`${what} must be a number`);
  return value;
}

function flag(value: unknown): boolean {
  if (typeof value !== "boolean") throw new Error("negated must be true or false");
  return value;
}

function items<T>(value: unknown, what: string, read: (value: unknown, what: string) => T) {
  return list(value, what, (entry) => {
    const raw = object(entry, what);
    return { value: read(raw.value, what), negated: flag(raw.negated) };
  });
}

function facts(value: unknown): Facts {
  const raw = object(value, "facts");
  return {
    negations: list(raw.negations, "negations", (entry) => {
      const { action, negated } = object(entry, "negation");
      return { action: text(action, "action"), negated: flag(negated) };
    }),
    numbers: items(raw.numbers, "numbers", number),
    money: list(raw.money, "money", (entry) => {
      const { amount, currency, negated } = object(entry, "money");
      return { amount: number(amount, "amount"), currency: text(currency, "currency"), negated: flag(negated) };
    }),
    dates: items(raw.dates, "dates", text),
    times: items(raw.times, "times", text),
    names: items(raw.names, "names", text),
    sentenceCount: number(raw.sentenceCount, "sentenceCount"),
  };
}

function reply(content: string): Json {
  const bare = content.trim().replace(/^```(?:json)?\s*|\s*```$/g, "");
  return object(JSON.parse(bare), "reply");
}

export function parseTranslation(content: string): Translation {
  return { translation: text(reply(content).translation, "translation") };
}

export function parseOriginalFacts(content: string): OriginalFacts {
  const raw = reply(content);
  // The model sometimes sends the facts themselves, without the wrapper.
  return { facts: facts("facts" in raw ? raw.facts : raw) };
}

export function parseBackTranslation(content: string): BackTranslation {
  const raw = reply(content);
  const formal = raw.translationFormal;
  if (formal !== null && typeof formal !== "boolean") {
    throw new Error("translationFormal must be true, false or null");
  }
  return {
    backTranslation: text(raw.backTranslation, "backTranslation"),
    backFacts: facts(raw.backFacts),
    translationFormal: formal,
  };
}
