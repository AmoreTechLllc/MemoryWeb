import { useEffect, useSyncExternalStore } from "react";
import { useSettingEnabled } from "./settings";

// The tab bar and the compose button slide away when you scroll down and come
// back when you scroll up. They share this one switch so they always move together.

let hidden = false;
const listeners = new Set<() => void>();

function setHidden(value: boolean) {
  if (hidden === value) return;
  hidden = value;
  listeners.forEach((listener) => listener());
}

export function showBars() {
  setHidden(false);
}

const lastTop = new WeakMap<Element, number>();
let watching = false;

function startWatching() {
  if (watching) return;
  watching = true;
  // Scroll events don't bubble, so listen on the way down (capture).
  // Framework7 pages scroll inside an element called .page-content.
  document.addEventListener(
    "scroll",
    (e) => {
      const el = e.target;
      if (
        !(el instanceof HTMLElement) ||
        !el.classList.contains("page-content") ||
        // A quick look scrolls over the page, which stays where it is.
        el.closest("[data-quick-look]")
      )
        return;
      const top = el.scrollTop;
      // A page we haven't seen yet starts at the top
      const prev = lastTop.get(el) ?? 0;
      const delta = top - prev;
      if (Math.abs(delta) < 7) return;
      lastTop.set(el, top);
      if (delta > 0 && top > 56) setHidden(true);
      else if (delta < 0 || top <= 56) setHidden(false);
    },
    true,
  );
}

/** Call after moving a page's scroll position by code to keep the reader's place: that isn't a scroll the bars answer to. */
export function scrollWasMoved(el: Element) {
  lastTop.set(el, el.scrollTop);
}

export function useBarsHidden() {
  useEffect(startWatching, []);
  const hiddenByScroll = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    () => hidden,
  );
  return useSettingEnabled("hide-tab-bar", true) && hiddenByScroll;
}
