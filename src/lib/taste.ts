import { t } from "@lingui/core/macro";
import { useSyncExternalStore } from "react";
import { MemoryApiRequestError } from "./api/client";
import { sendFeedFeedback } from "./api/feeds";
import { removeTaste, saveTaste, type TasteEvent, type TasteReason } from "./api/taste";
import type { Post } from "./api/types";
import { dropChoices, noteChoice } from "./forYouTaste";
import { isLess, leaveLess, leavingFor, lessUris, returnLess } from "./leaving";
import { toast } from "./toast";

/** What was just said of a post: shown for a moment, with Undo and what about it (components/TasteNotice.tsx). */
export type Said = { uri: string; author: string; event: TasteEvent; by: number | undefined; turn: number };

let said: Said | null = null;
let turns = 0;
const listeners = new Set<() => void>();
const show = (next: Said | null) => {
  said = next;
  listeners.forEach((listener) => listener());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const useSaid = () => useSyncExternalStore(subscribe, () => said);
export const closeSaid = () => show(null);

// One at a time, so that an Undo never overtakes what it undoes.
let last: Promise<unknown> = Promise.resolve();
function inTurn(by: number | undefined, work: () => Promise<void>): Promise<void> {
  const mine = last.then(async () => {
    // Another account signed in since: this isn't theirs to keep.
    if (leavingFor() === by) await work();
  });
  last = mine.catch(() => undefined);
  return mine;
}

export const tasteError = (cause: unknown, otherwise: string) =>
  cause instanceof MemoryApiRequestError && cause.code !== "API_ERROR" && cause.code !== "API_UNREACHABLE" ? cause.message : otherwise;

/** What is under way for a post: its latest action, and whether the last one kept took it away. */
type Course = { latest: object; away: boolean };
const courses = new Map<string, Course>();

function begin(uri: string, by: number | undefined) {
  const key = `${by} ${uri}`;
  const course = courses.get(key) ?? { latest: {}, away: isLess(uri) };
  courses.set(key, course);
  const mine = {};
  course.latest = mine;
  const isLatest = () => course.latest === mine;
  return { uri, course, isLatest, end: () => { if (isLatest()) courses.delete(key); } };
}

/** Taken back in Settings, after whatever was still being sent. What is said of a post meanwhile is newer, and stands. */
export async function takeBack(which: { post: string } | { all: true }): Promise<void> {
  const by = leavingFor();
  const under = [...courses.keys()].filter((key) => key.startsWith(`${by} `)).map((key) => key.slice(`${by} `.length));
  const taken = ("post" in which ? [which.post] : [...new Set([...lessUris(), ...under])]).map((uri) => begin(uri, by));
  try {
    const removed = inTurn(by, () => removeTaste(which));
    dropChoices("post" in which ? [which.post] : "all", removed.then(() => true));
    await removed;
    taken.forEach(({ course }) => { course.away = false; });
  } finally {
    const settled = leavingFor() === by ? taken.filter(({ isLatest }) => isLatest()) : [];
    returnLess(...settled.filter(({ course }) => !course.away).map(({ uri }) => uri));
    settled.filter(({ course }) => course.away).forEach(({ uri }) => leaveLess(uri));
    taken.forEach(({ end }) => end());
  }
}

/**
 * Shows an action on a post at once and sends it in turn. Should it fail, the post is put back to what was last kept,
 * unless something else was said of it meanwhile: only the latest action settles it. Gives whether it was kept.
 */
async function act(uri: string, by: number | undefined, away: boolean, work: () => Promise<void>, failed: string, toldFeed?: Promise<string> | null): Promise<boolean> {
  const { course, isLatest, end } = begin(uri, by);
  const put = away ? leaveLess : returnLess;
  put(uri);
  try {
    await inTurn(by, work);
    course.away = away;
    return true;
  } catch (cause) {
    // The feed has it, so the post stays away.
    if (away && (await toldFeed) === "sent") course.away = true;
    if (!isLatest() || leavingFor() !== by) return false;
    if (said?.uri === uri) closeSaid();
    if (course.away) leaveLess(uri);
    else returnLess(uri);
    toast(tasteError(cause, failed));
    return false;
  } finally {
    end();
  }
}

/** More or less like a post. It is kept in the person's Pod, and the custom feed it was read in is told, if it takes that. */
export async function sayTaste(post: Post, event: TasteEvent, feed: string | null) {
  const uri = post.live?.uri;
  if (!uri) return;
  const by = leavingFor();
  show({ uri, author: post.author.name, event, by, turn: ++turns });
  const told = feed ? sendFeedFeedback(feed, post, event).catch(() => "unavailable") : null;
  const kept = act(uri, by, event === "less", () => saveTaste(uri, event), t`That couldn’t be saved. Try again.`, told);
  noteChoice(uri, event, null, post, kept);
  await kept;
}

/** Takes back what the notice is about. A feed that was told can't be told otherwise. */
export async function undoTaste({ uri, by }: Said) {
  closeSaid();
  const undone = act(uri, by, false, () => removeTaste({ post: uri }), t`That couldn’t be undone. Try again in Settings, under Feeds.`);
  dropChoices([uri], undone);
  await undone;
}

/** What about the post it was. */
export async function explainTaste({ uri, by, event }: Said, reason: TasteReason) {
  closeSaid();
  const saving = act(uri, by, event === "less", () => saveTaste(uri, event, reason), t`That couldn’t be saved. Try again.`);
  noteChoice(uri, event, reason, null, saving);
  if (await saving && leavingFor() === by) toast(t`Noted`);
}
