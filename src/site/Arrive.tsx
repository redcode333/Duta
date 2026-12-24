// "They don't install anything." Only ways that work today.
import { useRef } from "react";
import { Picture, TOOLS, type Tool } from "../tools/catalogue";
import { useSay } from "../tools/say";
import { useNear } from "./near";

const WAYS: [tool: Tool["id"], name: string, words: string][] = [
  ["send", "A link", "It opens in any browser. They press play, then hold a button to answer."],
  ["group", "A group link", "Everyone joins with the same link, picks a language and gets your messages in it."],
  ["talk", "A photo that talks", "Add a photo, and the same link shows it saying your message."],
];

export function Arrive() {
  const t = useSay();
  const box = useRef<HTMLDivElement>(null);
  const near = useNear(box);
  return (
    <section className="sec" id="arrive" aria-labelledby="arrive-title">
      <h2 id="arrive-title">{t("They don’t install anything.")}</h2>
      <p className="ld">{t("You use Dūta. They open the link you send, in the chat you already have.")}</p>
      <div className="arrv" ref={box}>
        {WAYS.map(([id, name, words]) => (
          <article key={id}><Picture tool={TOOLS.find((tool) => tool.id === id)!} near={near} /><h3>{t(name)}</h3><p>{t(words)}</p></article>
        ))}
      </div>
    </section>
  );
}
