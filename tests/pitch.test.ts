import { expect, test } from "vitest";
import { pitchOf, voiceFor } from "../src/shared/pitch";

const RATE = 16_000;
// A buzzing voice: a pitch, its overtones and a little breath.
const speak = (hz: number, seconds = 2, loud = 0.2) =>
  Float32Array.from({ length: RATE * seconds }, (_, i) => {
    const t = (i / RATE) * 2 * Math.PI * hz;
    const breath = ((i * 7919) % 101) / 101 - 0.5;
    return loud * (Math.sin(t) + 0.7 * Math.sin(2 * t) + 0.5 * Math.sin(3 * t) + 0.1 * breath) / 2;
  });

test.each([[90, "man"], [120, "man"], [150, "man"], [175, "woman"], [210, "woman"], [250, "woman"]] as const)("%i Hz gets a %s's voice", (hz, voice) => {
  const pitch = pitchOf(speak(hz), RATE)!;
  expect(Math.abs(pitch - hz)).toBeLessThan(5);
  expect(voiceFor(pitch)).toBe(voice);
});

test("silence, noise and a very short sound are not guessed at", () => {
  let seed = 1;
  const noise = Float32Array.from({ length: RATE * 2 }, () => ((seed = (seed * 48271) % 2147483647) / 2147483647 - 0.5) * 0.4);
  for (const samples of [new Float32Array(RATE), noise, speak(120, 0.1)]) expect(voiceFor(pitchOf(samples, RATE))).toBeUndefined();
});
