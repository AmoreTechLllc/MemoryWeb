import { useSyncExternalStore } from "react";
import { fetchForYouTaste, type TasteEvent, type TasteReason } from "./api/taste";
import { readApiSession, subscribeToSession } from "./api/session";
import type { Post } from "./api/types";
import { tasteFrom, type KnownChoice, type Taste } from "./forYouOrder";

/**
 * The signed-in account's choices with what For You is ordered by, kept in memory while Paper is open. A choice counts
 * from the tap on; what Memory has to add (a post's meaning) is read behind it.
 */
type Held = { user: number | undefined; /** An answer came, or none will for now. */ settled: boolean; choices: KnownChoice[]; interests: string[]; topics: string[]; days: number; taste: Taste | null };
const nothing = (): Held => ({ user: readApiSession()?.user.id, settled: false, choices: [], interests: [], topics: [], days: 90, taste: null });
/** Posts Memory was still reading: asked for again after this long, this often. */
const AGAIN_MS = 20_000;
const MOST_AGAIN = 3;
const OLD_MS = 10 * 60_000;

let held = nothing();
let reading: Promise<void> | null = null;
let readAt = 0;
let again = 0;
let timer = 0;
/** Counts what was said here and what of it was settled, so that an answer from before either doesn't undo it. */
let said = 0;
/** What the Pod is still being told. */
let saving = new Set<object>();
const listeners = new Set<() => void>();

function hold(next: Partial<Held>) {
  const all = { ...held, settled: true, ...next };
  held = { ...all, taste: tasteFrom(all.choices, all.interests, all.days, undefined, all.topics) };
  listeners.forEach((listener) => listener());
}

export function forgetTaste() {
  window.clearTimeout(timer);
  held = nothing();
  reading = null;
  readAt = 0;
  again = 0;
  saving = new Set();
  listeners.forEach((listener) => listener());
}
if (typeof window !== "undefined") subscribeToSession(() => { if (readApiSession()?.user.id !== held.user) forgetTaste(); });

/** Reads the choices, unless that was done lately. Never throws: without them For You is newest first. */
export function readTaste(fresh = false): Promise<void> {
  if (held.user === undefined) return Promise.resolve();
  if (reading) return reading;
  if (!fresh && readAt && Date.now() - readAt < OLD_MS) return Promise.resolve();
  const { user } = held;
  const before = said;
  const mine = fetchForYouTaste().then(({ choices, interests, topics, days, complete }) => {
    if (held.user !== user || reading !== mine) return;
    readAt = Date.now();
    // Something was being kept meanwhile: this may not have it yet.
    if (said !== before || saving.size) later(2000);
    else hold({ choices, interests, topics, days });
    if (complete) again = 0;
    else if (again < MOST_AGAIN) {
      again += 1;
      later(AGAIN_MS);
    }
  }, () => {
    if (held.user === user && reading === mine) hold({});
  }).finally(() => { if (reading === mine) reading = null; });
  reading = mine;
  return mine;
}

function later(wait: number) {
  window.clearTimeout(timer);
  timer = window.setTimeout(() => void readTaste(true), wait);
}

/** The reader said something of a post. `kept` settles whether the Pod has it. */
export function noteChoice(uri: string, event: TasteEvent, reason: TasteReason | null, post: Post | null, kept: Promise<boolean>) {
  said += 1;
  const known = held.choices.find((choice) => choice.post === uri);
  const author = post?.author.id ?? known?.author;
  if (author) {
    const taste = post?.live?.taste ?? known ?? { numbers: null, about: [] };
    hold({ choices: [{ post: uri, event, reason, at: new Date().toISOString(), author, numbers: taste.numbers, about: taste.about }, ...held.choices.filter((choice) => choice.post !== uri)] });
    settle(kept, !taste.numbers);
  } else settle(kept, true);
}

export function dropChoices(uris: readonly string[] | "all", kept: Promise<boolean>) {
  said += 1;
  if (held.choices.length) hold({ choices: uris === "all" ? [] : held.choices.filter(({ post }) => !uris.includes(post)) });
  settle(kept, false);
}

function settle(kept: Promise<boolean>, incomplete: boolean) {
  const mine = {};
  const all = saving;
  all.add(mine);
  void kept.catch(() => false).then((done) => {
    all.delete(mine);
    // Not when another account signed in since.
    if (all !== saving) return;
    said += 1;
    if (!done || incomplete) later(1500);
  });
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
/** Whether the choices are known yet (or can't be), and what they say. */
export const useTaste = () => useSyncExternalStore(subscribe, () => held);
export const currentTaste = () => held.taste;
