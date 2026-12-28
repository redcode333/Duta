// The backup of the landlord and grandma scenes: every message sent through the
// live backend as a visitor sends it, and saved exactly as it came back, with
// its voice and video. Shown, with its date, when a live one is not possible.
// Spends Hedra money, about 10 cents.
//   node --import ./scripts/tsImports.mjs scripts/saved-runs/sceneExamples.ts
import { ConvexHttpClient } from "convex/browser";
import { anyApi } from "convex/server";
import ffmpeg from "ffmpeg-static";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PAIR_SCENES } from "../../src/shared/scenes.ts";

const OUT = "convex/lib/sceneSaved.json";
const FOLDER = "public/media/scenes";
const url = readFileSync(".env.local", "utf8").match(/^VITE_CONVEX_URL=(\S+)/m)![1];
const client = new ConvexHttpClient(url);
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
mkdirSync(FOLDER, { recursive: true });

async function keep(from: string, name: string) {
  writeFileSync(join(FOLDER, name), Buffer.from(await (await fetch(from)).arrayBuffer()));
  return `/media/scenes/${name}`;
}

// The sample face, cut to the shape of a phone as the browser cuts it.
async function samplePhoto(demoCode: string) {
  const cut = join(mkdtempSync(join(tmpdir(), "duta-")), "face.jpg");
  execFileSync(ffmpeg as unknown as string, ["-v", "error", "-y", "-i", "public/art/tool-photo.webp", "-vf", "crop=trunc(ih*9/16/2)*2:ih", "-q:v", "2", cut]);
  const to = await client.mutation(anyApi.demo.uploadUrl, { demoCode });
  const response = await fetch(to, { method: "POST", headers: { "Content-Type": "image/jpeg" }, body: readFileSync(cut) });
  return { storageId: (await response.json()).storageId, consent: true };
}

const saved: Record<string, object> = {};
for (const scene of PAIR_SCENES) {
  const { demoCode } = await client.mutation(anyApi.demo.createSession, { letter: scene.letter });
  for (const [part, step] of Object.entries(scene.steps)) {
    const photo = step === "home" ? await samplePhoto(demoCode) : undefined;
    const messageId = await client.mutation(anyApi.show.run, { demoCode, step, photo });
    let found;
    for (let tries = 0; ; tries++) {
      await wait(1500);
      found = await client.query(anyApi.demo.getMessage, { demoCode, messageId });
      const [render] = found.renders;
      const { verdict } = found.message;
      if (verdict === "fail") break;
      if (verdict === "pass" && (photo ? render.videoUrl && render.words : render.audioUrl)) break;
      if (tries > 400 || render?.voiceError || render?.videoError) throw new Error(`${step}: ${render?.voiceError ?? render?.videoError ?? "too slow"}. Nothing saved.`);
    }
    const [render] = found.renders;
    if (found.message.recordedOn) throw new Error("this was itself a saved run: the budget is used up");
    if ((found.message.verdict === "fail") !== (part === "wrong")) throw new Error(`${step} did not go as the scene says it does. Nothing saved.`);
    saved[step] = {
      on: new Date().toISOString().slice(0, 10), translation: render.translation, back: render.backTranslation,
      ...(render.audioUrl && part !== "wrong" ? { audio: await keep(render.audioUrl, `${step}.mp3`) } : {}),
      ...(render.videoUrl ? { video: await keep(render.videoUrl, `${step}.mp4`), words: render.words } : {}),
      checks: found.checks.map((c: Record<string, unknown>) => ({ rule: c.rule, expected: c.expected, found: c.found, passed: c.passed })),
    };
    console.log(`${found.message.verdict} ${step} | ${render.translation} | ${render.backTranslation}`);
  }
}
writeFileSync(OUT, `${JSON.stringify(saved, null, 1)}\n`);
