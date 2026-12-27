// The talking photo, with the checked translation under it and the original
// words smaller below that. Words light up only if their times are real.
import { useEffect, useMemo, useRef, useState } from "react";
import { timeLine, type Heard } from "../shared/subtitles";

type Props = { src: string; line: string; original: string; words: Heard[] | null; onPlay: () => void; onMove?: (on: boolean, at: number) => void; follow?: { on: boolean; at: number; since: number } | null };

export function VideoLetter({ src, line, original, words, onPlay, onMove, follow }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [at, setAt] = useState(-1);
  const timed = useMemo(() => (words ? timeLine(line, words) : null), [line, words]);

  // A copy of the phone in somebody's hand does what that phone does, without sound.
  useEffect(() => {
    const copy = video.current;
    if (!follow || !copy) return;
    copy.muted = true;
    copy.currentTime = follow.at;
    if (follow.on) void copy.play().catch(() => {});
    else copy.pause();
  }, [follow?.since]); // eslint-disable-line react-hooks/exhaustive-deps

  // timeupdate fires only a few times a second, too slow for single words.
  useEffect(() => {
    if (!playing) return;
    let frame = requestAnimationFrame(function tick() {
      setAt((video.current?.currentTime ?? 0) * 1000);
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  return (
    <>
      <video
        ref={video}
        src={src}
        controls
        playsInline
        preload="metadata"
        onPlay={() => {
          onPlay();
          onMove?.(true, video.current!.currentTime);
          setPlaying(true);
          // The words are under the picture: bring both into view.
          // Only this page is moved: scrollIntoView would also move the one it is shown in.
          const card = video.current!.closest("article")!.getBoundingClientRect();
          scrollBy({ top: card.top + card.height / 2 - innerHeight / 2, behavior: "smooth" });
        }}
        onPause={() => { setPlaying(false); onMove?.(false, video.current!.currentTime); }}
        onSeeked={() => { if (video.current!.paused) return; onMove?.(true, video.current!.currentTime); }}
        onEnded={() => setAt(-1)}
      />
      <p className="line" dir="auto">
        {timed
          ? timed.map((word, i) => (
              <span key={i} data-now={at >= word.start && at < word.end ? "" : undefined}>{word.text}</span>
            ))
          : line}
      </p>
      {original && <p className="original" dir="auto">{original}</p>}
    </>
  );
}
