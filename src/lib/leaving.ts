import { createContext, useSyncExternalStore } from "react";
import { readApiSession, subscribeToSession } from "./api/session";
import type { Post } from "./api/types";
import { keepPlace } from "./useQuietTimeline";

/**
 * Posts that leave the lists on screen because of what the reader just did: "Less like this", a mute or block of
 * their author, or deleting them. The next read of a list has them left out already, except those a feed was told to
 * show less of, which it can send again: these are remembered on this device, per account.
 */

const MOST_KEPT = 500;
const keyOf = (user: number) => `paper-less-like:${user}`;
let people = new Set<string>();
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
  people = new Set();
  deleted = new Set();
  less = null;
  changed();
});

/** The reader wants less like this post: it leaves the feeds. */
export function leaveLess(uri: string) {
  const uris = lessLiked();
  if (uris.has(uri)) return;
  const user = less!.user;
  less = { user, uris: new Set([...uris, uri].slice(-MOST_KEPT)) };
  try {
    if (user !== undefined) localStorage.setItem(keyOf(user), JSON.stringify([...less.uris]));
  } catch {
    // Left out for this visit only.
  }
  changed();
}

export function leaveDeleted(uri: string) {
  deleted = new Set(deleted).add(uri);
  changed();
}

/** Muted or blocked: their posts leave every list but their own profile. */
export function leavePeople(ids: (string | null | undefined)[]) {
  const added = ids.filter((id): id is string => Boolean(id) && !people.has(id!));
  if (!added.length) return;
  people = new Set([...people, ...added]);
  changed();
}

/** Unmuted or unblocked, or it could not be done. */
export function returnPeople(ids: (string | null | undefined)[]) {
  if (!ids.some((id) => id && people.has(id))) return;
  people = new Set([...people].filter((id) => !ids.includes(id)));
  changed();
}

export const hasLeft = (id: string | undefined) => id !== undefined && people.has(id);

/** Where a post is listed: a person's own profile and the reader's saved posts keep it, a feed also drops what the reader wants less of. */
export type ListedIn = "feed" | "list" | "kept";

export function leaves(post: Pick<Post, "live" | "author" | "repostBy">, where: ListedIn): boolean {
  const uri = post.live?.uri;
  if (uri && deleted.has(uri)) return true;
  if (where === "kept") return false;
  return hasLeft(post.author.id) || hasLeft(post.repostBy?.id) || (where === "feed" && Boolean(uri) && lessLiked().has(uri!));
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
/** Draws again when a post leaves or comes back. */
export const useLeavingVersion = () => useSyncExternalStore(subscribe, () => version);

/** Set by a list whose posts the reader keeps, whoever wrote them. */
export const KeepsPosts = createContext(false);
