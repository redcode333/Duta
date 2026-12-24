// The chat apps Dūta works inside, and the few things that differ between them.
import { v } from "convex/values";

export const chatApp = v.union(v.literal("whatsapp"), v.literal("imessage"));
export type ChatApp = typeof chatApp.type;

export const APP_NAME: Record<ChatApp, string> = { whatsapp: "WhatsApp", imessage: "iMessage" };

// What each app plays as a voice note: Opus in OGG, or AAC in M4A.
export const VOICE_NOTE: Record<ChatApp, { file: string; type: string; ffmpeg: string[] }> = {
  whatsapp: { file: "voice.ogg", type: "audio/ogg", ffmpeg: ["-c:a", "libopus", "-b:a", "32k", "-ac", "1", "-ar", "48000"] },
  imessage: { file: "voice.m4a", type: "audio/mp4", ffmpeg: ["-c:a", "aac", "-b:a", "64k", "-ac", "1", "-ar", "44100", "-movflags", "+faststart"] },
};

// Who someone is in an app, written the way Photon writes it: a phone number
// with its country code, or, in iMessage only, an Apple email address.
export function handleIn(app: ChatApp, typed: string) {
  const email = typed.trim().toLowerCase();
  if (app === "imessage" && /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 254) return email;
  const phone = typed.replace(/[\s().-]/g, "");
  return /^\+[1-9]\d{7,14}$/.test(phone) ? phone : null;
}
