"use node";
// The audio half of the chat apps: fetch a voice note someone sent, and send one
// back in the form their app plays, while our voices are MP3.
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
import { chatApp, VOICE_NOTE, type ChatApp } from "./lib/chatApps";
import { WORDS } from "./lib/chatWords";
import type { Voice } from "./lib/models";
import { pitchOf, voiceFor } from "./lib/pitch";
import { photon, sendContent } from "./photon";

// Photon's client does the two calls that carry bytes.
function files() {
  const client = new Photon({ headers: { Authorization: `Bearer ${process.env.PHOTON_API_KEY}` } });
  return { client, id: process.env.PHOTON_PROJECT_ID! };
}

const voiceNote = (audio: Uint8Array, app: ChatApp) => convert(audio, VOICE_NOTE[app]);

// A man's voice note is answered for in a man's voice. It is only a guess, so the
// message goes on without it.
const RATE = 16_000;
export async function voiceIn(audio: Uint8Array): Promise<Voice | undefined> {
  try {
    const raw = await convert(audio, { file: "out.raw", ffmpeg: ["-f", "s16le", "-ac", "1", "-ar", String(RATE)] });
    const heard = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
    return voiceFor(pitchOf(Float32Array.from({ length: raw.byteLength >> 1 }, (_, i) => heard.getInt16(i * 2, true) / 32768), RATE));
  } catch {
    return undefined;
  }
}

async function convert(audio: Uint8Array, { file, ffmpeg }: { file: string; ffmpeg: string[] }) {
  const dir = await mkdtemp(join(tmpdir(), "audio-"));
  try {
    // The packaged binary arrives without permission to run.
    const bin = join(dir, "ffmpeg");
    await copyFile(ffmpegPath as unknown as string, bin);
    await chmod(bin, 0o755);
    await writeFile(join(dir, "in"), audio);
    await promisify(execFile)(bin, ["-i", join(dir, "in"), "-vn", ...ffmpeg, join(dir, file)]);
    return new Uint8Array(await readFile(join(dir, file)));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export const hear = internalAction({
  args: { app: chatApp, linkId: v.id("chatLinks"), attachmentId: v.string(), key: v.string() },
  handler: async (ctx, { app, linkId, attachmentId, key }) => {
    try {
      const { client, id } = files();
      const audio = await client.projects.downloadAttachment({ path: { id, attachmentId } });
      // An iPhone records in a form of its own; WhatsApp's is already the one we use.
      const bytes = new Uint8Array(await audio.arrayBuffer());
      const [ours, voice] = await Promise.all([
        app === "whatsapp" ? audio : voiceNote(bytes, "whatsapp").then((note) => new Blob([note], { type: VOICE_NOTE.whatsapp.type })),
        voiceIn(bytes),
      ]);
      const storageId = await ctx.storage.store(ours);
      await ctx.runMutation(internal.chat.spoken, { linkId, storageId, key, voice });
    } catch (error) {
      console.error(`voice note not fetched: ${(error as Error).name}`);
      const to = await ctx.runQuery(internal.chat.voiceSender, { linkId });
      if (to) await ctx.runAction(internal.photon.say, { chat: to.chat, text: WORDS[to.language].lost, key });
    }
  },
});

// Long enough for the app to take a voice note; after that the text goes anyway.
const WAIT_TRIES = 20;

export const deliver = internalAction({
  args: {
    app: chatApp,
    chat: v.object({ spaceId: v.string(), senderId: v.string() }),
    renderId: v.id("renders"),
    tell: v.optional(v.object({ chat: v.object({ spaceId: v.string(), senderId: v.string() }), language: v.string() })),
  },
  handler: async (ctx, { app, chat, renderId, tell }) => {
    const out = await ctx.runQuery(internal.chat.outgoing, { renderId });
    if (!out) return;
    if (out.audioUrl) {
      try {
        const mp3 = new Uint8Array(await (await fetch(out.audioUrl)).arrayBuffer());
        const { client, id } = files();
        const file = await client.projects.uploadAttachment({
          path: { id },
          body: new File([await voiceNote(mp3, app)], VOICE_NOTE[app].file, { type: VOICE_NOTE[app].type }),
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
