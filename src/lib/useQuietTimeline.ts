import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { flushSync } from "react-dom";
import { FEEDS_STALE_EVENT } from "./api/feed";
import { MODERATION_CHANGED_EVENT } from "./api/client";
import { followNewPosts, type NewPostsIn } from "./api/newPosts";
import { scrollWasMoved } from "./barScroll";
import { insertQuietly, type OnScreen } from "./quietInsert";

/** No scrolling for this long counts as still: setting the position earlier would stop an iPhone's scroll in its tracks. */
const STILL_MS = 200;

type Row = { id: string };
type Page<T> = { posts: T[]; nextCursor: string | null };

function measure(list: HTMLElement, scroller: HTMLElement): (OnScreen & { rows: HTMLElement[] }) | null {
  const view = scroller.getBoundingClientRect();
  // A page behind another one, or not laid out, has no size: nothing is decided from it.
  if (!view.height || !list.isConnected) return null;
  const rows = [...list.querySelectorAll<HTMLElement>("[data-post-row]")];
  if (!rows.length) return null;
  const boxes = rows.map((row) => row.getBoundingClientRect());
  const inView = boxes.map(({ top, bottom }) => bottom > view.top && top < view.bottom);
  // A post that left keeps its row, which isn't laid out. A folded reply's is, without a height.
  const sized = boxes.filter(({ width }) => width > 0);
  // All of them left: there is nothing to hold in place, so what is new can go anywhere.
  if (!sized.length) return { rows, first: rows.length, last: -1, startInView: false, endInView: false };
  const box = { top: sized[0]!.top, bottom: sized.at(-1)!.bottom };
  const below = box.top >= view.bottom;
  const first = inView.indexOf(true);
  const last = inView.lastIndexOf(true);
  return {
    rows,
    // Off screen altogether: everything is after it, or everything is before it.
    first: first >= 0 ? first : below ? 0 : rows.length,
    last: last >= 0 ? last : below ? -1 : rows.length - 1,
    startInView: box.top >= view.top,
    endInView: box.bottom <= view.bottom,
  };
}

/** Makes a change to the list around a reader, at once, and puts what they read back where it was. */
export function keepPlace(list: HTMLElement | null, change: () => void) {
  const scroller = list?.closest<HTMLElement>(".page-content");
  const seen = list && scroller ? measure(list, scroller) : null;
  const row = seen && seen.first <= seen.last ? seen.rows[seen.first] : undefined;
  if (!scroller || !row) return change();
  const { top } = row.getBoundingClientRect();
  // As in useQuietInsert: the browser must not move the page a second time.
  const browserAnchor = scroller.style.getPropertyValue("overflow-anchor");
  scroller.style.setProperty("overflow-anchor", "none");
  flushSync(change);
  const moved = row.isConnected ? row.getBoundingClientRect().top - top : 0;
  if (Math.abs(moved) >= 1) {
    scroller.scrollTop += moved;
    scrollWasMoved(scroller);
  }
  requestAnimationFrame(() => scroller.style.setProperty("overflow-anchor", browserAnchor));
}

/**
 * Adds `newer` posts to the list while it is read, once the page is still, without moving what is on screen.
 * `list` is an element around the list, in which each of `rows`, in order, is a `data-post-row` element.
 */
