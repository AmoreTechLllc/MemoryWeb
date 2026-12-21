import { useEffect, useState, useSyncExternalStore } from "react";
import { apiRequest } from "./client";
import { fetchThreadPage, rememberedPost } from "./feed";
import { useSignedInUserId } from "./session";
import type { Post } from "./types";

/**
 * Saved (bookmarked) live posts, kept by the Memory API per account so they follow the account
 * across devices. A sample post (no `live`) keeps using the device-only store in lib/savedPosts.
 */

type ApiBookmark = { source: string; atUri: string | null; objectUri: string | null; bookmarkedAt: string };

const CHANGE_EVENT = "paper:live-bookmarks-change";
// Enough for the Saved screens; each one not already in memory is read once from the thread route.
const SAVED_LIMIT = 50;

let loadedFor: number | null = null;
// Bumped whenever the store is replaced for another account, so a late answer for the old one changes nothing.
let generation = 0;
let loading: Promise<void> | null = null;
// Newest first: uri -> the API's source name.
let saved = new Map<string, string>();
let snapshot: readonly string[] = [];
const resolved = new Map<string, Post>();

function publish() {
  snapshot = [...saved.keys()];
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => window.removeEventListener(CHANGE_EVENT, onChange);
}

function apiSource(post: Post) {
  return post.live?.source === "atproto" ? "atproto" : "activitypods";
}

function uriBody(uri: string) {
  return uri.startsWith("at://") ? { atUri: uri } : { objectUri: uri };
}

function load(accountId: number) {
  if (loadedFor === accountId) return loading ?? Promise.resolve();
  loadedFor = accountId;
  generation += 1;
  saved = new Map();
  resolved.clear();
  publish();
  loading = apiRequest<ApiBookmark[]>("bookmarks")
    .then((rows) => {
      if (loadedFor !== accountId || !Array.isArray(rows)) return;
      const next = new Map<string, string>();
      // The API lists oldest first.
      for (const row of [...rows].reverse()) {
        const uri = row.atUri ?? row.objectUri;
        if (uri) next.set(uri, row.source);
      }
      // Keep anything saved while the list was loading.
      for (const [uri, source] of saved) if (!next.has(uri)) next.set(uri, source);
      saved = next;
      publish();
    })
    .catch(() => {
      // Signed out or unreachable: the bookmark buttons start empty and the next account change tries again.
      if (loadedFor === accountId) loadedFor = null;
    })
    .finally(() => {
      loading = null;
    });
  return loading;
}

/** The signed-in account's saved live post addresses, newest first. Empty when signed out. */
export function useLiveBookmarks(): readonly string[] {
  const accountId = useSignedInUserId();
  useEffect(() => {
    if (accountId !== null) void load(accountId);
  }, [accountId]);
  const uris = useSyncExternalStore(subscribe, () => snapshot);
  return accountId === null ? [] : uris;
}

/** Saves or unsaves a live post on the Memory API. Shows the change at once and undoes it if the API refuses. */
export async function toggleLiveBookmark(post: Post) {
  const uri = post.live?.uri;
  if (!uri) return;
  const wasSaved = saved.has(uri);
  const startedIn = generation;
  if (wasSaved) {
    saved.delete(uri);
    resolved.delete(uri);
  } else {
    saved = new Map([[uri, apiSource(post)], ...saved]);
    resolved.set(uri, post);
  }
  publish();
  try {
    if (wasSaved) await apiRequest("bookmarks", { method: "DELETE", body: JSON.stringify(uriBody(uri)) });
    else await apiRequest("bookmarks", { method: "POST", body: JSON.stringify({ source: apiSource(post), ...uriBody(uri) }) });
  } catch {
    // The account changed meanwhile: this store is someone else's now, so leave it alone.
    if (startedIn !== generation) return;
    if (wasSaved) {
      saved = new Map([[uri, apiSource(post)], ...saved]);
      resolved.set(uri, post);
    } else {
      saved.delete(uri);
      resolved.delete(uri);
    }
    publish();
  }
}

/** The signed-in account's saved live posts, as full posts, newest first (at most 50). */
export function useLiveSavedPosts(): { posts: Post[]; loading: boolean } {
  const uris = useLiveBookmarks();
  // The set of missing posts last read to the end; while it differs from the current one, a read is running.
  const [settledKey, setSettledKey] = useState("");
  const wanted = uris.slice(0, SAVED_LIMIT);
  const missingKey = wanted.filter((uri) => !resolved.has(uri) && !rememberedPost(uri)).join("\n");

  useEffect(() => {
    if (!missingKey) return;
    const controller = new AbortController();
    const missing = missingKey.split("\n");
    void Promise.allSettled(
      missing.map((uri) =>
        fetchThreadPage(uri, undefined, controller.signal).then((page) => {
          if (page.root) resolved.set(uri, page.root);
        }),
      ),
    ).then(() => {
      if (!controller.signal.aborted) setSettledKey(missingKey);
    });
    return () => controller.abort();
  }, [missingKey]);

  const posts = wanted
    .map((uri) => resolved.get(uri) ?? rememberedPost(uri))
    .filter((post): post is Post => post !== undefined);
  return { posts, loading: Boolean(missingKey) && missingKey !== settledKey };
}
