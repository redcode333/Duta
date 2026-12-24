// Nothing the group page can be told is left in English for someone who does
// not read it.
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { changeLine, LANGS, refusal } from "./words";

const source = ["groups", "invites", "groupPosts", "groupAccess", "limits"]
  .map((name) => readFileSync(new URL(`../../convex/${name}.ts`, import.meta.url), "utf8"))
  .join("\n");
const others = LANGS.filter((l) => l !== "en");

test("every refusal the server can send is translated", () => {
  const said = [...source.matchAll(/(?:ConvexError\(|const (?:GONE|SPENT|NOT_ALLOWED|REMOVED) = )(["`])(.+?)\1/g)]
    .map((m) => m[2].replace("${MAX_CHARACTERS}", "1000"))
    // WhatsApp's own two are not shown on the group page.
    .filter((m) => !/number/i.test(m) || /letters or numbers/.test(m));
  expect(said.length).toBeGreaterThan(30);
  for (const message of said) {
    for (const lang of others) expect([lang, refusal(message, lang)]).not.toEqual([lang, message]);
    expect(refusal(message, "en")).toBe(message);
  }
});

test("every line of who changed what is translated", () => {
  const whats = [...source.matchAll(/record\(ctx, caller, (.+?)(?:, [a-z]+\??\.nickname)?\);/g)].flatMap((m) =>
    [...m[1].matchAll(/"([^"]+)"/g)].map((q) => q[1]),
  );
  for (const key of ["messageEveryone", "messageChosen", "invite", "seeList"]) whats.push(`set ${key} to admins`, `set ${key} to everyone`);
  whats.push("set approval to true", "set approval to false");
  expect(whats.length).toBeGreaterThan(20);
  for (const what of whats) {
    for (const lang of others) {
      const line = changeLine("Asha", what, "Ravi", lang);
      expect(line).toContain("Asha");
      expect(line).not.toContain(what);
    }
  }
  expect(changeLine("Asha", "removed", "Ravi", "en")).toBe("Asha removed Ravi");
});
