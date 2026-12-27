import { useEffect, useRef, useState, type PointerEvent } from "react";

const TICK_MS = 50;

/**
 * How a full-screen story moves: it fills a bar and goes on when it is full, a tap goes back (left) or on (right),
 * holding it pauses, and the arrow and Escape keys do the same. `frame` names what is on screen.
 */
export function useStoryControls({ frame, frameMs, onNext, onPrev, onClose }: { frame: string; frameMs: number; onNext: () => void; onPrev: () => void; onClose: () => void }) {
  const [filled, setFilled] = useState({ frame, progress: 0 });
  const [paused, setPaused] = useState(false);
  const downAt = useRef(0);
  const progress = filled.frame === frame ? filled.progress : 0;

  useEffect(() => {
    if (paused) return;
    const id = setInterval(() => setFilled((now) => ({ frame, progress: (now.frame === frame ? now.progress : 0) + TICK_MS / frameMs })), TICK_MS);
    return () => clearInterval(id);
  }, [paused, frame, frameMs]);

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
    /** For the element behind everything that can be tapped. */
    touch: {
      onPointerDown: (event: PointerEvent<HTMLElement>) => {
        downAt.current = Date.now();
        setPaused(true);
        event.currentTarget.setPointerCapture(event.pointerId);
      },
      onPointerUp: (event: PointerEvent<HTMLElement>) => {
        setPaused(false);
        if (Date.now() - downAt.current >= 250) return;
        const box = event.currentTarget.getBoundingClientRect();
        if (event.clientX - box.left < box.width * 0.3) onPrev();
        else onNext();
      },
      onPointerCancel: () => setPaused(false),
    },
  };
}