function useQuietInsert<T extends Row>(list: RefObject<HTMLDivElement | null>, rows: T[], newer: T[] | null, onInsert: (rows: T[]) => void, arrange?: Timeline<T>["arrange"]) {
  const anchor = useRef<{ row: HTMLElement; top: number; scroller: HTMLElement } | null>(null);
  const latest = useRef({ rows, newer, onInsert, arrange });
  useLayoutEffect(() => { latest.current = { rows, newer, onInsert, arrange }; });

  // Before the reader sees the longer list: what they read goes back to where it was.
  useLayoutEffect(() => {
    const kept = anchor.current;
    anchor.current = null;
    if (!kept?.row.isConnected) return;
    const moved = kept.row.getBoundingClientRect().top - kept.top;
    if (Math.abs(moved) < 1) return;
    kept.scroller.scrollTop += moved;
    scrollWasMoved(kept.scroller);
  }, [rows]);

  const tryInsert = useCallback(() => {
    const now = latest.current;
    // With nothing on the page to move, what arrived is the list.
    if (!now.rows.length && now.newer?.length) {
      now.onInsert(now.arrange?.([], now.newer) ?? now.newer);
      return;
    }
    const scroller = list.current?.closest<HTMLElement>(".page-content");
    if (!list.current || !scroller || !now.newer?.length) return;
    const onScreen = measure(list.current, scroller);
    if (!onScreen || onScreen.rows.length !== now.rows.length) return;
    const next = insertQuietly(now.rows, now.arrange?.(now.rows, now.newer) ?? now.newer, onScreen);
    if (next === now.rows) return;
    // A list that starts below the screen has no post to hold in place: what goes in is below what is read.
    const row = onScreen.last < 0 ? null : onScreen.rows[Math.min(onScreen.first, onScreen.rows.length - 1)];
    if (row) anchor.current = { row, top: row.getBoundingClientRect().top, scroller };
    now.onInsert(next);
  }, [list]);

  // Tried again when what waits changes, not at every render.
  const waiting = newer?.map((post) => post.id).join(" ") ?? "";
  useEffect(() => {
    if (!waiting) return;
    if (!latest.current.rows.length) {
      tryInsert();
      return;
    }
    const scroller = list.current?.closest<HTMLElement>(".page-content");
    if (!scroller) return;
    let timer = 0;
    let touching = false;
    const whenStill = () => {
      window.clearTimeout(timer);
      if (!touching) timer = window.setTimeout(tryInsert, STILL_MS);
    };
    const onTouch = (event: TouchEvent) => {
      touching = event.touches.length > 0;
      whenStill();
    };
    // The browser's own way of keeping the place, where it has one, would move the page a second time.
    const browserAnchor = scroller.style.getPropertyValue("overflow-anchor");
    scroller.style.setProperty("overflow-anchor", "none");
    scroller.addEventListener("scroll", whenStill, { passive: true });
    for (const type of ["touchstart", "touchend", "touchcancel"] as const) scroller.addEventListener(type, onTouch, { passive: true });
    whenStill();
    // A post that leaves makes room without a scroll, and a list all gone can't be scrolled.
    const sized = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(whenStill);
    if (list.current) sized?.observe(list.current);
    return () => {
      sized?.disconnect();
      window.clearTimeout(timer);
      scroller.style.setProperty("overflow-anchor", browserAnchor);
      scroller.removeEventListener("scroll", whenStill);
      for (const type of ["touchstart", "touchend", "touchcancel"] as const) scroller.removeEventListener(type, onTouch);
    };
  }, [waiting, list, tryInsert]);
}

/**
 * While a timeline is open, newer posts are looked for when Memory says there are some, and this often in case it
 * can't; at most this many pages of them are read at once.
 */
const NEW_POSTS_MS = 60_000;
const MOST_NEW_PAGES = 3;
/** Word of new posts makes for one look in this time: a feed of whole networks always has some. */
const NEWS_MS = 5_000;
const BUSY_NEWS_MS = 20_000;
/** How soon to see again whether the timeline can be read, when there is news but another page is on top of it. */
const COVERED_MS = 1_000;

type Timeline<T extends Row> = {
  /** Which timeline this is, or null while there is none to follow (still loading, or not on screen). */
  key: string | null;
  /** The posts on the page, in order. */
  rows: T[];
  load: (cursor?: string) => Promise<Page<T>>;
  /** A post the page leaves out, such as one a keyword filter hides. */
  hides?: (post: T) => boolean;
  /** For a list that isn't newest first: the listed and the newer posts together in its order. */
  arrange?: (rows: T[], newer: T[]) => T[];
  /** `rows` with newer posts put in. */
  onInsert: (rows: T[]) => void;
  /** A newer first page that was read already. */
  given?: Page<T> | null;
  /** Where to hear of new posts as they come in. Best given before `key` is, while the first page loads. */
  news?: NewPostsIn;
  /** Looks once more after this long: more posts are known to be on their way. */
  soonMs?: number;
};

/**
 * Keeps a timeline up to date while it is read: looks for newer posts when there are some, and puts them in without moving
 * what is on screen (see useQuietInsert; the returned ref goes on an element around the list).
 */
