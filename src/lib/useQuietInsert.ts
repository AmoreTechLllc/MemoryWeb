import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { insertQuietly, type OnScreen } from "./quietInsert";

/** No scrolling for this long counts as still: setting the position earlier would stop an iPhone's scroll in its tracks. */
const STILL_MS = 200;

type Row = { id: string };

function measure(list: HTMLElement, scroller: HTMLElement): (OnScreen & { rows: HTMLElement[] }) | null {
  const view = scroller.getBoundingClientRect();
  // A page behind another one, or not laid out, has no size: nothing is decided from it.
  if (!view.height || !list.isConnected) return null;
  const rows = [...list.children] as HTMLElement[];
  const inView = rows.map((row) => row.getBoundingClientRect()).map(({ top, bottom }) => bottom > view.top && top < view.bottom);
  const box = list.getBoundingClientRect();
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

/**
 * Adds `newer` posts to the list while it is read, once the page is still, without moving what is on screen.
 * Give the returned ref to the element whose children are the posts, one each and in the order of `rows`.
 */
export function useQuietInsert<T extends Row>(rows: T[], newer: T[] | null, onInsert: (rows: T[]) => void) {
  const list = useRef<HTMLDivElement>(null);
  const anchor = useRef<{ row: HTMLElement; top: number; scroller: HTMLElement } | null>(null);
  const latest = useRef({ rows, newer, onInsert });
  useLayoutEffect(() => { latest.current = { rows, newer, onInsert }; });

  // Before the reader sees the longer list: what they read goes back to where it was.
  useLayoutEffect(() => {
    const kept = anchor.current;
    anchor.current = null;
    if (!kept?.row.isConnected) return;
    const moved = kept.row.getBoundingClientRect().top - kept.top;
    if (Math.abs(moved) >= 1) kept.scroller.scrollTop += moved;
  }, [rows]);

  const tryInsert = useCallback(() => {
    const now = latest.current;
    const scroller = list.current?.closest<HTMLElement>(".page-content");
    if (!list.current || !scroller || !now.newer?.length) return;
    const onScreen = measure(list.current, scroller);
    if (!onScreen || onScreen.rows.length !== now.rows.length) return;
    const next = insertQuietly(now.rows, now.newer, onScreen);
    if (next === now.rows) return;
    const row = onScreen.rows[Math.min(onScreen.first, onScreen.rows.length - 1)];
    if (row) anchor.current = { row, top: row.getBoundingClientRect().top, scroller };
    now.onInsert(next);
  }, []);

  // Tried again when what waits changes, not at every render.
  const waiting = newer?.map((post) => post.id).join(" ") ?? "";
  useEffect(() => {
    const scroller = list.current?.closest<HTMLElement>(".page-content");
    if (!waiting || !scroller) return;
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
    return () => {
      window.clearTimeout(timer);
      scroller.style.setProperty("overflow-anchor", browserAnchor);
      scroller.removeEventListener("scroll", whenStill);
      for (const type of ["touchstart", "touchend", "touchcancel"] as const) scroller.removeEventListener(type, onTouch);
    };
  }, [waiting, tryInsert]);

  return list;
}
