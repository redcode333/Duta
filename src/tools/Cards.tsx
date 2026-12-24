// The glass cards. Movement writes straight to their styles; React only draws
// them again when another card comes to the front.
import { memo, type RefObject } from "react";
import { Picture, type Tool } from "./catalogue";
import { useSay } from "./say";

export const Cards = memo(function Cards({ tools, refs, front, spread, near, live, dimmed }: {
  tools: Tool[];
  refs: RefObject<(HTMLButtonElement | null)[]>;
  front: number;
  // All at once: every card can be reached with Tab.
  spread: boolean;
  near: boolean;
  live: boolean;
  dimmed: number | null;
}) {
  const t = useSay();
  return tools.map((tool, i) => {
    const on = i === front && !spread;
    return (
      <button
        key={tool.id} ref={(el) => { refs.current[i] = el; }} type="button" data-card={i} tabIndex={on || spread ? 0 : -1}
        className={`kc${on ? " live" : ""}${dimmed !== null && tool.category !== dimmed ? " dim" : ""}`}
        aria-label={`${t(tool.name)}. ${t(tool.line)}`}
      >
        <Picture tool={tool} live={live && on} near={near} />
        <i className="sheen"><b /></i>
        <span className="nm">{t(tool.name)}<i>{i + 1}</i></span>
      </button>
    );
  });
});