export function useQuietTimeline<T extends Row>({ key, rows, load, hides, arrange, onInsert, given = null, news, soonMs }: Timeline<T>) {
  const [arrivals, setArrivals] = useState<{ key: string; posts: T[] } | null>(null);
  const latest = useRef({ rows, load });
  useEffect(() => { latest.current = { rows, load }; });
  // Counts changes of what the viewer hides: a page asked for before one isn't used after it.
  const asked = useRef(0);

  const take = useCallback(async (page: Page<T>, current: () => boolean) => {
    if (key === null) return;
    const known = new Set(latest.current.rows.map((post) => post.id));
    const posts = [...page.posts];
    let { nextCursor } = page;
    try {
      // A busy timeline can have more new posts than one page: the pages between them and the list are read too.
      for (let pages = 1; pages < MOST_NEW_PAGES && nextCursor && known.size && !posts.some((post) => known.has(post.id)) && current(); pages++) {
        const older = await latest.current.load(nextCursor);
        posts.push(...older.posts);
        nextCursor = older.nextCursor;
      }
    } catch {
      // Those already read are still worth showing.
    }
    if (current()) setArrivals({ key, posts });
  }, [key]);

  const list = useRef<HTMLDivElement>(null);
  // As text, so that an equal value made anew at each render doesn't start the stream over.
  const newsIn = news ? JSON.stringify(news) : null;
  // Followed while the first page is still on its way: a post stored just after that page was read isn't missed.
  const hear = useRef<(() => void) | null>(null);
  const heardEarly = useRef(false);
  useEffect(() => {
    heardEarly.current = false;
    if (!newsIn) return;
    return followNewPosts(JSON.parse(newsIn) as NewPostsIn, () => {
      if (hear.current) hear.current();
      else heardEarly.current = true;
    });
  }, [newsIn]);
  useEffect(() => {
    if (key === null) return;
    let left = false;
    let busy = false;
    let lookedAt = Date.now();
    let newsTimer = 0;
    // New posts were heard of and not looked for yet.
    let owed = false;
    const covered = () => Boolean(list.current?.closest(".page-previous"));
    const look = async () => {
      // Not while the reader is elsewhere: another browser tab, or a page opened on top of this one.
      if (busy || document.hidden || covered()) return;
      busy = true;
      owed = false;
      window.clearTimeout(newsTimer);
      newsTimer = 0;
      lookedAt = Date.now();
      const ask = asked.current;
      const current = () => !left && asked.current === ask;
      try {
        await take(await latest.current.load(), current);
      } catch {
        // Tried again in a minute, or once back online; what is on the page stays.
        if (!navigator.onLine) owed = true;
      } finally {
        busy = false;
      }
    };
    // The first word is acted on at once; those soon after a look wait, and make for one more look together.
    const apart = newsIn && /"feed":"(everything|fediverse|bluesky)"/.test(newsIn) ? BUSY_NEWS_MS : NEWS_MS;
    const lookForNews = (wait = 0) => {
      window.clearTimeout(newsTimer);
      newsTimer = window.setTimeout(() => {
        newsTimer = 0;
        // Coming back to the tab, or back online, takes it up again.
        if (!owed || document.hidden || !navigator.onLine) return;
        // A look under way may have asked just before the post was there.
        if (busy || covered()) lookForNews(COVERED_MS);
        else void look();
      }, Math.max(wait, lookedAt + apart - Date.now()));
    };
    const onNews = () => {
      owed = true;
      if (!newsTimer) lookForNews();
    };
    hear.current = onNews;
    if (heardEarly.current) {
      heardEarly.current = false;
      onNews();
    }
    const onHiddenChanged = () => {
      asked.current += 1;
      setArrivals(null);
    };
    const onVisible = () => {
      if (Date.now() - lookedAt >= NEW_POSTS_MS) void look();
      else if (owed) lookForNews();
    };
    const onOnline = () => { if (owed) lookForNews(); };
    const soon = soonMs === undefined ? 0 : window.setTimeout(() => void look(), soonMs);
    const timer = window.setInterval(() => void look(), NEW_POSTS_MS);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    window.addEventListener(FEEDS_STALE_EVENT, onHiddenChanged);
    window.addEventListener(MODERATION_CHANGED_EVENT, onHiddenChanged);
    return () => {
      left = true;
      hear.current = null;
      window.clearTimeout(newsTimer);
      window.clearTimeout(soon);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
      window.removeEventListener(FEEDS_STALE_EVENT, onHiddenChanged);
      window.removeEventListener(MODERATION_CHANGED_EVENT, onHiddenChanged);
    };
  }, [key, newsIn, soonMs, take]);

  useEffect(() => {
    if (!given) return;
    let left = false;
    const ask = asked.current;
    void take(given, () => !left && asked.current === ask);
    return () => { left = true; };
  }, [given, take]);

  const listed = new Set(rows.map((post) => post.id));
  const seen = new Set<string>();
  const waiting = arrivals?.key === key ? arrivals.posts.filter((post) => !hides?.(post) && !seen.has(post.id) && Boolean(seen.add(post.id))) : [];
  const newer = waiting.some((post) => !listed.has(post.id)) ? waiting : null;
  useQuietInsert(list, rows, newer, onInsert, arrange);
  return list;
}
