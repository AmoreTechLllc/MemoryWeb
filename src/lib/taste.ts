import { t } from "@lingui/core/macro";
import { useSyncExternalStore } from "react";
import { MemoryApiRequestError } from "./api/client";
import { sendFeedFeedback } from "./api/feeds";
import { removeTaste, saveTaste, type TasteEvent, type TasteReason } from "./api/taste";
import type { Post } from "./api/types";
import { leaveLess, leavingFor, returnLess } from "./leaving";
import { toast } from "./toast";

/** What was just said of a post: shown for a moment, with Undo and what about it (components/TasteNotice.tsx). */
export type Said = { uri: string; author: string; event: TasteEvent; by: number | undefined };

let said: Said | null = null;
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

/** More or less like a post. It is kept in the person's Pod, and the custom feed it was read in is told, if it takes that. */
export async function sayTaste(post: Post, event: TasteEvent, feed: string | null) {
  const uri = post.live?.uri;
  if (!uri) return;
  const mine: Said = { uri, author: post.author.name, event, by: leavingFor() };
  // Less goes at once, and comes back should it not be kept.
  if (event === "less") leaveLess(uri);
  else returnLess(uri);
  show(mine);
  const told = feed ? sendFeedFeedback(feed, post, event).catch(() => "unavailable" as const) : null;
  try {
    await inTurn(mine.by, () => saveTaste(uri, event));
    kept.add(mine);
  } catch (cause) {
    // Undone, said otherwise or signed out meanwhile: no longer of interest.
    if (said?.uri === uri && said !== mine) return;
    // With a reason since, it is sent again: explainTaste settles it.
    if (settledLater.has(mine) || leavingFor() !== mine.by) return;
    if (said === mine) closeSaid();
    if (event === "less" && (await told) !== "sent") returnLess(uri);
    toast(tasteError(cause, t`That couldn’t be saved. Try again.`));
  }
}

/** Undone or explained since. */
const settledLater = new WeakSet<Said>();
const kept = new WeakSet<Said>();

/** Takes back what the notice is about. A feed that was told can't be told otherwise. */
export async function undoTaste(what: Said) {
  settledLater.add(what);
  closeSaid();
  if (what.event === "less") returnLess(what.uri);
  try {
    await inTurn(what.by, () => removeTaste({ post: what.uri }));
  } catch (cause) {
    if (leavingFor() !== what.by) return;
    if (what.event === "less") leaveLess(what.uri);
    toast(tasteError(cause, t`That couldn’t be undone. Try again in Settings, under Feeds.`));
  }
}

/** What about the post it was. */
export async function explainTaste(what: Said, reason: TasteReason) {
  settledLater.add(what);
  closeSaid();
  try {
    await inTurn(what.by, () => saveTaste(what.uri, what.event, reason));
    if (leavingFor() === what.by) toast(t`Noted`);
  } catch (cause) {
    if (leavingFor() !== what.by) return;
    if (what.event === "less" && !kept.has(what)) returnLess(what.uri);
    toast(tasteError(cause, t`That couldn’t be saved. Try again.`));
  }
}
