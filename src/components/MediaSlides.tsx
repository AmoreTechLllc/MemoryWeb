import { t } from "@lingui/core/macro";
import { useLayoutEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import type { MediaSlide } from "../lib/api/types";
import { awaitedVideo } from "../lib/miniPlayer";
import { AltOverlay } from "./AltText";
import Picture from "./Picture";
import VideoPlayer, { AnimatedImage } from "./VideoPlayer";

const altOf = (slide: MediaSlide) => (slide.video ?? slide.image)?.alt;

/**
 * Several files of a post, at least one of them a video, in their author's order: swiped through one at a time, as a
 * set of pictures is. Only the file on screen and the ones beside it are there, so a post with many videos fetches no
 * more than it shows. Opened from the mini player, it starts at the video that plays there. `children` go on top (its "Hide again" button, which `corner` leaves room for).
 */
export default function MediaSlides({ slides, from, lang, className, contain = false, showAlt = true, corner = false, children }: {
  slides: MediaSlide[];
  /** Who its videos are from, for the mini player. */
  from?: ComponentProps<typeof VideoPlayer>["from"];
  /** The language of the post, for its descriptions. */
  lang?: string | null;
  className: string;
  contain?: boolean;
  /** Off where every description is written out already. */
  showAlt?: boolean;
  corner?: boolean;
  children?: ReactNode;
}) {
  const [first] = useState(() => {
    const awaited = awaitedVideo();
    return awaited === null ? 0 : Math.max(0, slides.findIndex(({ video }) => video?.src === awaited));
  });
  const [shot, setShot] = useState(first);
  const track = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (first > 0 && track.current) track.current.scrollLeft = first * track.current.clientWidth;
  }, [first]);
  const [altOpen, setAltOpen] = useState(false);
  const current = slides[Math.min(shot, slides.length - 1)];
  const fit = contain ? "object-contain" : "object-cover";
  return (
    <div role="group" aria-roledescription={t`carousel`} aria-label={t`${slides.length} files`} className={className}>
      <div
        ref={track}
        onScroll={({ currentTarget }) => {
          const next = Math.round(currentTarget.scrollLeft / currentTarget.clientWidth);
          if (next === shot) return;
          setShot(next);
          setAltOpen(false);
        }}
        className="no-scrollbar flex h-full snap-x snap-mandatory overflow-x-auto"
      >
        {slides.map((slide, index) => (
          <div key={index} role="group" aria-roledescription={t`slide`} aria-label={t`${index + 1} of ${slides.length}`} className="relative h-full w-full flex-none snap-center snap-always">
            {Math.abs(index - shot) <= 1 && (slide.video
              ? <VideoPlayer key={slide.video.src} video={slide.video} contain={contain} from={from} />
              : slide.image.gif
                ? <AnimatedImage src={slide.image.src} still={slide.image.still} alt={slide.image.alt ?? ""} className={`h-full w-full ${fit}`} />
                : <Picture src={slide.image.src} alt={slide.image.alt ?? ""} loading="lazy" className={`h-full w-full ${fit}`} />)}
          </div>
        ))}
      </div>
      <span className={`pointer-events-none absolute z-[2] rounded-full ${corner ? "right-[52px] top-[15px]" : "right-[11px] top-[9px]"} bg-[rgba(12,11,9,.7)] px-2 py-[3px] font-mono text-[11px] tabular-nums tracking-[0.027em] text-[#fffefb]`}>
        {shot + 1} / {slides.length}
      </span>
      {/* A video has its own controls along the bottom. */}
      {!current?.video && <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-[9px] flex justify-center gap-[5px]">
        {slides.map((_, index) => <span key={index} className={`h-[5px] rounded-full transition-[width] duration-200 ${index === shot ? "w-[15px] bg-[#fffefb]" : "w-[5px] bg-white/50"}`} />)}
      </span>}
      {current && <AltOverlay lang={lang} alt={altOf(current)} open={altOpen} onToggle={setAltOpen} badge={showAlt ? "left-[11px] top-[10px]" : undefined} />}
      {children}
    </div>
  );
}
