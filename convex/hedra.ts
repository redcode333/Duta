"use node";
// Voice and talking photos for passed messages: submit a Hedra job, hear back by
// signed webhook, and copy the result into Convex storage before Hedra's link
// expires.
import { createHash, createPublicKey, verify } from "node:crypto";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalAction, type ActionCtx } from "./_generated/server";
import { finalCharge, HttpError, notCharged, takeBudget, untilThrough } from "./limits";
import { backupVoice, VIDEO_MODEL, VIDEO_PROMPT, VOICE_MODEL, voiceCeilingCents } from "./lib/models";
import { NO_MORE_VIDEOS } from "./video";

const API = "https://api.hedra.com/v3";
const BACKSTOP_MS = 30_000;
const BACKSTOP_TRIES = 6;
// A video takes minutes, not seconds.
const VIDEO_BACKSTOP_TRIES = 40;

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
    throw new HttpError(response.status, `Hedra ${path} failed: ${response.status} ${(await response.text()).slice(0, 300)}`);
  }
  return response.json();
}

// Called by the translation step itself, so no second action has to start up.
// It records its own failure and never throws: voice must not stop the text.
export async function startVoice(ctx: ActionCtx, draftId: Id<"voiceDrafts">) {
  try {
    const job = await ctx.runQuery(internal.voice.job, { draftId });
    if (job.discarded || job.settled || job.hedraJobId) return;
    // Fails here, before any money is held, if there is no key to ask with.
    headers();
    const held = await takeBudget(ctx, voiceCeilingCents(job.text));
    const say = (voiceId: string, key: string) => hedra(`/models/${VOICE_MODEL}`, {
      method: "POST",
      body: JSON.stringify({
        input: {
          text: job.text,
          voice_id: voiceId,
          language: job.language === "tl" ? "fil" : job.language,
        },
        // A repeated submit for this draft is the same job, not a second charge.
        idempotency_key: key,
        webhook: `${process.env.CONVEX_SITE_URL}/api/hedra`,
      }),
    });
    const { job_id: hedraJobId } = await say(job.voiceId, `duta-voice-${draftId}`).catch((error) => {
      // The voice itself may be gone: another says it. A refusal costs nothing.
      if (!(error instanceof HttpError) || ![400, 404, 422].includes(error.status)) throw error;
      return say(backupVoice(job.voiceId), `duta-voice-${draftId}-2`);
    }).catch(async (error) => {
      // Only a refusal is certainly free. After no answer or a server error the
      // job may exist and be charged, so the money stays held until tomorrow.
      if (notCharged(error)) await untilThrough(() => ctx.runMutation(internal.limits.settle, { held, actualCents: 0 }));
      throw error;
    });
    await ctx.runMutation(internal.voice.started, { draftId, hedraJobId, held });
    await ctx.scheduler.runAfter(BACKSTOP_MS, internal.hedra.collectVoice, { draftId, tries: 1 });
  } catch (error) {
    await untilThrough(() => ctx.runMutation(internal.voice.finished, { draftId, costCents: 0, error: String(error) }));
  }
}

// A voice for words that needed no translation.
export const voiceOnly = internalAction({
  args: { draftId: v.id("voiceDrafts") },
  handler: async (ctx, { draftId }) => startVoice(ctx, draftId),
});

// Read the job and, if it is over, keep its audio. The webhook calls this at
// once; a scheduled backstop calls it in case the webhook never arrives.
export const collectVoice = internalAction({
  args: { draftId: v.id("voiceDrafts"), tries: v.optional(v.number()) },
  handler: async (ctx, { draftId, tries }) => {
    const { hedraJobId, settled, holding, discarded } = await ctx.runQuery(internal.voice.job, { draftId });
    if (!hedraJobId || (settled && !holding)) return;
    const last = tries !== undefined && tries >= BACKSTOP_TRIES;
    const again = async () => {
      if (tries !== undefined && !last) {
        await ctx.scheduler.runAfter(BACKSTOP_MS, internal.hedra.collectVoice, { draftId, tries: tries + 1 });
      }
    };
    // Kept outside the try: a known charge is settled even if the rest fails.
    let costCents = 0;
    let chargedCents: number | undefined;
    try {
      const result = await hedra(`/jobs/${hedraJobId}`);
      costCents = (result.cost ?? 0) * 100;
      chargedCents = finalCharge(result);
      const output = result.outputs?.[0];
      // Given up on earlier, and only now is the charge known.
      if (settled) {
        if (chargedCents !== undefined) {
          await untilThrough(() => ctx.runMutation(internal.voice.finished, { draftId, costCents, chargedCents }));
        }
        return;
      }
      // Audio nobody may hear is not even downloaded.
      if (result.status === "COMPLETED" && output?.url && !discarded) {
        const file = await fetch(output.url, { signal: AbortSignal.timeout(60_000) });
        if (!file.ok) throw new Error(`could not download the audio: ${file.status}`);
        const audioStorageId = await ctx.storage.store(await file.blob());
        await untilThrough(() => ctx.runMutation(internal.voice.finished, { draftId, audioStorageId, costCents, chargedCents }));
      } else if (["COMPLETED", "FAILED", "CANCELLED"].includes(result.status) || last) {
        const error = result.error?.message ?? `voice job ${result.status}`;
        await untilThrough(() => ctx.runMutation(internal.voice.finished, { draftId, costCents, chargedCents, error }));
      } else {
        await again();
      }
    } catch (error) {
      // If the charge is unknown here it stays held; a later webhook settles it.
      if (last && !settled) {
        await untilThrough(() => ctx.runMutation(internal.voice.finished, { draftId, costCents, chargedCents, error: String(error) }));
      } else await again();
    }
  },
});

