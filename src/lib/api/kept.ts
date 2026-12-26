import { FEEDS_STALE_EVENT } from "./feed";
import { MODERATION_CHANGED_EVENT } from "./client";
import { subscribeToSession } from "./session";

/**
 * What Explore loaded, kept in memory for a while so opening it again, or a hashtag it lists, shows at once.
 * It belongs to the signed-in account and to what that account hides: all of it goes when the session changes, when
 * the feeds are marked stale (a follow, label settings) and when a block, mute or filter changes.
 */

/** Younger than this it is shown as it is; older, it is shown and asked for again. */
export const FRESH_MS = 60_000;
/** Older than this it isn't shown. */
export const KEEP_MS = 15 * 60_000;
const MOST_KEPT = 60;
const PREFETCHES_AT_ONCE = 2;

type Kept = { value: unknown; at: number };
const kept = new Map<string, Kept>();
const running = new Map<string, Promise<unknown>>();
let waiting: { key: string; load: () => Promise<unknown> }[] = [];
let prefetching = 0;
let generation = 0;

export function forgetKept() {
  generation += 1;
  kept.clear();
  running.clear();
  waiting = [];
}
if (typeof window !== "undefined") {
  subscribeToSession(forgetKept);
  window.addEventListener(FEEDS_STALE_EVENT, forgetKept);
  window.addEventListener(MODERATION_CHANGED_EVENT, forgetKept);
}

/** What was loaded for this key, if it isn't too old to show; fresh when it needn't be asked for again. */
export function peekKept<T>(key: string): { value: T; fresh: boolean } | null {
  const entry = kept.get(key);
  const age = entry ? Date.now() - entry.at : Infinity;
  return entry && age < KEEP_MS ? { value: entry.value as T, fresh: age < FRESH_MS } : null;
}

/** Forgets one answer, so that it is asked for again when someone says so. */
export function dropKept(key: string) {
  kept.delete(key);
}

/** Loads and keeps the answer. Asked for the same key while a load runs, answers with that one. */
export function loadKept<T>(key: string, load: () => Promise<T>): Promise<T> {
  const known = running.get(key) as Promise<T> | undefined;
  if (known) return known;
  const askedIn = generation;
  const run = load().then((value) => {
    if (askedIn === generation) {
      kept.delete(key);
      kept.set(key, { value, at: Date.now() });
      if (kept.size > MOST_KEPT) kept.delete(kept.keys().next().value as string);
    }
    return value;
  }).finally(() => { if (running.get(key) === run) running.delete(key); });
  running.set(key, run);
  return run;
}

function prefetchNext() {
  while (prefetching < PREFETCHES_AT_ONCE) {
    const next = waiting.shift();
    if (!next) return;
    if (peekKept(next.key)?.fresh || running.has(next.key)) continue;
    prefetching += 1;
    // One that fails is loaded again, with its error shown, when it is opened.
    loadKept(next.key, next.load).catch(() => undefined).finally(() => { prefetching -= 1; prefetchNext(); });
  }
}

/** Loads ahead of being opened, a few at a time, what isn't kept yet. The first of the list goes first, before any left from an earlier list. */
export function prefetchKept(loads: { key: string; load: () => Promise<unknown> }[]) {
  // People who asked their browser to save data load only what they open.
  if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
  const keys = new Set(loads.map(({ key }) => key));
  waiting = [...loads, ...waiting.filter(({ key }) => !keys.has(key))].slice(0, MOST_KEPT / 2);
  prefetchNext();
}
