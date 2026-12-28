// @vitest-environment edge-runtime
/// <reference types="vite/client" />
// A man is heard as a man: the sender's voice picks the ready-made voice and
// the grammar, and a retired voice does not leave them silent.
import actionRetrier from "@convex-dev/action-retrier/test";
import rateLimiter from "@convex-dev/rate-limiter/test";
import workflow from "@convex-dev/workflow/test";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api } from "../../convex/_generated/api";
import { VOICES } from "../../convex/lib/models";
import schema from "../../convex/schema";
import { LINES, standIn } from "./standIns";

const modules = import.meta.glob("../../convex/**/*.{ts,js}");
const asked: { voices: string[]; keys: string[]; prompts: string[] } = { voices: [], keys: [], prompts: [] };
let retired: string[] = [];

beforeEach(() => {
  vi.useFakeTimers();
  for (const key of ["HEDRA_API_KEY", "GEMINI_API_KEY", "GROQ_API_KEY"]) vi.stubEnv(key, "test");
  vi.stubEnv("HEDRA_DAILY_CAP_CENTS", "300");
  asked.voices = []; asked.keys = []; asked.prompts = []; retired = [];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const body = typeof init?.body === "string" ? JSON.parse(init.body) : {};
    if (url.includes("chat/completions")) asked.prompts.push(body.messages[0].content);
    if (!body.input?.voice_id) return standIn(url, init);
    asked.voices.push(body.input.voice_id);
    asked.keys.push(body.idempotency_key);
    if (retired.includes(body.input.voice_id)) return Response.json({ error: "unknown voice" }, { status: 400 });
    return Response.json({ job_id: `job_${asked.voices.length}` });
  });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

async function send(args: { voice?: "man" | "woman"; side?: "a" | "b"; text?: string }, letter: "grandma" | "landlord" = "grandma") {
  const t = convexTest(schema, modules);
  rateLimiter.register(t); workflow.register(t); actionRetrier.register(t);
  const { demoCode } = await t.mutation(api.demo.createSession, { letter });
  await t.mutation(api.demo.sendText, { demoCode, text: LINES[4].said, ...args });
  await t.finishAllScheduledFunctions(vi.runAllTimers);
}

test.each(["man", "woman"] as const)("a %s is given that voice and that grammar", async (voice) => {
  await send({ voice });
  expect(asked.voices[0]).toBe(VOICES[voice][0]);
  expect(asked.prompts.some((p) => p.includes(`The speaker is a ${voice}:`))).toBe(true);
});

test("with nothing to go by, nobody is called a man or a woman", async () => {
  await send({});
  expect(asked.voices[0]).toBe(VOICES.woman[0]);
  expect(asked.prompts.some((p) => p.includes("The speaker is a"))).toBe(false);
});

test("the landlord, Herr Weber, answers in a man's voice", async () => {
  await send({ side: "b", text: LINES[3].in.de }, "landlord");
  expect(asked.voices[0]).toBe(VOICES.man[0]);
});

test("a voice Hedra no longer has is replaced by the other of its kind, once", async () => {
  retired = [VOICES.man[0], VOICES.man[1]];
  await send({ voice: "man" });
  expect(asked.voices).toEqual([...VOICES.man]);
  expect(new Set(asked.keys).size).toBe(2);
});