// Hand a stored file to Hedra. The link it returns is good for an hour.
async function upload(ctx: ActionCtx, storageId: Id<"_storage">) {
  const file = await ctx.storage.get(storageId);
  if (!file) throw new Error("a file for the video is missing from storage");
  const form = new FormData();
  form.append("file", file, "input");
  // No Content-Type of our own: fetch has to write the boundary into it.
  const response = await fetch(`${API}/files`, {
    method: "POST",
    headers: { Authorization: headers().Authorization },
    body: form,
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) {
    throw new HttpError(response.status, `Hedra /files failed: ${response.status} ${(await response.text()).slice(0, 300)}`);
  }
  const { url } = await response.json();
  return { source: "url", url };
}

// Scheduled once the checked audio is on the render. It records its own failure
// and never throws: the message has already arrived without it.
export const startVideo = internalAction({
  args: { renderId: v.id("renders") },
  handler: async (ctx, { renderId }) => {
    const job = await ctx.runMutation(internal.video.claim, { renderId });
    if (!job) return;
    const { jobId } = job;
    let refused = false;
    try {
      const input = {
        aspect_ratio: "9:16",
        resolution: job.resolution,
        prompt: VIDEO_PROMPT,
        start_image: await upload(ctx, job.photoStorageId),
        audio: await upload(ctx, job.audioStorageId),
      };
      // Hedra prices this exact input, and that much of the cap is held.
      const { cost } = await hedra(`/models/${VIDEO_MODEL}/estimate`, {
        method: "POST",
        body: JSON.stringify({ input }),
      });
      if (!(await ctx.runMutation(internal.video.hold, { jobId, cents: cost * 100 }))) {
        await untilThrough(() => ctx.runMutation(internal.video.finished, { jobId, costCents: 0, error: NO_MORE_VIDEOS }));
        return;
      }
      const { job_id: hedraJobId } = await hedra(`/models/${VIDEO_MODEL}`, {
        method: "POST",
        body: JSON.stringify({
          input,
          idempotency_key: `duta-video-${renderId}`,
          webhook: `${process.env.CONVEX_SITE_URL}/api/hedra`,
        }),
      }).catch((error) => {
        refused = notCharged(error);
        throw error;
      });
      await ctx.runMutation(internal.video.started, { jobId, hedraJobId });
      await ctx.scheduler.runAfter(0, internal.assemblyai.timeWords, { jobId });
      await ctx.scheduler.runAfter(BACKSTOP_MS, internal.hedra.collectVideo, { jobId, tries: 1 });
    } catch (error) {
      console.warn(`video failed: ${String(error)}`);
      // Nothing is held if the upload or the price failed, and a refused job was
      // not charged. After no answer or a server error to the submit itself it
      // may have been, so that money stays held until tomorrow.
      const chargedCents = refused ? 0 : undefined;
      await untilThrough(() => ctx.runMutation(internal.video.finished, { jobId, costCents: 0, chargedCents, error: String(error) }));
    }
  },
});

export const collectVideo = internalAction({
  args: { jobId: v.id("videoJobs"), tries: v.optional(v.number()) },
  handler: async (ctx, { jobId, tries }) => {
    const job = await ctx.runQuery(internal.video.job, { jobId });
    if (!job?.hedraJobId || (job.settled && !job.holding)) return;
    const last = tries !== undefined && tries >= VIDEO_BACKSTOP_TRIES;
    const again = async () => {
      if (tries !== undefined && !last) {
        await ctx.scheduler.runAfter(BACKSTOP_MS, internal.hedra.collectVideo, { jobId, tries: tries + 1 });
      }
    };
    // Kept outside the try: a known charge is settled even if the rest fails.
    let costCents = 0;
    let chargedCents: number | undefined;
    try {
      const result = await hedra(`/jobs/${job.hedraJobId}`);
      costCents = (result.cost ?? 0) * 100;
      chargedCents = finalCharge(result);
      const output = result.outputs?.[0];
      // Given up on earlier, and only now is the charge known.
      if (job.settled) {
        if (chargedCents !== undefined) {
          await untilThrough(() => ctx.runMutation(internal.video.finished, { jobId, costCents, chargedCents }));
        }
        return;
      }
      if (result.status === "COMPLETED" && output?.url) {
        const file = await fetch(output.url, { signal: AbortSignal.timeout(120_000) });
        if (!file.ok) throw new Error(`could not download the video: ${file.status}`);
        const videoStorageId = await ctx.storage.store(await file.blob());
        await untilThrough(() => ctx.runMutation(internal.video.finished, { jobId, videoStorageId, costCents, chargedCents }));
      } else if (["COMPLETED", "FAILED", "CANCELLED"].includes(result.status) || last) {
        const error = result.error?.message ?? `video job ${result.status}`;
        await untilThrough(() => ctx.runMutation(internal.video.finished, { jobId, costCents, chargedCents, error }));
      } else {
        await again();
      }
    } catch (error) {
      // If the charge is unknown here it stays held; a later webhook settles it.
      if (last && !job.settled) {
        await untilThrough(() => ctx.runMutation(internal.video.finished, { jobId, costCents, chargedCents, error: String(error) }));
      } else await again();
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
    const draftId = await ctx.runQuery(internal.voice.draftForJob, { hedraJobId: String(hedraJobId) });
    if (draftId) {
      await ctx.scheduler.runAfter(0, internal.hedra.collectVoice, { draftId });
      return 200;
    }
    const jobId = await ctx.runQuery(internal.video.jobForHedra, { hedraJobId: String(hedraJobId) });
    // Not saved yet: a non-2xx answer makes Hedra try again shortly.
    if (!jobId) return 404;
    await ctx.scheduler.runAfter(0, internal.hedra.collectVideo, { jobId });
    return 200;
  },
});
