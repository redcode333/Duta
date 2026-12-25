// The examples that write themselves before you do. Each is a real result from
// the live site; the last one was broken on purpose, to show it being held.
import { useEffect, useState } from "react";
import tools from "../tools/examples.json";
import type { Check } from "../view";
import type { Letter } from "../talk";
import saved from "./examples.json";
import { chips, held } from "./facts";

type Example = { said: string; translation: string; back: string; delivered: boolean; checks: Check[]; voice?: string };

const { tl: broken } = tools.tabletBroken.languages;
const { es, ar } = tools.wake.languages;
const EXAMPLES: Record<Letter | "someone", Example[]> = {
  nanny: [
    ...saved.map((e) => ({ ...e, voice: `/media/tools/rosa-${e.id}.mp3` })),
    { said: tools.tabletBroken.said, ...broken, checks: broken.failed.map((f) => ({ ...f, passed: false })) },
  ],
  client: [{ said: tools.wake.said, ...es, checks: [] }],
  crew: [{ said: tools.wake.said, ...ar, checks: [] }],
  someone: [],
};

// How far the example has got: letters typed, words heard, then the proof.
export type Shown = { example: Example; typed: number; heard: number; proof: 0 | 1 | 2 | 3 };

const whole = (example: Example): Shown => ({ example, typed: example.said.length, heard: 99, proof: 3 });

const start = (example: Example): Shown => ({ example, typed: 0, heard: 0, proof: 0 });

// Empty for someone you know: only you can write to them.
const NONE: Example = { said: "", translation: "", back: "", delivered: true, checks: [] };

export function useExamples(letter: Letter | "someone", running: boolean): Shown {
  const examples = EXAMPLES[letter];
  const [calm] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [shown, setShown] = useState<Shown>(() => (calm ? whole : start)(examples[0] ?? NONE));
  useEffect(() => {
    if (!running || !examples.length) return;
    if (calm) return setShown(whole(examples[0]));
    let timer = 0;
    const play = async () => {
      const wait = (ms: number) => new Promise<void>((done) => { timer = window.setTimeout(done, ms); });
      for (let n = 0; ; n = (n + 1) % examples.length) {
        const example = examples[n];
        const now = start(example);
        const show = (change: Partial<Shown>) => setShown({ ...Object.assign(now, change) });
        for (let i = 0; i <= example.said.length; i++) { show({ typed: i }); await wait(38); }
        await wait(500);
        for (let i = 1; i <= example.translation.split(" ").length; i++) { show({ heard: i }); await wait(70); }
        await wait(400);
        show({ proof: 1 });
        await wait(600);
        show({ proof: 2 });
        await wait(800);
        show({ proof: 3 });
        await wait(3600);
      }
    };
    void play();
    // The loop waits on this timer, so clearing it ends the loop.
    return () => clearTimeout(timer);
  }, [examples, running, calm]);
  return shown;
}

export const proofOf = (e: { back: string; checks: Check[]; delivered: boolean; mine?: string }) => ({
  back: e.back, chips: chips(e.checks, e.mine), delivered: e.delivered, result: e.delivered ? "Meaning checked. Delivered." : held(e.checks),
});
