import { useSyncExternalStore } from "react";
import { personPath } from "./api/accounts";
import type { LinkCard, Post } from "./api/types";
import { isHttpUrl } from "./sanitizeHtml";
import { mentionOf, tagOf } from "./textLinks";

/**
 * A quick look at a post, a profile or a link without leaving the page: held down on a touch screen, or Shift-clicked
 * (design: Link Peek.dc.html). What can be looked at says so in its `data-look`; mentions and links in a post's words
 * are recognised by themselves.
 */
export type Look =
  | { kind: "post"; uri: string }
  | { kind: "sample"; id: string }
  | { kind: "person"; id: string }
  | { kind: "link"; url: string; card?: LinkCard };

export const postLook = (post: Post): Look => (post.live ? { kind: "post", uri: post.live.uri } : { kind: "sample", id: post.id });

/** The `data-look` of an element that shows a post, a person or a link's card. */
export const lookData = (look: Look): string => JSON.stringify(look);

/** Where the whole of it opens in Paper; a link opens outside. */
export function lookPath(look: Exclude<Look, { kind: "link" }>): string {
  if (look.kind === "person") return personPath(look.id);
  return look.kind === "post" ? `/thread/?uri=${encodeURIComponent(look.uri)}` : `/post/${look.id}/`;
}

/** What has its own use for a press, so that the post around it isn't meant. */
const CONTROLS = "a, button, input, textarea, select, video, audio, [role=button], [role=link], [role=slider], [data-look]";

/** What a press on this element looks at. */
export function lookAt(target: EventTarget | null): Look | null {
  if (!(target instanceof Element) || target.closest("[data-quick-look]")) return null;
  const pressed = target.closest<HTMLElement>(CONTROLS);
  if (!pressed) return null;
  if (pressed.dataset.look) {
    const look = JSON.parse(pressed.dataset.look) as Look;
    return look.kind === "link" && !isHttpUrl(look.url) ? null : look;
  }
  const words = pressed.matches(".post-link, .post-html a");
  if (!words) return null;
  const said = pressed.textContent ?? "";
  const href = pressed.getAttribute("href");
  const mention = pressed.dataset.mention ?? mentionOf(said, href);
  if (mention) return { kind: "person", id: mention };
  // Mail and other addresses keep what the browser does with them.
  if (href && !tagOf(said)) return isHttpUrl(href) ? { kind: "link", url: href } : null;
  // A hashtag is a word of the post, as is a link whose address was unsafe and taken out.
  const post = pressed.parentElement?.closest<HTMLElement>("[data-look]");
  return post?.dataset.look ? JSON.parse(post.dataset.look) as Look : null;
}

let current: Look | null = null;
const listeners = new Set<() => void>();
const show = (look: Look | null) => {
  current = look;
  listeners.forEach((listener) => listener());
};
export const isLooking = () => current !== null;
export const openLook = (look: Look) => show(look);
export const closeLook = () => show(null);
export const useLook = () => useSyncExternalStore((listener) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}, () => current);

/** As long as in the design. An iPhone's own menus and text selection start after about the same time; index.css turns them off here. */
const HOLD_MS = 450;
/** A finger that moves this far scrolls. */
const STILL_PX = 10;
/** The click that lifting the finger makes comes within this time. */
const CLICK_MS = 400;

/** Listens for holds and Shift-clicks on the whole page. Returns how to stop. */
export function followHolds(): () => void {
  let press: { look: Look; x: number; y: number; timer: number } | null = null;
  let held = false;
  let lifted = 0;

  const letGo = () => {
    window.clearTimeout(press?.timer);
    press = null;
  };
  const open = () => {
    if (!press) return;
    const { look } = press;
    letGo();
    held = true;
    openLook(look);
  };
  const onDown = (event: PointerEvent) => {
    letGo();
    window.clearTimeout(lifted);
    held = false;
    // A second finger zooms. A mouse button held down selects text.
    if (event.pointerType === "mouse" || !event.isPrimary) return;
    const look = lookAt(event.target);
    if (look) press = { look, x: event.clientX, y: event.clientY, timer: window.setTimeout(open, HOLD_MS) };
  };
  const onMove = (event: PointerEvent) => {
    if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) > STILL_PX) letGo();
  };
  const onUp = () => {
    letGo();
    if (held) lifted = window.setTimeout(() => { held = false; }, CLICK_MS);
  };
  // Android's own long press can come first. Its menu would open over the look.
  const onMenu = (event: Event) => {
    if (!press && !held) return;
    event.preventDefault();
    open();
  };
  const shifted = (event: MouseEvent) => (event.shiftKey && event.button === 0 ? lookAt(event.target) : null);
  // Shift would select the text from the last click to here.
  const onMouseDown = (event: MouseEvent) => { if (shifted(event)) event.preventDefault(); };
  const onClick = (event: MouseEvent) => {
    const look = held ? null : shifted(event);
    if (!held && !look) return;
    held = false;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (look) openLook(look);
  };

  const all: [string, (event: never) => void][] = [
    ["pointerdown", onDown], ["pointermove", onMove], ["pointerup", onUp], ["pointercancel", onUp], ["scroll", letGo],
    ["contextmenu", onMenu], ["mousedown", onMouseDown], ["click", onClick],
  ];
  // First of all listeners: Framework7 and the element itself mustn't act on the click of a hold.
  for (const [type, listener] of all) window.addEventListener(type, listener as EventListener, { capture: true, passive: type === "scroll" || type === "pointermove" });
  return () => {
    letGo();
    window.clearTimeout(lifted);
    for (const [type, listener] of all) window.removeEventListener(type, listener as EventListener, { capture: true });
  };
}
