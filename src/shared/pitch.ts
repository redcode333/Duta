// How high or low somebody speaks, measured on their own device from what they
// just recorded. It only picks which ready-made voice is offered first: a low
// voice gets the man's, a high one the woman's, and they can change it.
export type Voice = "man" | "woman";

const LOWEST = 65; // Hz
const HIGHEST = 400;
// Men mostly speak at 85 to 155 Hz and women at 165 to 255 Hz.
const BETWEEN = 160;

// The middle pitch of the parts where a voice is sounding, or nothing if there
// is too little voice to tell.
export function pitchOf(samples: Float32Array, rate: number): number | undefined {
  const size = Math.round(rate * 0.05);
  const [first, last] = [Math.floor(rate / HIGHEST), Math.ceil(rate / LOWEST)];
  const frames: { at: number; power: number }[] = [];
  for (let at = 0; at + size + last < samples.length; at += size) {
    let power = 0;
    for (let i = at; i < at + size; i++) power += samples[i] * samples[i];
    frames.push({ at, power });
  }
  // The loud half: the rest is pauses and room noise.
  frames.sort((a, b) => b.power - a.power);
  const found: number[] = [];
  for (const { at, power } of frames.slice(0, Math.min(80, Math.ceil(frames.length / 2)))) {
    if (power / size < 1e-5) break;
    const like: number[] = [];
    for (let lag = first; lag <= last; lag++) {
      let same = 0;
      let other = 0;
      for (let i = at; i < at + size; i++) {
        same += samples[i] * samples[i + lag];
        other += samples[i + lag] * samples[i + lag];
      }
      like.push(same / Math.sqrt(power * other || 1));
    }
    const best = Math.max(...like);
    if (best < 0.6) continue; // a hiss or a click, not a voice
    // The first strong peak: later ones are the same wave counted twice.
    const peak = like.findIndex((v, i) => v > best * 0.9 && v >= (like[i - 1] ?? -1) && v >= (like[i + 1] ?? -1));
    if (peak > 0) found.push(rate / (first + peak));
  }
  if (found.length < 6) return undefined;
  found.sort((a, b) => a - b);
  return found[Math.floor(found.length / 2)];
}

export const voiceFor = (pitch: number | undefined): Voice | undefined => (pitch === undefined ? undefined : pitch < BETWEEN ? "man" : "woman");

const RATE = 16_000;
export async function voiceIn(recording: Blob): Promise<Voice | undefined> {
  try {
    const heard = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await recording.arrayBuffer());
    return voiceFor(pitchOf(heard.getChannelData(0), RATE));
  } catch {
    // It is only a first guess: the recording is sent all the same.
    return undefined;
  }
}
