"use node";
// Voice for passed messages: submit a Hedra job, hear back by signed webhook,
// and copy the audio into Convex storage before Hedra's link expires.
import { createHash, createPublicKey, verify } from "node:crypto";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction } from "./_generated/server";
import { takeBudget } from "./limits";
import { VOICE_MODEL, voiceCeilingCents } from "./models";

const API = "https://api.hedra.com/v3";
const BACKSTOP_MS = 30_000;
const BACKSTOP_TRIES = 6;

function headers() {
  const key = process.env.HEDRA_API_KEY;
  if (!key) throw new Error("HEDRA_API_KEY is not set");
  return { Authorization: `Key ${key}`, "Content-Type": "application/json" };
}

async function hedra(path: string, init?: RequestInit) {
  const response = await fetch(`${API}${path}`, {
    ...init,
    headers: headers(),
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) {
    throw new Error(`Hedra ${path} failed: ${response.status} ${(await response.text()).slice(0, 300)}`);
  }
  return response.json();
}

export const submitVoice = internalAction({
  args: { renderId: v.id("renders") },
  handler: async (ctx, { renderId }) => {
    const job = await ctx.runQuery(internal.voice.job, { renderId });
    if (job.hedraJobId || job.done) return;
    await takeBudget(ctx, voiceCeilingCents(job.text));
    const { job_id: hedraJobId } = await hedra(`/models/${VOICE_MODEL}`, {
      method: "POST",
      body: JSON.stringify({
        input: {
          text: job.text,
          voice_id: job.voiceId,
          language: job.language === "tl" ? "fil" : job.language,
        },
        // A repeated submit for this render is the same job, not a second charge.
        idempotency_key: `duta-voice-${renderId}`,
        webhook: `${process.env.CONVEX_SITE_URL}/api/hedra`,
      }),
    });
    await ctx.runMutation(internal.voice.started, { renderId, hedraJobId });
    await ctx.scheduler.runAfter(BACKSTOP_MS, internal.hedra.collectVoice, { renderId, tries: 1 });
  },
});

// Read the job and, if it is over, keep its audio. The webhook calls this at
// once; a scheduled backstop calls it in case the webhook never arrives.
export const collectVoice = internalAction({
  args: { renderId: v.id("renders"), tries: v.optional(v.number()) },
  handler: async (ctx, { renderId, tries }) => {
    const { hedraJobId, done } = await ctx.runQuery(internal.voice.job, { renderId });
    if (done || !hedraJobId) return;
    const result = await hedra(`/jobs/${hedraJobId}`);
    const costCents = (result.cost ?? 0) * 100;
    const output = result.outputs?.[0];

    if (result.status === "COMPLETED" && output?.url) {
      const file = await fetch(output.url, { signal: AbortSignal.timeout(60_000) });
      if (!file.ok) throw new Error(`could not download the audio: ${file.status}`);
      const audioStorageId = await ctx.storage.store(await file.blob());
      await ctx.runMutation(internal.voice.finished, { renderId, audioStorageId, costCents });
      return;
    }
    const over = ["COMPLETED", "FAILED", "CANCELLED"].includes(result.status);
    if (over || (tries !== undefined && tries >= BACKSTOP_TRIES)) {
      await ctx.runMutation(internal.voice.finished, {
        renderId,
        costCents,
        error: result.error?.message ?? `voice job ${result.status}`,
      });
    } else if (tries !== undefined) {
      await ctx.scheduler.runAfter(BACKSTOP_MS, internal.hedra.collectVoice, { renderId, tries: tries + 1 });
    }
  },
});

let publicKey: ReturnType<typeof createPublicKey> | undefined;

async function hedraPublicKey() {
  if (!publicKey) {
    const { public_key } = await hedra("/webhooks/public-key");
    const x = Buffer.from(public_key, "base64").toString("base64url");
    publicKey = createPublicKey({ key: { kty: "OKP", crv: "Ed25519", x }, format: "jwk" });
  }
  return publicKey;
}

// Check Hedra's ed25519 signature before believing anything in the delivery.
// Returns the HTTP status to answer with.
export const receiveWebhook = internalAction({
  args: {
    body: v.bytes(),
    id: v.string(),
    timestamp: v.string(),
    event: v.string(),
    redelivery: v.string(),
    signature: v.string(),
  },
  handler: async (ctx, args): Promise<number> => {
    const age = Math.abs(Date.now() / 1000 - Number(args.timestamp));
    if (!(age <= 300)) return 401;
    const body = Buffer.from(args.body);
    const signed = [
      args.timestamp,
      args.id,
      args.event,
      args.redelivery,
      createHash("sha256").update(body).digest("hex"),
    ].join("\n");
    const genuine = verify(null, Buffer.from(signed), await hedraPublicKey(), Buffer.from(args.signature, "hex"));
    if (!genuine) return 401;

    const { job_id: hedraJobId } = JSON.parse(body.toString("utf8"));
    const renderId = await ctx.runQuery(internal.voice.renderForJob, { hedraJobId: String(hedraJobId) });
    // Not saved yet: a non-2xx answer makes Hedra try again shortly.
    if (!renderId) return 404;
    await ctx.scheduler.runAfter(0, internal.hedra.collectVoice, { renderId });
    return 200;
  },
});
