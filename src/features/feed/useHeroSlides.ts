import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { MODERATION_CHANGED_EVENT } from "../../lib/api/client";
import { FEEDS_STALE_EVENT } from "../../lib/api/feed";
import { fetchHighlights } from "../../lib/api/highlights";
import type { HeroSlide } from "../../lib/api/types";
import { matchedKeywordFilter } from "../../lib/keywordFilters";
import { leaves, useLeavingVersion } from "../../lib/leaving";
import { useNews } from "../../lib/useNews";
import { needsCover } from "./todayPosts";

/** The server chooses anew every five minutes, by reactions as well as new posts. */
const APART_MS = 5 * 60_000;

/** A slide has no room for a warning, so one whose post or page would need one isn't shown, nor one the reader wanted less of. */
export function showableSlides(slides: HeroSlide[]): HeroSlide[] {
  return slides.filter(({ post, link, who, handle }) => {
    if (post ? needsCover(post) || leaves(post, "list") : !link) return false;
    // An episode without a post has its show for an author.
    const filter = link && matchedKeywordFilter({ text: post ? "" : [who, handle].join("\n"), linkCard: link }, "Home feed");
    return !filter || filter.action === "tag";
  });
}

/**
 * The live carousel. `slides` is null until they are known. Newer ones are read while Home is open, and wait while
 * the carousel is `onScreen` or an episode of it is `playing`: a slide never changes under the reader. `revision` counts
 * the times the slides were replaced.
 */
export function useHeroSlides(accountId: number | null, page: RefObject<HTMLElement | null>, open: boolean, onScreen: boolean, playing: boolean) {
  useLeavingVersion();
  const [shown, setShown] = useState<{ account: number; slides: HeroSlide[]; revision: number } | null>(null);
  const waiting = useRef<{ account: number; slides: HeroSlide[] } | null>(null);
  // Only the newest request's answer counts, and none asked for before what the account hides changed.
  const asked = useRef(0);

  const put = useCallback((account: number, slides: HeroSlide[]) => {
    waiting.current = null;
    setShown((was) => ({ account, slides, revision: (was?.revision ?? 0) + 1 }));
  }, []);

  const read = useCallback(async (then: (account: number, slides: HeroSlide[]) => void) => {
    if (accountId === null) return;
    const request = ++asked.current;
    const slides = await fetchHighlights();
    if (request === asked.current) then(accountId, slides);
  }, [accountId]);

  /** Reads and shows them at once. Without an answer the slides stay; with none yet, the carousel closes up. */
  const refresh = useCallback(() => {
    if (accountId === null) return;
    // What waited may hold what the account hides now.
    waiting.current = null;
    const request = asked.current + 1;
    read(put).catch(() => {
      if (request === asked.current) setShown((was) => (was?.account === accountId ? was : { account: accountId, slides: [], revision: 0 }));
    });
  }, [accountId, put, read]);

  useEffect(() => {
    refresh();
    window.addEventListener(FEEDS_STALE_EVENT, refresh);
    window.addEventListener(MODERATION_CHANGED_EVENT, refresh);
    return () => {
      asked.current += 1;
      window.removeEventListener(FEEDS_STALE_EVENT, refresh);
      window.removeEventListener(MODERATION_CHANGED_EVENT, refresh);
    };
  }, [refresh]);

  const mine = shown && shown.account === accountId ? shown : null;
  const holding = (onScreen || playing) && Boolean(mine?.slides.length);
  // As it is when an answer arrives, not as it was when the slides were asked for.
  const held = useRef(holding);
  const showWaiting = useCallback(() => {
    if (waiting.current && waiting.current.account === accountId) put(waiting.current.account, waiting.current.slides);
  }, [accountId, put]);
  useEffect(() => {
    held.current = holding;
    if (!holding) return showWaiting();
    // Put away and taken up again, the app may have them changed; an episode goes on in the locked phone.
    if (playing) return;
    const onHidden = () => { if (document.hidden) showWaiting(); };
    document.addEventListener("visibilitychange", onHidden);
    return () => document.removeEventListener("visibilitychange", onHidden);
  }, [holding, playing, showWaiting]);

  useNews(accountId !== null && mine && open ? { feed: "everything" } : null, APART_MS, page, (current) => read((account, slides) => {
    // A choice with nothing in it may be a server that has just started.
    if (!slides.length || !current()) return;
    waiting.current = { account, slides };
    if (!held.current) showWaiting();
  }));

  return { slides: mine ? showableSlides(mine.slides) : null, revision: mine?.revision ?? 0, refresh };
}
