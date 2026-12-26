import { useEffect, useRef, type RefObject } from "react";
import { followNewPosts, type NewPostsIn } from "./api/newPosts";

/** How soon to see again whether the page can be read, when there is news but another page is on top of it. */
const COVERED_MS = 1_000;

/**
 * Calls `read` when `news` says there may be new posts: soon after the first word, then once per `apartMs` at most.
 * For lists beside a timeline (useQuietTimeline keeps those). With `news` null nothing is followed; when it is given
 * again, `read` is called for what came in between. Nothing is read while the app is hidden or another page covers `page`.
 */
export function useNews(news: NewPostsIn | null, apartMs: number, page: RefObject<HTMLElement | null>, read: () => Promise<void>) {
  const latest = useRef(read);
  useEffect(() => { latest.current = read; });
  // Kept while nothing is followed. The list was read when its screen opened.
  const readAt = useRef<number | null>(null);
  // As text, so that an equal value made anew at each render doesn't start the stream over.
  const newsIn = news ? JSON.stringify(news) : null;
  useEffect(() => {
    if (!newsIn) return;
    readAt.current ??= Date.now();
    let left = false;
    let busy = false;
    let owed = false;
    let timer = 0;
    const plan = (wait = 0) => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        timer = 0;
        // Coming back to the app, or back online, takes it up again.
        if (!owed || busy || document.hidden || !navigator.onLine) return;
        if (page.current?.closest(".page-previous")) return plan(COVERED_MS);
        owed = false;
        busy = true;
        readAt.current = Date.now();
        void latest.current()
          .catch(() => { if (!navigator.onLine) owed = true; })
          .finally(() => {
            busy = false;
            if (owed && !left) plan();
          });
      }, Math.max(wait, readAt.current! + apartMs - Date.now()));
    };
    const stop = followNewPosts(JSON.parse(newsIn) as NewPostsIn, () => {
      owed = true;
      if (!timer && !busy) plan();
    }, { atFirst: true });
    const resume = () => { if (owed && !busy) plan(); };
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("online", resume);
    return () => {
      left = true;
      stop();
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("online", resume);
    };
  }, [newsIn, apartMs, page]);
}
