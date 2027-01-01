import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";

const LEAVE_MS = 280;

/**
 * Around a post in a list. Once it has `left`, it fades and the posts under it close up, and nothing of it stays. One off
 * screen, or for people who want less motion, is gone at once.
 */
export default function Leaving({ left, children }: { left: boolean; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [gone, setGone] = useState(left);
  if (!left && gone) setGone(false);

  useLayoutEffect(() => {
    const element = box.current;
    if (!left || !element) return;
    // The row of the list takes the space, and the list's gap with it.
    const row = element.closest<HTMLElement>("[data-post-row]") ?? element;
    const { top, bottom, height } = row.getBoundingClientRect();
    const view = row.closest(".page-content")?.getBoundingClientRect();
    const seen = height > 0 && view && bottom > view.top && top < view.bottom && !row.closest(".page-previous");
    if (!seen || typeof row.animate !== "function" || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setGone(true);
      return;
    }
    const list = getComputedStyle(row.parentElement!);
    const gap = Number.parseFloat(list.rowGap) || 0;
    row.style.pointerEvents = "none";
    // An edge-to-edge list draws its dividers as its own colour, which would show as a block behind the fading post.
    const lined = !/^(transparent|rgba\(0, 0, 0, 0\)|)$/.test(list.backgroundColor);
    if (lined) row.style.backgroundColor = "var(--surface)";
    const fade = element.animate([{ opacity: 1 }, { opacity: 0 }], { duration: LEAVE_MS * 0.4, easing: "ease-out", fill: "forwards" });
    const motion = row.animate([
      { height: `${height}px`, marginBottom: "0px", overflow: "hidden" },
      { height: `${height}px`, marginBottom: "0px", overflow: "hidden", offset: 0.4, easing: "cubic-bezier(.3,0,.1,1)" },
      { height: "0px", marginBottom: `${-gap}px`, overflow: "hidden" },
    ], { duration: LEAVE_MS, fill: "forwards" });
    let stopped = false;
    const settle = () => {
      if (stopped) return;
      flushSync(() => setGone(true));
      motion.cancel();
    };
    motion.finished.then(settle, () => undefined);
    return () => {
      stopped = true;
      row.style.pointerEvents = "";
      row.style.backgroundColor = "";
      fade.cancel();
      motion.cancel();
    };
  }, [left]);

  return left && gone ? null : <div ref={box}>{children}</div>;
}
