// A play button and its wave. The wave is a drawing, not a reading of the sound.
import { useEffect, useRef, useState } from "react";
import { reportError } from "../sentry";
import { Icon } from "./icons";

const BARS = [5, 9, 14, 8, 18, 12, 6, 15, 20, 11, 7, 16, 10, 5, 13, 18, 9, 6, 12, 7];

export function Voice({ src, waiting }: { src: string | null | undefined; waiting?: string }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  useEffect(() => setPlaying(false), [src]);
  return (
    <div className="v">
      <button
        type="button" aria-label={playing ? "Pause" : "Play"} disabled={!src}
        onClick={() => {
          const a = audio.current!;
          if (playing) a.pause();
          else a.play().catch(reportError);
        }}
      >
        <Icon name={playing ? "pause" : "play"} size={20} />
      </button>
      <span aria-hidden="true">{BARS.map((h, i) => <i key={i} style={{ height: h }} />)}</span>
      {!src && waiting && <small>{waiting}</small>}
      {src && <audio ref={audio} src={src} preload="none" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} />}
    </div>
  );
}
