import { useEffect, useState, useSyncExternalStore } from "react";
import { apiRequest } from "./client";
import { fetchThreadPage, rememberedPost } from "./feed";
import { readApiSession, subscribeToSession, useSignedInUserId } from "./session";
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
  confirmed.clear();
  latestAsk.clear();
  earlyAsks.clear();
  resolved.clear();
  publish();
  // Only the newest load may publish: switching A to B and back to A starts a new load for A.
  const loadGeneration = generation;
  const request: Promise<void> = apiRequest<ApiBookmark[]>("bookmarks")
    .then((rows) => {
      if (loadGeneration !== generation || !Array.isArray(rows)) return;
      const next = new Map<string, string>();
      // The API lists oldest first.
      for (const row of [...rows].reverse()) {
        const uri = row.atUri ?? row.objectUri;
        if (uri) {
          next.set(uri, row.source);
          // A request that went through since the list was asked for knows better than the list.
          if (!confirmed.has(uri)) confirmed.set(uri, true);
        }
      }
      // A post saved or unsaved while the list was loading keeps what the user chose, not the list's older answer.
      for (const uri of latestAsk.keys()) {
        if (saved.has(uri)) {
          if (!next.has(uri)) next.set(uri, saved.get(uri) ?? "activitypods");
        } else {
          next.delete(uri);
        }
      }
      saved = next;
      publish();
    })
    .catch(() => {
      // Signed out or unreachable: the bookmark buttons start empty and the next account change tries again.
      if (loadGeneration === generation) loadedFor = null;
    })
    .finally(() => {
      // Only this account's own list ends its wait; an older account's late answer leaves the newer wait in place.
      if (loading === request) loading = null;
    });
  loading = request;
  return request;
}

// Signed out (in this tab or another one): forget the account's list, so signing back in reads it afresh
// and no decision is taken on what an earlier visit confirmed.
if (typeof window !== "undefined") {
  subscribeToSession(() => {
    if (readApiSession() || loadedFor === null) return;
    loadedFor = null;
    generation += 1;
    loading = null;
    saved = new Map();
    confirmed.clear();
    latestAsk.clear();
    earlyAsks.clear();
    resolved.clear();
    publish();
  });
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

/** When the list was being read or changed here just then. */
const AGAIN_MS = 2_000;

/** Takes in what another device saved or unsaved; a post being saved or unsaved here right now keeps its state. */
export function refreshLiveBookmarks(tries = 3) {
  if (loadedFor === null) return;
  const again = () => { if (tries > 1) window.setTimeout(() => refreshLiveBookmarks(tries - 1), AGAIN_MS); };
  if (loading) return again();
  const mine = generation;
  const asked = askCounter;
  apiRequest<ApiBookmark[]>("bookmarks").then((rows) => {
    // Something was saved or unsaved here since: that list may be from before it.
    if (mine !== generation || !Array.isArray(rows)) return;
    if (queues.size || asked !== askCounter) return again();
    // The API lists oldest first.
    const next = new Map([...rows].reverse().flatMap((row) => {
      const uri = row.atUri ?? row.objectUri;
      return uri ? [[uri, row.source] as const] : [];
    }));
    for (const uri of [...confirmed.keys(), ...next.keys()]) confirmed.set(uri, next.has(uri));
    saved = next;
    publish();
  }).catch(() => undefined);
}

// Per post: the newest state the user asked for, and the chain of requests that carries it out in order.
const queues = new Map<string, Promise<void>>();
const latestAsk = new Map<string, number>();
// Taps made while the account's list was still loading: the state each post should end up in.
const earlyAsks = new Map<string, boolean>();
// What the API last confirmed for a post this session (from the list, or a request that went through).
const confirmed = new Map<string, boolean>();
let askCounter = 0;

function show(uri: string, isSaved: boolean, post: Post) {
  if (isSaved === saved.has(uri)) return;
  if (isSaved) {
    saved = new Map([[uri, apiSource(post)], ...saved]);
    resolved.set(uri, post);
  } else {
    saved.delete(uri);
    resolved.delete(uri);
  }
  publish();
}

/** Puts a saved post's new words in place of the ones kept here, or has them read again when there is no new copy. */
export function refreshSavedPost(uri: string, post: Post | undefined) {
  if (!saved.has(uri)) return;
  if (post) resolved.set(uri, post);
  else resolved.delete(uri);
  publish();
}

/**
 * Saves or unsaves a live post on the Memory API. The change shows at once. Requests for one post run one
 * after another, and only the newest ask is undone if the API refuses it, back to what the API last
 * confirmed; a quick Save then Unsave can't leave a bookmark the API never kept.
 */
export async function toggleLiveBookmark(post: Post): Promise<void> {
  const uri = post.live?.uri;
  if (!uri) return;
  // What the user asked for is the opposite of what they saw when they tapped (or of their last tap
  // while the list was still loading).
  const wanted = !(earlyAsks.get(uri) ?? saved.has(uri));
  // The account this tap belongs to. A tap never acts on, or reads the pending taps of, an account signed in later.
  const startedIn = generation;
  // Until the account's list has arrived, a post can look unsaved while the API has it: wait for the list,
  // so the state to go back to on a refusal is the API's, not a guess.
  if (loading) {
    earlyAsks.set(uri, wanted);
    await loading;
    if (startedIn !== generation) return; // signed in as someone else meanwhile: their list cleared this tap
    if (earlyAsks.get(uri) !== wanted) return; // a later tap while loading decides instead
    earlyAsks.delete(uri);
  }
  // With nothing in flight, what shows is what the API has: remember it as the state to go back to.
  if (!queues.has(uri) && !confirmed.has(uri)) confirmed.set(uri, saved.has(uri));
  const ask = ++askCounter;
  latestAsk.set(uri, ask);
  show(uri, wanted, post);

  const previous = queues.get(uri) ?? Promise.resolve();
  const run = previous.then(async () => {
    // A newer ask for this post supersedes this one: it carries the final state on its own turn.
    if (latestAsk.get(uri) !== ask || startedIn !== generation) return;
    const before = confirmed.get(uri) ?? false;
    if (before === wanted) return;
    try {
      if (wanted) await apiRequest("bookmarks", { method: "POST", body: JSON.stringify({ source: apiSource(post), ...uriBody(uri) }) });
      else await apiRequest("bookmarks", { method: "DELETE", body: JSON.stringify(uriBody(uri)) });
      if (startedIn === generation) confirmed.set(uri, wanted);
    } catch {
      // The account changed meanwhile, or a newer ask is already under way: leave the store to them.
      if (startedIn !== generation || latestAsk.get(uri) !== ask) return;
      // Back to what the API last confirmed.
      show(uri, before, post);
    }
  });
  const tail = run.finally(() => {
    if (queues.get(uri) === tail) queues.delete(uri);
  });
  queues.set(uri, tail);
  await run;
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
      if (controller.signal.aborted) return;
      setSettledKey(missingKey);
      publish();
    });
    return () => controller.abort();
  }, [missingKey]);

  const posts = wanted
    .map((uri) => resolved.get(uri) ?? rememberedPost(uri))
    .filter((post): post is Post => post !== undefined);
  return { posts, loading: Boolean(missingKey) && missingKey !== settledKey };
}
