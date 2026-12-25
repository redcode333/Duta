// The talking photo, with the checked translation under it and the original
// words smaller below that. Words light up only if their times are real.
import { useEffect, useMemo, useRef, useState } from "react";
import { timeLine, type Heard } from "../shared/subtitles";

type Props = { src: string; line: string; original: string; words: Heard[] | null; onPlay: () => void };

export function VideoLetter({ src, line, original, words, onPlay }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [at, setAt] = useState(-1);
  const timed = useMemo(() => (words ? timeLine(line, words) : null), [line, words]);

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
          setPlaying(true);
          // The words are under the picture: bring both into view.
          video.current?.closest("article")?.scrollIntoView({ block: "center", behavior: "smooth" });
        }}
        onPause={() => setPlaying(false)}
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
