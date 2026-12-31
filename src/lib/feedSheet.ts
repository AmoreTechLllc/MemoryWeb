import { useSyncExternalStore } from "react";
import type { OwnFeed } from "./api/ownFeeds";
import type { Author, Post } from "./api/types";
import type { WordEntry } from "./feedRules";
import { readApiSession, subscribeToSession } from "./api/session";

/**
 * What a post's or profile's menu opens about feeds and lists the account made. It stands on its own over the page and not in
 * the post: a changed feed is read anew, and the post goes away with that.
 */
export type FeedSheet =
  | { kind: "list"; person: Pick<Author, "id" | "handle" | "name"> }
  | { kind: "add"; person: Pick<Author, "id" | "handle" | "name">; tags: WordEntry[] }
  | { kind: "why" | "out"; post: Post; feed: OwnFeed };

let current: FeedSheet | null = null;
let openedBy: number | undefined;
const listeners = new Set<() => void>();
const show = (sheet: FeedSheet | null) => {
  current = sheet;
  openedBy = readApiSession()?.user.id;
  listeners.forEach((listener) => listener());
};
export const openFeedSheet = (sheet: FeedSheet) => show(sheet);
export const closeFeedSheet = () => show(null);
export const useFeedSheet = () => useSyncExternalStore((listener) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}, () => current);
// It is about the feeds of whoever was signed in.
if (typeof window !== "undefined") subscribeToSession(() => { if (current && readApiSession()?.user.id !== openedBy) closeFeedSheet(); });
