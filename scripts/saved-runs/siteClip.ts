// Makes the website's talking photo through the same path as anyone's message,
// with the video at 720p. Spends Hedra money.
//   node scripts/saved-runs/siteClip.ts <photo.jpg> <deployment url> <deployment name> <out.mp4> [client|nanny|crew] [text]
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { ConvexHttpClient } from "convex/browser";
import { api } from "../../convex/_generated/api.js";

const [photo, url, deployment, out, letter = "client", text] = process.argv.slice(2);
if (!out) throw new Error("usage: siteClip.ts <photo.jpg> <url> <deployment> <out.mp4>");
const client = new ConvexHttpClient(url);
// The translation of this is the line the clip should say.
const TEXT = text ?? "We sign on Thursday, not Tuesday.";

const { demoCode } = await client.mutation(api.demo.createSession, { letter: letter as "client" | "nanny" | "crew" });
const uploadTo = await client.mutation(api.demo.uploadUrl, { demoCode });
const uploaded = await fetch(uploadTo, { method: "POST", headers: { "Content-Type": "image/jpeg" }, body: readFileSync(photo) });
const { storageId } = (await uploaded.json()) as { storageId: string };
const sent = execFileSync(
  process.execPath,
  [
    "node_modules/convex/bin/main.js", "run", "--deployment", deployment,
    "demo:sendForSite", JSON.stringify({ demoCode, text: TEXT, photoStorageId: storageId }),
  ],
  { encoding: "utf8" },
);
const messageId = JSON.parse(sent);

const deadline = Date.now() + 25 * 60_000;
for (;;) {
  const state = await client.query(api.demo.getMessage, { demoCode, messageId });
  const render = state?.renders[0];
  const done = render?.videoUrl && render.words;
  const stuck = state?.message.verdict === "fail" || render?.videoError || render?.voiceError;
  if (done || stuck || (render?.videoUrl && Date.now() - state!.stageTimes.videoReady > 60_000) || Date.now() > deadline) {
    const { message, stageTimes } = state!;
    console.log(JSON.stringify({
      demoCode,
      messageId,
      verdict: message.verdict,
      translation: render?.translation,
      back: render?.backTranslation,
      voiceJob: render?.hedraJobId,
      videoCents: render?.videoCents,
      videoMs: render?.videoMs,
      videoError: render?.videoError,
      words: render?.words,
      stages: Object.fromEntries(Object.entries(stageTimes).map(([k, at]) => [k, Math.round(at - stageTimes.received)])),
    }, null, 1));
    if (!render?.videoUrl) process.exit(1);
    writeFileSync(out, Buffer.from(await (await fetch(render.videoUrl)).arrayBuffer()));
    break;
  }
  await new Promise((resolve) => setTimeout(resolve, 2000));
}
