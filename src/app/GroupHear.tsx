// The card on the right for a group: who it reached, language by language.
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { languageName } from "../group/words";
import saved from "../tools/examples.json";

type Line = { language: string; state: "sending" | "delivered" | "held" | "unchecked"; expected?: string; found?: string; text?: string | null };

function List({ lines }: { lines: Line[] }) {
  return (
    <ul className="langs">
      {lines.map((l) => (
        <li key={l.language} className={l.state === "held" || l.state === "unchecked" ? "no" : ""}>
          <span>
            {languageName(l.language, "en")}
            {l.text && <small lang={l.language} dir="auto">{l.text}</small>}
          </span>
          <em>
            {l.state === "sending" ? "Checking…" : l.state === "delivered" ? "Delivered" : l.state === "unchecked" ? "Not sent" : `Held: ${l.expected} came back as ${l.found}`}
          </em>
        </li>
      ))}
    </ul>
  );
}

const EXAMPLE: Line[] = Object.entries(saved.startBroken.languages).map(([language, l]) => {
  const [failed] = l.failed as { expected: string; found: string }[];
  return { language, text: l.delivered ? l.translation : null, state: l.delivered ? "delivered" : "held", ...failed };
});

export const GROUP_EXAMPLE = saved.startBroken.said;

export function GroupExample() {
  return (
    <section className="hear" aria-label="Example">
      <div className="hh"><b>What everyone hears</b><small>{EXAMPLE.length} languages</small></div>
      <List lines={EXAMPLE} />
      <p className="why">We broke the Korean on purpose, to show it being held.</p>
    </section>
  );
}

export function GroupSent({ secret, id, onAgain }: { secret: string; id: Id<"posts">; onAgain: (languages: string[], text: string) => void }) {
  const feed = useQuery(api.groupPosts.feed, { secret, paginationOpts: { numItems: 8, cursor: null } });
  const post = feed?.page.find((p) => p.id === id);
  if (!post) return <section className="hear"><p className="big soft">On its way…</p></section>;
  const heldIn = post.lines.filter((l) => l.state === "held" || l.state === "unchecked").map((l) => l.language);
  const people = post.lines.reduce((all, l) => all + l.people, 0);
  return (
    <section className="hear" aria-live="polite">
      <div className="hh"><b>{people ? `What ${people} people hear` : "Your message"}</b>{people > 0 && <small>{post.lines.length} languages</small>}</div>
      {post.text && <p className="said"><small>You said</small> {post.text}</p>}
      {post.state === "confirm" ? (
        <p className="why">This may be for one person, not everyone. Nothing was sent. Choose in the whole group.</p>
      ) : (
        <List lines={post.lines.map((l) => ({ ...l, expected: l.broke?.expected, found: l.broke?.found }))} />
      )}
      {post.note && <p className="why">{post.note}</p>}
      {post.state !== "sending" && heldIn.length > 0 && (
        <button type="button" className="btn" onClick={() => onAgain(heldIn, post.text)}>Say it again in {heldIn.map((l) => languageName(l, "en")).join(", ")}</button>
      )}
    </section>
  );
}
