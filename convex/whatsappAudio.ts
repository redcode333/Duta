"use node";
// The audio half of WhatsApp: fetch a voice note someone sent, and send a voice
// note back, which must be Opus in OGG while our voices are MP3.
import { execFile } from "node:child_process";
import { chmod, copyFile, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { Photon } from "@photon-ai/api/2026-07-01";
import { v } from "convex/values";
import ffmpegPath from "ffmpeg-static";
import { internal } from "./_generated/api";
import { internalAction } from "./_generated/server";
import { WORDS } from "./chatWords";
import { photon, sendContent } from "./photon";

// Photon's client does the two calls that carry bytes.
function files() {
  const client = new Photon({ headers: { Authorization: `Bearer ${process.env.PHOTON_API_KEY}` } });
  return { client, id: process.env.PHOTON_PROJECT_ID! };
}

async function toOpus(audio: Uint8Array) {
  const dir = await mkdtemp(join(tmpdir(), "audio-"));
  try {
    // The packaged binary arrives without permission to run.
    const bin = join(dir, "ffmpeg");
    await copyFile(ffmpegPath as unknown as string, bin);
    await chmod(bin, 0o755);
    await writeFile(join(dir, "in"), audio);
    await promisify(execFile)(bin, [
      "-i", join(dir, "in"), "-vn", "-c:a", "libopus", "-b:a", "32k", "-ac", "1", "-ar", "48000", join(dir, "out.ogg"),
    ]);
    return new Uint8Array(await readFile(join(dir, "out.ogg")));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export const hear = internalAction({
  args: { linkId: v.id("chatLinks"), attachmentId: v.string(), key: v.string() },
  handler: async (ctx, { linkId, attachmentId, key }) => {
    try {
      const { client, id } = files();
      const audio = await client.projects.downloadAttachment({ path: { id, attachmentId } });
      const storageId = await ctx.storage.store(audio);
      await ctx.runMutation(internal.chat.spoken, { linkId, storageId, key });
    } catch (error) {
      console.error(`voice note not fetched: ${(error as Error).name}`);
      const to = await ctx.runQuery(internal.chat.voiceSender, { linkId });
      if (to) await ctx.runAction(internal.photon.say, { chat: to.chat, text: WORDS[to.language].lost, key });
    }
  },
});

// Long enough for WhatsApp to take a voice note; after that the text goes anyway.
const WAIT_TRIES = 20;

export const deliver = internalAction({
  args: {
    chat: v.object({ spaceId: v.string(), senderId: v.string() }),
    renderId: v.id("renders"),
    tell: v.optional(v.object({ chat: v.object({ spaceId: v.string(), senderId: v.string() }), language: v.string() })),
  },
  handler: async (ctx, { chat, renderId, tell }) => {
    const out = await ctx.runQuery(internal.chat.outgoing, { renderId });
    if (!out) return;
    if (out.audioUrl) {
      try {
        const mp3 = new Uint8Array(await (await fetch(out.audioUrl)).arrayBuffer());
        const { client, id } = files();
        const file = await client.projects.uploadAttachment({
          path: { id },
          body: new File([await toOpus(mp3)], "voice.ogg", { type: "audio/ogg" }),
        });
        const sent = await sendContent(chat, { type: "voice", attachmentId: file.id }, `voice-${renderId}`);
        // A short text overtakes audio, so it waits until the voice has landed.
        for (let tries = 0; tries < WAIT_TRIES; tries++) {
          const { status } = await photon(`/messages/${sent.id}`);
          if (status === "delivered" || status === "failed") break;
          await new Promise((resolve) => setTimeout(resolve, 1000));
        }
      } catch (error) {
        console.error(`voice note not sent: ${(error as Error).message}`);
      }
    }
    const text = out.original === out.translation ? out.translation : `${out.translation}\n\n${out.original}`;
    // With its retries, and the sender told if it never gets through.
    await ctx.runAction(internal.photon.say, { chat, text, key: `text-${renderId}`, tell });
  },
});
