import { t } from "@lingui/core/macro";
import { useLayoutEffect, useRef, type ReactNode } from "react";

/**
 * Several files, swiped through one at a time, with the place among them. Only the one on screen and those beside it
 * are there. `shot` is the one on screen; `children` go on top.
 */
export default function SlideTrack({ count, shot, onShot, slide, className, pill = "right-[11px] top-[9px]", dots = "light", children }: {
  count: number;
  shot: number;
  onShot: (shot: number) => void;
  slide: (index: number) => ReactNode;
  className: string;
  /** Where the count sits. */
  pill?: string;
  /** Light ones go over a picture, dark ones over a plain ground; a video has its own controls there. */
  dots?: "light" | "dark" | "none";
  children?: ReactNode;
}) {
  const track = useRef<HTMLDivElement>(null);
  const first = useRef(shot);
  useLayoutEffect(() => {
    if (first.current > 0 && track.current) track.current.scrollLeft = first.current * track.current.clientWidth;
  }, []);
  const at = Math.min(shot, count - 1);
  const [on, off] = dots === "dark" ? ["bg-ink", "bg-ink/30"] : ["bg-[#fffefb]", "bg-white/50"];
  return (
    <div role="group" aria-roledescription={t`carousel`} aria-label={t`${count} files`} className={className}>
      <div
        ref={track}
        onScroll={({ currentTarget }) => {
          const next = Math.round(currentTarget.scrollLeft / currentTarget.clientWidth);
          if (next !== shot) onShot(next);
        }}
        className="no-scrollbar flex h-full snap-x snap-mandatory overflow-x-auto"
      >
        {Array.from({ length: count }, (_, index) => (
          <div key={index} role="group" aria-roledescription={t`slide`} aria-label={t`${index + 1} of ${count}`} className="relative h-full w-full flex-none snap-center snap-always">
            {Math.abs(index - at) <= 1 && slide(index)}
          </div>
        ))}
      </div>
      <span className={`pointer-events-none absolute z-[2] rounded-full ${pill} bg-[rgba(12,11,9,.7)] px-2 py-[3px] font-mono text-[11px] tabular-nums tracking-[0.027em] text-[#fffefb]`}>
        {at + 1} / {count}
      </span>
      {dots !== "none" && <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-[9px] flex justify-center gap-[5px]">
        {Array.from({ length: count }, (_, index) => <span key={index} className={`h-[5px] rounded-full transition-[width] duration-200 ${index === at ? `w-[15px] ${on}` : `w-[5px] ${off}`}`} />)}
      </span>}
      {children}
    </div>
  );
}
