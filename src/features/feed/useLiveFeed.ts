import { t } from "@lingui/core/macro";
import { useCallback, useEffect, useRef, useState } from "react";
import { MemoryApiRequestError } from "../../lib/api/client";
import { FEEDS_STALE_EVENT, fetchFeedPage, type LiveFeedTab } from "../../lib/api/feed";
import { subscribeToSession } from "../../lib/api/session";
import type { Post } from "../../lib/api/types";
import { takeOver } from "../../lib/quietInsert";

export type LiveFeedState = {
  status: "loading" | "ready" | "error" | "signed-out";
  posts: Post[];
  cursor: string | null;
  loadingMore: boolean;
  /** Another one for every first page read. */
  turn?: number;
  error?: string;
  moreError?: string;
  /** Which request moreError came from, so Try again repeats that one: a pull to refresh, or the next page. */
  moreErrorFrom?: "refresh" | "more";
};

let turns = 0;
const LOADING: LiveFeedState = { status: "loading", posts: [], cursor: null, loadingMore: false };

export function feedErrorText(error: unknown) {
  if (error instanceof MemoryApiRequestError) {
    if (error.status === 429) return t`Too many requests in a short time. Try again in a minute.`;
    if (error.status >= 500) return t`The Memory API couldn't load posts just now.`;
  }
  return error instanceof Error && error.message ? error.message : t`Something went wrong.`;
}

function isSignedOut(error: unknown) {
  return error instanceof MemoryApiRequestError && error.status === 401;
}

function appendUnique(base: Post[], next: Post[]) {
  const seen = new Set(base.map((post) => post.id));
  return [...base, ...next.filter((post) => !seen.has(post.id) && Boolean(seen.add(post.id)))];
}

/** The live Home feed for the open tab: first page on open, then cursor pages. Each tab keeps what it loaded. */
export function useLiveFeed(tab: LiveFeedTab | null, accountId: number | null) {
  const [feeds, setFeeds] = useState<Record<string, LiveFeedState>>({});
  // Tabs with a request in flight, so a scroll and a pull never load the same page twice.
  const inFlight = useRef(new Set<string>());

  // A session saved or cleared (sign-in, sign-out, an expired token) makes every tab that stopped on
  // "signed out" or an error load again; loaded posts stay, since they belong to their account's key.
  useEffect(() => {
    const onSessionChange = () => setFeeds((all) => Object.fromEntries(Object.entries(all).filter(([, state]) => state.status === "ready")));
    // In this tab or another one: a sign-in elsewhere also lets a tab stuck on "signed out" load again.
    return subscribeToSession(onSessionChange);
  }, []);

  // What the feeds show changed under them (follows made during onboarding): every tab loads its first page again.
  // Counts those markings, so a first page or a refresh asked for before one is dropped when it answers.
  const [staleGeneration, setStaleGeneration] = useState(0);
  const staleRef = useRef(0);
  useEffect(() => {
    const onStale = () => {
      staleRef.current += 1;
      setStaleGeneration(staleRef.current);
      setFeeds({});
    };
    window.addEventListener(FEEDS_STALE_EVENT, onStale);
    return () => window.removeEventListener(FEEDS_STALE_EVENT, onStale);
  }, []);

  // Loaded pages belong to one account: signing in as someone else starts every tab afresh.
  const key = tab && accountId !== null ? `${accountId}:${tab.id}` : null;
  const current = key ? feeds[key] : undefined;
  const needsFirstPage = Boolean(key && tab && !tab.comingSoon && !current);

  useEffect(() => {
    if (!tab || !key || !needsFirstPage) return;
    let cancelled = false;
    // A marking starts this load over: the cleanup below drops the answer asked for before it.
    void staleGeneration;
    fetchFeedPage(tab)
      .then((page) => {
        if (!cancelled) setFeeds((all) => ({ ...all, [key]: { status: "ready", turn: (turns += 1), posts: appendUnique([], page.posts), cursor: page.nextCursor, loadingMore: false } }));
      })
      .catch((error: unknown) => {
        if (!cancelled) setFeeds((all) => ({ ...all, [key]: { ...LOADING, status: isSignedOut(error) ? "signed-out" : "error", error: feedErrorText(error) } }));
      });
    return () => {
      cancelled = true;
    };
  }, [tab, key, needsFirstPage, staleGeneration]);

  const loadMore = useCallback(() => {
    if (!tab || !key || !current || current.status !== "ready" || !current.cursor || inFlight.current.has(key)) return;
    const cursor = current.cursor;
    inFlight.current.add(key);
    setFeeds((all) => ({ ...all, [key]: { ...all[key], loadingMore: true, moreError: undefined, moreErrorFrom: undefined } }));
    fetchFeedPage(tab, cursor)
      .then((page) => {
        setFeeds((all) => {
          const state = all[key];
          // A pull to refresh replaced the list meanwhile: this page belongs to the old one.
          if (!state || state.cursor !== cursor) return all;
          return { ...all, [key]: { ...state, posts: appendUnique(state.posts, page.posts), cursor: page.nextCursor, loadingMore: false } };
        });
      })
      .catch((error: unknown) => {
        setFeeds((all) => {
          const state = all[key];
          // The list was replaced or dropped meanwhile (a refresh, or the feeds marked stale): this page's
          // failure belongs to the old one.
          if (!state || state.cursor !== cursor) return all;
          return {
            ...all,
            [key]: isSignedOut(error)
              ? { ...LOADING, status: "signed-out", error: feedErrorText(error) }
              : { ...state, loadingMore: false, moreError: feedErrorText(error), moreErrorFrom: "more" },
          };
        });
      })
      .finally(() => inFlight.current.delete(key));
  }, [tab, key, current]);

  /** Loads the first page again (pull to refresh, or Try again after an error). */
  const refresh = useCallback((done?: () => void) => {
    if (!tab || !key || tab.comingSoon || inFlight.current.has(key)) {
      done?.();
      return;
    }
    inFlight.current.add(key);
    const askedAt = staleRef.current;
    setFeeds((all) => (all[key]?.status === "ready" ? all : { ...all, [key]: LOADING }));
    fetchFeedPage(tab)
      .then((page) => {
        // The feeds were marked stale meanwhile: their own first-page load answers instead.
        if (staleRef.current !== askedAt) return;
        setFeeds((all) => ({ ...all, [key]: { status: "ready", turn: (turns += 1), posts: appendUnique([], page.posts), cursor: page.nextCursor, loadingMore: false } }));
      })
      .catch((error: unknown) => {
        if (staleRef.current !== askedAt) return;
        setFeeds((all) => {
          const state = all[key];
          if (!isSignedOut(error) && state?.status === "ready") return { ...all, [key]: { ...state, moreError: feedErrorText(error), moreErrorFrom: "refresh" } };
          return { ...all, [key]: { ...LOADING, status: isSignedOut(error) ? "signed-out" : "error", error: feedErrorText(error) } };
        });
      })
      .finally(() => {
        inFlight.current.delete(key);
        done?.();
      });
  }, [tab, key]);

  /** Puts in the newer posts that `rows`, posts of this list with newer ones among them, has. */
  const insert = useCallback((rows: Post[]) => {
    if (!key) return;
    setFeeds((all) => (all[key]?.status === "ready" ? { ...all, [key]: { ...all[key], posts: takeOver(all[key].posts, rows) } } : all));
  }, [key]);

  return { state: tab?.comingSoon ? null : current ?? LOADING, loadMore, refresh, insert };
}
