// The camera: a live picture, then one short recording. Nothing is sent from here.
import { useCallback, useEffect, useRef, useState } from "react";

export const LONGEST_S = 15;
const KINDS = ["video/mp4", "video/webm;codecs=vp8,opus", "video/webm"];

export function useCamera(done: (film: Blob) => void) {
  const [state, setState] = useState<"off" | "asking" | "live" | "recording" | "blocked">("off");
  const [seconds, setSeconds] = useState(0);
  const screen = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream>(null);
  const recorder = useRef<MediaRecorder>(null);
  const finished = useRef(done);
  useEffect(() => { finished.current = done; });
  // Goes up when the camera is closed, so an answer that comes late is dropped.
  const turn = useRef(0);

  const close = useCallback(() => {
    turn.current++;
    if (recorder.current?.state === "recording") { recorder.current.onstop = null; recorder.current.stop(); }
    recorder.current = null;
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    setState("off");
  }, []);
  useEffect(() => close, [close]);

  const open = useCallback(async () => {
    const mine = ++turn.current;
    setState("asking");
    try {
      const got = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } }, audio: true });
      if (mine !== turn.current) return got.getTracks().forEach((track) => track.stop());
      stream.current = got;
      if (screen.current) screen.current.srcObject = got;
      setState("live");
    } catch {
      if (mine === turn.current) setState("blocked");
    }
  }, []);

  const start = useCallback(() => {
    if (!stream.current) return;
    const type = KINDS.find((kind) => MediaRecorder.isTypeSupported(kind));
    const made = new MediaRecorder(stream.current, { mimeType: type, videoBitsPerSecond: 2_500_000 });
    const parts: Blob[] = [];
    made.ondataavailable = (e) => parts.push(e.data);
    made.onstop = () => {
      close();
      finished.current(new Blob(parts, { type: made.mimeType.split(";")[0] }));
    };
    recorder.current = made;
    made.start();
    setSeconds(0);
    setState("recording");
  }, [close]);
  const stop = useCallback(() => { if (recorder.current?.state === "recording") recorder.current.stop(); }, []);

  useEffect(() => {
    if (state !== "recording") return;
    const began = Date.now();
    const tick = setInterval(() => {
      const gone = (Date.now() - began) / 1000;
      setSeconds(gone);
      if (gone >= LONGEST_S) stop();
    }, 100);
    return () => clearInterval(tick);
  }, [state, stop]);

  return { state, seconds, screen, open, start, stop, close };
}
