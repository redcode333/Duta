// The pitch of a recording, measured on this device.
import type { Voice } from "../../convex/lib/models";
import { pitchOf, voiceFor } from "../../convex/lib/pitch";

export { pitchOf, voiceFor, type Voice };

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
