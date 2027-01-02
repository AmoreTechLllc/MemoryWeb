import { useEffect, useRef, useState, type RefObject } from "react";
import { MODERATION_CHANGED_EVENT } from "../../lib/api/client";
import { FEEDS_STALE_EVENT, fetchAwayPage } from "../../lib/api/feed";
import type { Post } from "../../lib/api/types";
import { keepPlace } from "../../lib/useQuietTimeline";

/** How many missed posts Home shows above Following. */
export const AWAY_SHOWN = 5;

/**
 * Of what Memory found from the time away, what Following doesn't show at its top anyway: the posts a reader would
 * have had to scroll hours back for. An older Memory that doesn't know the question answers with the top of
 * Following itself, of which nothing is left here.
 */
export function missedOf(found: Post[], firstPage: Post[], limit = AWAY_SHOWN): Post[] {
  const shown = new Set(firstPage.map((post) => post.id));
  return found.filter((post) => !shown.has(post.id) && Boolean(shown.add(post.id))).slice(0, limit);
}

/**
 * What the people `account` follows posted since `since`, for above Following: asked for once `firstPage` (the
 * list as it first loaded) is there, and put in without moving what is read in `list`. Nothing on any failure:
 * Following is whole without it.
 */
export function useAwayPosts(account: number | null, since: string | null, firstPage: Post[] | null, list: RefObject<HTMLElement | null>): Post[] {
  const [missed, setMissed] = useState<{ key: string; posts: Post[] } | null>(null);
  // Whom the reader hides or follows changed: what was found before isn't shown, and is asked for again.
  const [asked, setAsked] = useState(0);
  useEffect(() => {
    const again = () => {
      setMissed(null);
      setAsked((count) => count + 1);
    };
    window.addEventListener(FEEDS_STALE_EVENT, again);
    window.addEventListener(MODERATION_CHANGED_EVENT, again);
    return () => {
      window.removeEventListener(FEEDS_STALE_EVENT, again);
      window.removeEventListener(MODERATION_CHANGED_EVENT, again);
    };
  }, []);

  const key = account !== null && since ? `${account}:${since}` : null;
  const ready = firstPage !== null;
  const latest = useRef({ firstPage, list });
  useEffect(() => { latest.current = { firstPage, list }; });

  useEffect(() => {
    if (!key || !since || !ready) return;
    const abort = new AbortController();
    fetchAwayPage(since, abort.signal).then(({ posts }) => {
      const now = latest.current;
      if (abort.signal.aborted || !now.firstPage) return;
      const found = missedOf(posts, now.firstPage);
      if (found.length > 0) keepPlace(now.list.current, () => setMissed({ key, posts: found }));
    }, () => undefined);
    return () => abort.abort();
  }, [key, since, ready, asked]);

  return missed && missed.key === key ? missed.posts : NONE;
}

const NONE: Post[] = [];
