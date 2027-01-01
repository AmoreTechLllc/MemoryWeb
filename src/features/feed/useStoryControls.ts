import { useEffect, useRef, useState, type PointerEvent } from "react";

const TICK_MS = 50;
/** Moving the finger this far sideways is a swipe. */
const SWIPE_PX = 40;
const STOPS = "a[href], button:not(:disabled)";

/**
 * Where Tab can go: the story itself, on which it plays on, and its buttons, but not those on a slide out of view.
 * While it asks something, only the answers.
 */
function stopsIn(story: HTMLElement) {
  const asked = story.querySelector<HTMLElement>("[role=alertdialog]");
  const stops = [...(asked ?? story).querySelectorAll<HTMLElement>(STOPS)].filter((stop) => !stop.closest("[inert]"));
  return asked ? stops : [story, ...stops];
}

/**
 * How a full-screen story moves: it fills a bar and goes on when it is full, a tap goes back (left) or on (right),
 * a swipe does the same, holding it pauses, and the arrow and Escape keys do the same. `frame` names what is on screen.
 * `waiting`: the bar stands still, while a picture loads or something is asked first.
 *
 * With a keyboard, the story has the focus while it is open: Tab goes round it and its buttons, and it waits while
 * a button has the focus. Space pauses it, until the next one.
 */
export function useStoryControls({ frame, frameMs, waiting = false, onNext, onPrev, onClose }: { frame: string; frameMs: number; waiting?: boolean; onNext: () => void; onPrev: () => void; onClose: () => void }) {
  const [filled, setFilled] = useState({ frame, progress: 0 });
  const [touched, setTouched] = useState(false);
  const [onControl, setOnControl] = useState(false);
  const [stopped, setStopped] = useState<string | null>(null);
  const story = useRef<HTMLDivElement>(null);
  const paused = touched || onControl || stopped === frame;
  const down = useRef({ at: 0, x: 0 });
  const progress = filled.frame === frame ? filled.progress : 0;

  // Asked again each time: a button that goes away with the focus doesn't say so in every browser.
  useEffect(() => {
    const id = setInterval(() => {
      const at = document.activeElement;
      setOnControl(!!at && at !== story.current && !!story.current?.contains(at) && at.matches(":focus-visible"));
    }, TICK_MS);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (paused || waiting) return;
    const id = setInterval(() => setFilled((now) => ({ frame, progress: (now.frame === frame ? now.progress : 0) + TICK_MS / frameMs })), TICK_MS);
    return () => clearInterval(id);
  }, [paused, waiting, frame, frameMs]);

  useEffect(() => {
    if (progress < 1) return;
    const id = window.setTimeout(onNext, 0);
    return () => window.clearTimeout(id);
  }, [progress, onNext]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowRight") onNext();
      if (event.key === "ArrowLeft") onPrev();
      const at = document.activeElement;
      if (event.key === " " && !at?.matches(STOPS)) {
        event.preventDefault();
        if (!event.repeat) setStopped((now) => (now === frame ? null : frame));
      }
      if (event.key === "Tab" && story.current) {
        const stops = stopsIn(story.current);
        if (stops.length === 0) return;
        const from = stops.indexOf(at as HTMLElement);
        const to = from < 0 ? (event.shiftKey ? stops.length - 1 : 0) : (from + (event.shiftKey ? -1 : 1) + stops.length) % stops.length;
        event.preventDefault();
        stops[to].focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, onNext, onPrev, frame]);

  useEffect(() => {
    const before = document.activeElement;
    story.current?.focus({ preventScroll: true });
    return () => {
      if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = before; };
  }, []);

  return {
    progress,
    paused,
    /** For the element that holds the whole story. */
    dialog: { ref: story, role: "dialog", "aria-modal": true, tabIndex: -1, "aria-keyshortcuts": "Space ArrowLeft ArrowRight Escape" },
    /** For the element behind everything that can be tapped. */
    touch: {
      onPointerDown: (event: PointerEvent<HTMLElement>) => {
        down.current = { at: Date.now(), x: event.clientX };
        setTouched(true);
        event.currentTarget.setPointerCapture(event.pointerId);
      },
      onPointerUp: (event: PointerEvent<HTMLElement>) => {
        setTouched(false);
        const moved = event.clientX - down.current.x;
        if (Math.abs(moved) >= SWIPE_PX) return moved > 0 ? onPrev() : onNext();
        if (Date.now() - down.current.at >= 250) return;
        const box = event.currentTarget.getBoundingClientRect();
        if (event.clientX - box.left < box.width * 0.3) onPrev();
        else onNext();
      },
      onPointerCancel: () => setTouched(false),
    },
  };
}
