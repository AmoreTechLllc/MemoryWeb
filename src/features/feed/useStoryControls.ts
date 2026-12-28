import { useEffect, useRef, useState, type PointerEvent } from "react";

const TICK_MS = 50;
/** Moving the finger this far sideways is a swipe. */
const SWIPE_PX = 40;

/**
 * How a full-screen story moves: it fills a bar and goes on when it is full, a tap goes back (left) or on (right),
 * a swipe does the same, holding it pauses, and the arrow and Escape keys do the same. `frame` names what is on screen.
 * `waiting`: the bar stands still, while a picture loads or something is asked first.
 */
export function useStoryControls({ frame, frameMs, waiting = false, onNext, onPrev, onClose }: { frame: string; frameMs: number; waiting?: boolean; onNext: () => void; onPrev: () => void; onClose: () => void }) {
  const [filled, setFilled] = useState({ frame, progress: 0 });
  const [paused, setPaused] = useState(false);
  const down = useRef({ at: 0, x: 0 });
  const progress = filled.frame === frame ? filled.progress : 0;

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
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, onNext, onPrev]);

  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = before; };
  }, []);

  return {
    progress,
    paused,
    /** For the element behind everything that can be tapped. */
    touch: {
      onPointerDown: (event: PointerEvent<HTMLElement>) => {
        down.current = { at: Date.now(), x: event.clientX };
        setPaused(true);
        event.currentTarget.setPointerCapture(event.pointerId);
      },
      onPointerUp: (event: PointerEvent<HTMLElement>) => {
        setPaused(false);
        const moved = event.clientX - down.current.x;
        if (Math.abs(moved) >= SWIPE_PX) return moved > 0 ? onPrev() : onNext();
        if (Date.now() - down.current.at >= 250) return;
        const box = event.currentTarget.getBoundingClientRect();
        if (event.clientX - box.left < box.width * 0.3) onPrev();
        else onNext();
      },
      onPointerCancel: () => setPaused(false),
    },
  };
}
