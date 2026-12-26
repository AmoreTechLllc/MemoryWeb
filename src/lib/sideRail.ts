import { useSyncExternalStore } from "react";
import { getPlatform } from "./platform";

/**
 * iPhone Duo keeps the camera, clock and battery in a strip down one side: closed, and open in landscape.
 * iOS reports it as a safe-area inset on that side only (84pt). Paper's pages stop at the strip, and its tabs
 * and New post button go in it (design/handoff/iphone-duo). Held open in portrait, the inset is at the top and
 * the usual layout applies.
 */
export type SideRail = { side: "left" | "right"; width: number };

type Window = {
  left: number;
  right: number;
  width: number;
  height: number;
  screen: [number, number];
  /** Opened from the Home Screen, where the page also lies under the strip. */
  standalone: boolean;
};

const DUO_STRIP = 84;
/** Narrower insets are not a strip that controls fit in. */
const NARROWEST = 60;
/** The full window's size in points when the strip shows: closed, and open in landscape. */
const DUO_WINDOWS = [
  { width: 466, height: 678 },
  { width: 951, height: 669 },
];
/** No iPad's short side is less than this; an iPad window can have any size, also one of iPhone Duo's. */
const IPAD_SHORT_SIDE = 744;

export function sideRailOf({ left, right, width, height, screen, standalone }: Window): SideRail | null {
  // Other iPhones held sideways have the same inset on both sides, which is not a strip.
  if (right >= NARROWEST && left < NARROWEST) return { side: "right", width: right };
  if (left >= NARROWEST && right < NARROWEST) return { side: "left", width: left };
  // Some iOS 26 and 27 releases report no insets to Home Screen apps while still drawing over them (WebKit bug 301994).
  // The window's own size tells: on a real iPhone Duo the display's reported size didn't. A window can be a little
  // shorter than the display, so only its width has to match.
  if (standalone && Math.min(...screen) < IPAD_SHORT_SIDE
    && DUO_WINDOWS.some((duo) => Math.abs(duo.width - width) <= 1 && height <= duo.height + 1 && height > duo.height * 0.8))
    return { side: "right", width: DUO_STRIP };
  return null;
}

let rail: SideRail | null = null;
const listeners = new Set<() => void>();

/** Follows the strip as the phone is folded, opened, turned or put in Split View. Call once, before the app renders. */
export function startSideRail() {
  if (getPlatform() !== "ios") return;
  const probe = (side: "left" | "right") => {
    const element = document.createElement("div");
    element.setAttribute("aria-hidden", "true");
    element.style.cssText = `position:absolute;top:0;left:0;height:0;visibility:hidden;pointer-events:none;width:env(safe-area-inset-${side},0px)`;
    document.documentElement.append(element);
    return element;
  };
  const left = probe("left");
  const right = probe("right");
  const measure = () => {
    const next = sideRailOf({
      left: left.offsetWidth,
      right: right.offsetWidth,
      width: window.innerWidth,
      height: window.innerHeight,
      screen: [window.screen.width, window.screen.height],
      standalone: window.matchMedia("(display-mode: standalone)").matches
        || (navigator as Navigator & { standalone?: boolean }).standalone === true,
    });
    if (next?.side === rail?.side && next?.width === rail?.width) return;
    rail = next;
    const root = document.documentElement;
    if (rail) {
      root.dataset.rail = rail.side;
      root.style.setProperty("--rail-width", `${rail.width}px`);
    } else {
      delete root.dataset.rail;
      root.style.removeProperty("--rail-width");
    }
    listeners.forEach((listener) => listener());
    // The page's width changed without the window's: Framework7 measures itself again.
    window.dispatchEvent(new Event("resize"));
  };
  measure();
  window.addEventListener("resize", measure);
  // The insets can settle after the window has its new size.
  const observer = new ResizeObserver(measure);
  observer.observe(left);
  observer.observe(right);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const useSideRail = () => useSyncExternalStore(subscribe, () => rail);
