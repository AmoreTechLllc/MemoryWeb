import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { closeMiniPlayer } from "../lib/miniPlayer";
import { resized, settle, clampSize, type Corner } from "../lib/miniPlayerPlace";

const EASE = "cubic-bezier(.32,.72,0,1)";
type Finger = { x: number; y: number };

/** The pages' size: beside a menu that stays open, and without the strip that an iPhone Duo keeps for itself. */
const readArea = () => {
  const pages = document.querySelector(".app-shell > .views") ?? document.body;
  return `${Math.round(pages.getBoundingClientRect().width)}x${window.innerHeight}`;
};
const onResize = (listener: () => void) => {
  window.addEventListener("resize", listener);
  return () => window.removeEventListener("resize", listener);
};
export function useArea() {
  const [width, height] = useSyncExternalStore(onResize, readArea).split("x").map(Number);
  return { width: width!, height: height! };
}

function keptSize(key: string): number | null {
  try {
    const kept = Number(localStorage.getItem(key));
    return kept > 0 ? clampSize(kept) : null;
  } catch {
    return null;
  }
}

/** How large the reader made it, kept for the next time. */
export function useSize(key: string, usual: number) {
  const [size, setSize] = useState(() => keptSize(key));
  const change = (next: number) => {
    setSize(clampSize(next));
    try {
      localStorage.setItem(key, String(clampSize(next)));
    } catch {
      // It holds until Paper is closed.
    }
  };
  return [size ?? usual, change] as const;
}

/**
 * Moves a floating box: dragged to any corner, and off a side to close it. `onTap` is a touch that didn't move it, and
 * `pinch` makes it larger or smaller with two fingers, by a factor of what it was.
 */
export function useFloating(first: Corner, { onTap, pinch }: { onTap?: (event: React.PointerEvent) => void; pinch?: { start: () => void; by: (factor: number) => void } } = {}) {
  const [corner, setCorner] = useState(first);
  const [landed, setLanded] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; dx: number; dy: number; at: number; speed: number } | null>(null);
  const fingers = useRef(new Map<number, Finger>());
  const apart = useRef(0);
  /** Where it was let go, to move from there into its corner. */
  const from = useRef<DOMRect | null>(null);

  useLayoutEffect(() => {
    const element = box.current;
    const start = from.current;
    from.current = null;
    if (!element || !start) return;
    element.style.transform = "";
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const end = element.getBoundingClientRect();
    element.animate([{ transform: `translate(${start.left - end.left}px,${start.top - end.top}px)` }, { transform: "none" }], { duration: 320, easing: EASE });
  }, [landed]);

  const between = () => {
    const [one, two] = [...fingers.current.values()];
    return one && two ? Math.hypot(one.x - two.x, one.y - two.y) : 0;
  };
  const letGo = (event: React.PointerEvent, cancelled = false) => {
    fingers.current.delete(event.pointerId);
    const moved = drag.current;
    const element = box.current;
    if (!moved || moved.id !== event.pointerId || !element) return;
    drag.current = null;
    if (Math.hypot(moved.dx, moved.dy) < 5) {
      element.style.transform = "";
      if (!cancelled) onTap?.(event);
      return;
    }
    from.current = element.getBoundingClientRect();
    const area = document.body.getBoundingClientRect();
    // Held still before it was let go, it wasn't flicked.
    const speed = event.timeStamp - moved.at > 80 ? 0 : moved.speed;
    const next = cancelled ? corner : settle(from.current, { left: area.left, top: 0, width: area.width, height: window.innerHeight }, speed);
    if (next === "close") {
      from.current = null;
      closeMiniPlayer();
      return;
    }
    setCorner(next);
    setLanded((count) => count + 1);
  };
  const dragging = {
    onPointerDown: (event: React.PointerEvent) => {
      if (event.button !== 0 || (event.target as Element).closest("button, input, [role=slider]")) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pinch && fingers.current.size === 2) {
        drag.current = null;
        if (box.current) box.current.style.transform = "";
        apart.current = between();
        pinch.start();
      } else if (fingers.current.size === 1) {
        drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, dx: 0, dy: 0, at: event.timeStamp, speed: 0 };
      }
    },
    onPointerMove: (event: React.PointerEvent) => {
      const finger = fingers.current.get(event.pointerId);
      if (finger) Object.assign(finger, { x: event.clientX, y: event.clientY });
      if (pinch && fingers.current.size === 2 && apart.current > 0) return pinch.by(between() / apart.current);
      const now = drag.current;
      if (!now || now.id !== event.pointerId || !box.current) return;
      const dx = event.clientX - now.x;
      now.speed = (dx - now.dx) / Math.max(1, event.timeStamp - now.at);
      Object.assign(now, { dx, dy: event.clientY - now.y, at: event.timeStamp });
      box.current.style.transform = `translate(${now.dx}px,${now.dy}px)`;
    },
    onPointerUp: (event: React.PointerEvent) => letGo(event),
    onPointerCancel: (event: React.PointerEvent) => letGo(event, true),
  };
  return { box, corner, dragging };
}

/** What the grip in the box's inner corner does: dragged, or moved with the arrow keys. */
export function useGrip(size: number, setSize: (size: number) => void, corner: Corner, ratio: number) {
  const grip = useRef<{ id: number; x: number; y: number; size: number } | null>(null);
  const stop = (event: React.PointerEvent) => { if (grip.current?.id === event.pointerId) grip.current = null; };
  return {
    onPointerDown: (event: React.PointerEvent) => {
      if (event.button !== 0) return;
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      grip.current = { id: event.pointerId, x: event.clientX, y: event.clientY, size };
    },
    onPointerMove: (event: React.PointerEvent) => {
      const start = grip.current;
      if (start?.id === event.pointerId) setSize(resized(start.size, corner, event.clientX - start.x, event.clientY - start.y, ratio));
    },
    onPointerUp: stop,
    onPointerCancel: stop,
    onKeyDown: (event: React.KeyboardEvent) => {
      const step = { ArrowUp: 32, ArrowRight: 32, ArrowDown: -32, ArrowLeft: -32 }[event.key];
      if (!step) return;
      event.preventDefault();
      event.stopPropagation();
      setSize(size + step);
    },
  };
}
