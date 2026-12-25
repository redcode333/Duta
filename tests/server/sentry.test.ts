// What is reported to Sentry: how long each stage took, and what broke. Never
// what anyone said.
import { expect, test } from "vitest";
import { envelopeUrl, errorEvent, timingEvent } from "../../convex/sentry";

const message = {
  messageId: "m1",
  verdict: "pass",
  sourceLang: "en",
  stageTimes: { received: 1_000, translated: 3_000, textDelivered: 4_500, audioReady: 7_000 },
};

test("the DSN gives the address to send to", () => {
  expect(envelopeUrl("https://abc@o1.ingest.sentry.io/42")).toBe(
    "https://o1.ingest.sentry.io/api/42/envelope/?sentry_key=abc&sentry_version=7",
  );
  expect(envelopeUrl("not a dsn")).toBeNull();
});

test("each stage is a span that runs from the stage before it", () => {
  const event = timingEvent(message);
  expect(event.transaction).toBe("message");
  expect([event.start_timestamp, event.timestamp]).toEqual([1, 7]);
  expect(event.spans.map((s) => [s.op, s.start_timestamp, s.timestamp])).toEqual([
    ["stage.translated", 1, 3],
    ["stage.textDelivered", 3, 4.5],
    ["stage.audioReady", 4.5, 7],
  ]);
  expect(event.measurements.translated).toEqual({ value: 2000, unit: "millisecond" });
  expect(event.tags).toEqual({ verdict: "pass", sourceLang: "en" });
});

test("an error carries its text and the message id only", () => {
  const event = errorEvent("m1", "AssemblyAI refused the audio: 400");
  expect(event.exception.values[0].value).toContain("AssemblyAI");
  expect(event.tags).toEqual({ messageId: "m1" });
  expect(event.event_id).toMatch(/^[0-9a-f]{32}$/);
});
