// Hold to talk, and sending the recording: used by the laptop and the phone.
import { useMutation } from "convex/react";
import { ConvexError } from "convex/values";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import type { Lang } from "../group/words";
import { voiceIn, type Voice } from "./pitch";
import { toPortrait } from "./portrait";
import { reportError } from "../sentry";

const LONGEST_MS = 30_000;
const SHORTEST_MS = 400;

// A refusal from the backend is written for people. Anything else is reported.
export function plainError(error: unknown) {
  if (error instanceof ConvexError) return String(error.data);
  reportError(error);
  return "Something went wrong. Please try again.";
}

export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const MAX_PHOTO_BYTES = 8 * 1024 * 1024;

export function useSender(demoCode: string | undefined, side: "a" | "b") {
  const sendText = useMutation(api.demo.sendText);
  const sendAudio = useMutation(api.demo.sendAudio);
  const uploadUrl = useMutation(api.demo.uploadUrl);

  const upload = async (blob: Blob) => {
    const url = await uploadUrl({ demoCode: demoCode! });
    const response = await fetch(url, { method: "POST", headers: { "Content-Type": blob.type }, body: blob });
    if (!response.ok) throw new Error(`upload failed: ${response.status}`);
    const { storageId } = (await response.json()) as { storageId: Id<"_storage"> };
    return storageId;
  };
  // A photo is passed in only once its box is ticked.
  const withPhoto = async (file?: File) =>
    file ? { storageId: await upload(await toPortrait(file)), consent: true } : undefined;

  return {
    photo: withPhoto,
    // askFirst: it waits after the check until the sender says yes.
    // voice: the ready-made voice that says it. A recording is listened to for it.
    text: async (text: string, photo?: File, askFirst?: boolean, voice?: Voice) =>
      sendText({ demoCode: demoCode!, side, text, photo: await withPhoto(photo), askFirst, voice }),
    audio: async (blob: Blob, photo?: File, askFirst?: boolean, chosen?: Voice) => {
      const [storageId, voice] = await Promise.all([upload(blob), chosen ?? voiceIn(blob)]);
      return sendAudio({ demoCode: demoCode!, side, storageId, photo: await withPhoto(photo), askFirst, voice });
    },
  };
}

// Returns handlers for a button that records for as long as it is held.
export function useHold(done: (blob: Blob) => void, failed: (why: "microphone" | "short") => void) {
  const [recording, setRecording] = useState(false);
  const held = useRef(false);
  const recorder = useRef<MediaRecorder>(null);

  const stop = useCallback(() => {
    held.current = false;
    if (recorder.current?.state === "recording") recorder.current.stop();
  }, []);

  const start = useCallback(async () => {
    if (held.current) return;
    held.current = true;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      held.current = false;
      failed("microphone");
      return;
    }
    // Let go while the browser was still asking for the microphone.
    if (!held.current) return stream.getTracks().forEach((t) => t.stop());
    const made = new MediaRecorder(stream, { audioBitsPerSecond: 32_000 });
    const parts: Blob[] = [];
    const began = Date.now();
    const limit = setTimeout(stop, LONGEST_MS);
    made.ondataavailable = (e) => parts.push(e.data);
    made.onstop = () => {
      clearTimeout(limit);
      stream.getTracks().forEach((t) => t.stop());
      setRecording(false);
      if (Date.now() - began < SHORTEST_MS) failed("short");
      else done(new Blob(parts, { type: made.mimeType.split(";")[0] || "audio/webm" }));
    };
    recorder.current = made;
    made.start();
    setRecording(true);
  }, [done, failed, stop]);

  const button = {
    onPointerDown: (e: React.PointerEvent) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      void start();
    },
    onPointerUp: stop,
    onPointerCancel: stop,
    onKeyDown: (e: React.KeyboardEvent) => {
      if ((e.key === " " || e.key === "Enter") && !e.repeat) void start();
    },
    onKeyUp: (e: React.KeyboardEvent) => {
      if (e.key === " " || e.key === "Enter") stop();
    },
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  };
  return { recording, button };
}

// One session for each person and pair of languages, kept while this tab is open.
export type Letter = "client" | "nanny" | "crew" | "landlord" | "grandma";
// A room keeps a conversation apart from the others with the same person.
export function useSession(letter: Letter | "someone", mine: Lang = "en", theirs?: Lang, room = "") {
  const pair = [letter, mine, letter === "someone" && theirs, room].filter(Boolean).join("-");
  const create = useMutation(api.demo.createSession);
  const [codes, setCodes] = useState<Record<string, string>>({});
  const [error, setError] = useState<string>();
  const asked = useRef(new Set<string>());
  const stored = sessionStorage.getItem(`duta-${pair}`);
  const code = codes[pair] ?? stored ?? undefined;

  useEffect(() => {
    if (code || asked.current.has(pair)) return;
    asked.current.add(pair);
    setError(undefined);
    create({ letter, mine, theirs: letter === "someone" ? theirs : undefined }).then(
      ({ demoCode }) => {
        sessionStorage.setItem(`duta-${pair}`, demoCode);
        setCodes((old) => ({ ...old, [pair]: demoCode }));
      },
      (failure) => {
        asked.current.delete(pair);
        setError(plainError(failure));
      },
    );
  }, [pair, letter, mine, theirs, code, create]);

  // Someone else to talk to: they must not see what was said to the last one.
  const renew = () => {
    sessionStorage.removeItem(`duta-${pair}`);
    asked.current.delete(pair);
    setCodes(({ [pair]: _gone, ...others }) => others);
  };
  return { code, error, renew };
}
