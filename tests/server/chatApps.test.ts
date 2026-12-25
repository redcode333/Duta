// What goes to each app is made with the real converter and checked by Photon's
// own rules for a message.
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import ffmpegPath from "ffmpeg-static";
import { expect, test } from "vitest";
import { handleIn, VOICE_NOTE, type ChatApp } from "../../convex/lib/chatApps";

const ffmpeg = ffmpegPath as unknown as string;
const about = (file: string) => {
  try {
    execFileSync(ffmpeg, ["-hide_banner", "-i", file], { stdio: "pipe" });
  } catch (error) {
    // With nothing to write it stops, having said what the file is.
    return String((error as { stderr: Buffer }).stderr);
  }
  return "";
};

test("one of our voices becomes a voice note each app can play, and an iPhone's becomes ours", () => {
  const dir = mkdtempSync(join(tmpdir(), "voice-"));
  const make = (from: string, app: ChatApp, name = VOICE_NOTE[app].file) => {
    execFileSync(ffmpeg, ["-v", "error", "-y", "-i", from, "-vn", ...VOICE_NOTE[app].ffmpeg, join(dir, name)]);
    return about(join(dir, name));
  };
  expect(make("public/media/tools/rosa-wake.mp3", "whatsapp")).toMatch(/Input #0, ogg[\s\S]*Audio: opus/);
  expect(make("public/media/tools/rosa-wake.mp3", "imessage")).toMatch(/Input #0, mov,mp4,m4a[\s\S]*Audio: aac/);
  // An iPhone keeps a voice message as Opus in a CAF file.
  const iphone = join(dir, "iphone.caf");
  execFileSync(ffmpeg, ["-v", "error", "-y", "-i", "public/media/tools/rosa-wake.mp3", "-c:a", "libopus", "-ar", "24000", "-ac", "1", iphone]);
  expect(about(iphone)).toMatch(/Input #0, caf/);
  expect(make(iphone, "whatsapp", "back.ogg")).toMatch(/Input #0, ogg[\s\S]*Audio: opus/);
});

test("who someone is, as each app writes it", () => {
  expect(handleIn("whatsapp", "+91 (98765) 432-10")).toBe("+919876543210");
  expect(handleIn("imessage", "+91 98765 43210")).toBe("+919876543210");
  expect(handleIn("imessage", " Dev@iCloud.com")).toBe("dev@icloud.com");
  for (const [app, typed] of [["whatsapp", "dev@icloud.com"], ["whatsapp", "98765 43210"], ["imessage", "dev@icloud"], ["imessage", "a b@c.com"], ["imessage", ""]] as const) {
    expect([typed, handleIn(app, typed)]).toEqual([typed, null]);
  }
});
