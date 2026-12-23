"use client";

import { useSyncExternalStore } from "react";
import { DEFAULT_PREFS, parsePrefs, type Prefs } from "@/lib/prefs";

const KEY = "imbalance-prefs";
const CHANGED = "imbalance:prefs";
let cache: { raw: string | null; prefs: Prefs } | null = null;
// Used when the browser blocks localStorage, so choices still work until the tab closes.
let memory: string | null = null;

function read(): Prefs {
  let raw = memory;
  try {
    raw = localStorage.getItem(KEY) ?? memory;
  } catch {}
  if (!cache || cache.raw !== raw) cache = { raw, prefs: parsePrefs(raw) };
  return cache.prefs;
}

function subscribe(fn: () => void) {
  window.addEventListener(CHANGED, fn);
  window.addEventListener("storage", fn);
  return () => {
    window.removeEventListener(CHANGED, fn);
    window.removeEventListener("storage", fn);
  };
}

export function savePrefs(change: Partial<Prefs>) {
  memory = JSON.stringify({ ...read(), ...change });
  try {
    localStorage.setItem(KEY, memory);
  } catch {}
  window.dispatchEvent(new Event(CHANGED));
}

/** This browser's choices. `ready` is false until the saved ones are read. */
export function usePrefs(): Prefs & { ready: boolean } {
  const prefs = useSyncExternalStore(subscribe, read, () => null);
  return { ...(prefs ?? DEFAULT_PREFS), ready: prefs !== null };
}
