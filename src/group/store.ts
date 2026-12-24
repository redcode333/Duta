// What this browser knows: one long random secret for each group it is in.
import { useSyncExternalStore } from "react";

export type Store = { secrets: string[]; current?: string; sample?: string[] };

const KEY = "duta-groups";
const listeners = new Set<() => void>();
let cached: { raw: string | null; value: Store } = { raw: null, value: { secrets: [] } };

function read(): Store {
  const raw = localStorage.getItem(KEY);
  if (raw !== cached.raw) cached = { raw, value: raw ? (JSON.parse(raw) as Store) : { secrets: [] } };
  return cached.value;
}

export function change(update: (old: Store) => Store) {
  localStorage.setItem(KEY, JSON.stringify(update(read())));
  listeners.forEach((l) => l());
}

export function useStore() {
  return useSyncExternalStore((l) => {
    listeners.add(l);
    window.addEventListener("storage", l);
    return () => {
      listeners.delete(l);
      window.removeEventListener("storage", l);
    };
  }, read);
}

export function makeSecret() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
}

export const keep = (secret: string) =>
  change((old) => ({ ...old, secrets: [...old.secrets.filter((s) => s !== secret), secret], current: secret }));

export const forget = (secret: string) =>
  change((old) => ({
    ...old,
    secrets: old.secrets.filter((s) => s !== secret),
    sample: old.sample?.includes(secret) ? undefined : old.sample,
    current: undefined,
  }));
