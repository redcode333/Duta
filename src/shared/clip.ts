// A short video of yourself, turned into what a talking photo needs: one still
// of your face and the sound of you speaking. The video itself never leaves the device.

import { pitchOf, voiceFor, type Voice } from "./pitch";

const LONGEST_S = 30;
const RATE = 16_000;
export const MAX_CLIP_BYTES = 80 * 1024 * 1024;

// 16-bit mono, which every browser can write and AssemblyAI reads. Thirty
// seconds stay under the server's limit of a million bytes.
export function toWav(samples: Float32Array, rate = RATE) {
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const word = (at: number, text: string) => [...text].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  word(0, "RIFF"); view.setUint32(4, 36 + samples.length * 2, true); word(8, "WAVEfmt ");
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  word(36, "data"); view.setUint32(40, samples.length * 2, true);
  samples.forEach((s, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 32767, true));
  return new Blob([view.buffer as ArrayBuffer], { type: "audio/wav" });
}

async function soundOf(file: Blob) {
  // Decoding at this rate also resamples to it.
  const context = new OfflineAudioContext(1, 1, RATE);
  const heard = await context.decodeAudioData(await file.arrayBuffer());
  const length = Math.min(heard.length, LONGEST_S * RATE);
  const mono = new Float32Array(length);
  for (let c = 0; c < heard.numberOfChannels; c++) {
    const channel = heard.getChannelData(c);
    for (let i = 0; i < length; i++) mono[i] += channel[i] / heard.numberOfChannels;
  }
  return { sound: toWav(mono), voice: voiceFor(pitchOf(mono, RATE)), seconds: length / RATE, cut: heard.length > length };
}

async function stillOf(file: Blob) {
  const video = document.createElement("video");
  const url = URL.createObjectURL(file);
  const until = (event: string) => new Promise<void>((done, failed) => {
    const late = setTimeout(() => failed(new Error(`the video gave no ${event}`)), 15_000);
    video.addEventListener(event, () => { clearTimeout(late); done(); }, { once: true });
    video.addEventListener("error", () => { clearTimeout(late); failed(new Error("the video could not be read")); }, { once: true });
  });
  try {
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.src = url;
    await until("loadeddata");
    // Past the first moment, which is often a blur or a hand on the button.
    video.currentTime = Math.min(0.6, (video.duration || 1) / 3);
    await until("seeked");
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d")!.drawImage(video, 0, 0);
    const still = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.92));
    if (!still) throw new Error("no still could be taken from the video");
    return new File([still], "still.jpg", { type: "image/jpeg" });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export type Clip = { still: File; sound: Blob; voice?: Voice; seconds: number; cut: boolean };
export async function readClip(file: Blob): Promise<Clip> {
  const [still, heard] = await Promise.all([stillOf(file), soundOf(file)]);
  return { still, ...heard };
}
