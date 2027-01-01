import { createContext, useSyncExternalStore } from "react";
import { readApiSession, subscribeToSession } from "./api/session";
import type { Post } from "./api/types";
import { keepPlace } from "./useQuietTimeline";

/**
 * Posts that leave the lists on screen because of what the reader just did: "Less like this", a mute or block of
 * their author, or deleting them. The next read of a list has them left out already, except those the reader
 * wants less like, which can be sent again: these are remembered on this device, per account.
 */

const MOST_KEPT = 500;
const keyOf = (user: number) => `paper-less-like:${user}`;
type Reason = "mute" | "block";
type Ids = (string | null | undefined)[];
const nobody = (): Record<Reason, Set<string>> => ({ mute: new Set(), block: new Set() });
let people = nobody();
let deleted = new Set<string>();
let less: { user: number | undefined; uris: Set<string> } | null = null;
let version = 0;
const listeners = new Set<() => void>();

function lessLiked(): Set<string> {
  const user = readApiSession()?.user.id;
  if (less?.user === user && less) return less.uris;
  let list: unknown = [];
  try {
    if (user !== undefined) list = JSON.parse(localStorage.getItem(keyOf(user)) ?? "[]");
  } catch {
    // Unreadable: as if nothing was said yet.
  }
  less = { user, uris: new Set(Array.isArray(list) ? list.filter((item): item is string => typeof item === "string") : []) };
  return less.uris;
}

function changed() {
  version += 1;
  // What is read stays where it is when posts above it go, on every page that is open.
  const pages = typeof document === "undefined" ? [] : [...document.querySelectorAll<HTMLElement>(".page-content")];
  pages.reduce<() => void>((change, page) => () => keepPlace(page, change), () => listeners.forEach((listener) => listener()))();
}

let account = readApiSession()?.user.id;
if (typeof window !== "undefined") subscribeToSession(() => {
  // A session renewed for the same account changes nothing.
  if (readApiSession()?.user.id === account) return;
  account = readApiSession()?.user.id;
  people = nobody();
  deleted = new Set();
  less = null;
  changed();
});

function keepLess(uris: string[]) {
  const user = less!.user;
  less = { user, uris: new Set(uris.slice(-MOST_KEPT)) };
  try {
    if (user !== undefined) localStorage.setItem(keyOf(user), JSON.stringify([...less.uris]));
  } catch {
    // Left out for this visit only.
  }
  changed();
}

export const isLess = (uri: string) => lessLiked().has(uri);
export const lessUris = () => [...lessLiked()];

/** The reader wants less like this post: it leaves the lists. */
export function leaveLess(uri: string) {
  const uris = lessLiked();
  if (!uris.has(uri)) keepLess([...uris, uri]);
}

/** Taken back, or it could not be kept. */
export function returnLess(...back: string[]) {
  const uris = lessLiked();
  const taken = new Set(back);
  if (back.some((uri) => uris.has(uri))) keepLess([...uris].filter((uri) => !taken.has(uri)));
}

export function leaveDeleted(uri: string) {
  deleted = new Set(deleted).add(uri);
  changed();
}

/** It could not be deleted. */
export function returnDeleted(uri: string) {
  if (!deleted.has(uri)) return;
  deleted = new Set([...deleted].filter((one) => one !== uri));
  changed();
}

/** Who is signed in, to say later for whom a mute or block was asked. */
export const leavingFor = () => readApiSession()?.user.id;

/**
 * Muted or blocked: their posts leave every list but their own profile. `by` is who asked for it: another account may be
 * signed in once it is answered. Gives those who weren't away for this reason already.
 */
export function leavePeople(reason: Reason, ids: Ids, by = leavingFor()): string[] {
  const added = ids.filter((id): id is string => Boolean(id) && !people[reason].has(id!));
  if (by !== leavingFor() || !added.length) return [];
  people = { ...people, [reason]: new Set([...people[reason], ...added]) };
  changed();
  return added;
}

/** Unmuted or unblocked, or it could not be done. Someone both muted and blocked stays away until neither holds. */
export function returnPeople(reason: Reason, ids: Ids, by = leavingFor()) {
  if (by !== leavingFor() || !ids.some((id) => id && people[reason].has(id))) return;
  people = { ...people, [reason]: new Set([...people[reason]].filter((id) => !ids.includes(id))) };
  changed();
}

export const hasLeft = (id: string | undefined) => id !== undefined && (people.mute.has(id) || people.block.has(id));

/** Where a post is listed: a person's own profile and the reader's saved posts keep it, whoever wrote it. */
export type ListedIn = "list" | "kept";

export function leaves(post: Pick<Post, "live" | "author" | "repostBy">, where: ListedIn): boolean {
  const uri = post.live?.uri;
  if (uri && deleted.has(uri)) return true;
  if (where === "kept") return false;
  return hasLeft(post.author.id) || hasLeft(post.repostBy?.id) || (Boolean(uri) && lessLiked().has(uri!));
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
/** Draws again when a post leaves or comes back. */
export const useLeavingVersion = () => useSyncExternalStore(subscribe, () => version);

/** Set by a list whose posts the reader keeps, whoever wrote them. */
export const KeepsPosts = createContext(false);
