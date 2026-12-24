// Nicknames are unique in a group, and two that look or sound nearly the same
// count as the same.
const LONGEST = 24;
const RESERVED = ["everyone", "everybody", "all", "admins", "admin", "you", "me", "duta", "dūta"];

// What the person typed, tidied; null if it cannot be a nickname.
export function tidyName(typed: string): string | null {
  const name = typed.normalize("NFC").trim().replace(/\s+/g, " ");
  if (!name || [...name].length > LONGEST) return null;
  // Letters in any script, their marks, numbers, spaces, hyphens and apostrophes.
  if (!/^[\p{L}\p{N}][\p{L}\p{M}\p{N} '’.-]*$/u.test(name)) return null;
  return RESERVED.includes(name.toLowerCase()) ? null : name;
}

// How it looks: case, accents, punctuation, doubled letters and look-alikes gone.
export function lookKey(name: string): string {
  return name
    .normalize("NFKD")
    // Latin accents only: in Hindi or Arabic a mark changes the name.
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]/gu, "")
    .replace(/0/g, "o")
    .replace(/[1|]/g, "l")
    .replace(/rn/g, "m")
    .replace(/vv/g, "w")
    .replace(/(\p{L})\1+/gu, "$1");
}

// How it sounds, roughly, for names in Latin letters.
export function soundKey(name: string): string {
  return lookKey(name)
    .replace(/ph/g, "f")
    .replace(/ck|c|q/g, "k")
    .replace(/z/g, "s")
    .replace(/ee|ea|y/g, "i")
    .replace(/oo|ou/g, "u")
    .replace(/(?<=.)h/g, "")
    .replace(/(\p{L})\1+/gu, "$1");
}

// One letter added, dropped, changed or swapped with its neighbour.
function oneApart(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return (
    a.slice(i + 1) === b.slice(i + 1) ||
    a.slice(i) === b.slice(i + 1) ||
    a.slice(i + 1) === b.slice(i) ||
    (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
  );
}

export function tooAlike(a: string, b: string): boolean {
  const [x, y] = [lookKey(a), lookKey(b)];
  if (x === y || soundKey(a) === soundKey(b)) return true;
  // Short names differ by one letter all the time: Mei and Kai are not alike.
  return Math.min(x.length, y.length) >= 5 && oneApart(x, y);
}
