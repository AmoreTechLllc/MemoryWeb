import { useEffect, useRef, useState } from "react";
import Icon from "./ui/Icon";
import type { PostVideo } from "../lib/api/types";
import { useSettingEnabled } from "../lib/settings";
import { attachVideo, claimPlayback, releasePlayback } from "../lib/videoSource";

const wantsLessMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

type Props = {
  video: PostVideo;
  className?: string;
  /** Shows the whole picture instead of filling the frame. */
  contain?: boolean;
  /** A clip: plays like a GIF does (looping, a tap pauses), but with sound the page turns on and off. */
  clip?: { muted: boolean };
};

/**
 * A post's video, in its frame. With "Autoplay video" on it plays muted while it is on screen; off, it waits for a
 * tap. Nothing but the still image is fetched before it plays. It is only ever mounted where nothing covers it, so a
 * covered or locked video isn't fetched, and covering it again stops it. A GIF loops without sound, and a tap stops it.
 */
export default function VideoPlayer({ video, className = "", contain = false, clip }: Props) {
  const frame = useRef<HTMLDivElement>(null);
  const element = useRef<HTMLVideoElement>(null);
  const isClip = clip !== undefined;
  const loops = video.loop === true || isClip;
  const autoplay = useSettingEnabled("autoplay-video", true) && !wantsLessMotion();
  const [started, setStarted] = useState(false);
  const [failed, setFailed] = useState(false);
  const [paused, setPaused] = useState(true);
  // Started by a tap, a video has its sound; started by itself, it is muted.
  const [tapped, setTapped] = useState(false);
  // The reader stopped it: scrolling back to it doesn't start it again.
  const stopped = useRef(false);
  const inView = useRef(false);
  const muted = clip ? clip.muted : video.loop === true || !tapped;

  useEffect(() => {
    if (!started || failed) return;
    const target = element.current;
    if (!target) return;
    const release = attachVideo(target, video.src, {
      ready: () => { void target.play().catch(() => undefined); },
      failed: () => setFailed(true),
    });
    return () => {
      release();
      releasePlayback(target);
    };
  }, [started, failed, video.src]);

  // Plays on screen, rests off it: scrolled away, behind another tab of the app, or under a page opened on top.
  useEffect(() => {
    const box = frame.current;
    if (!box) return;
    const page = box.closest(".page");
    let covered = false;
    const follow = () => {
      const target = element.current;
      if (inView.current && !covered && !document.hidden) {
        if (!autoplay || stopped.current) return;
        setStarted(true);
        if (target?.currentSrc) void target.play().catch(() => undefined);
      } else if (isClip && !covered && !document.hidden) {
        // Leaving the Clips tab: prepareClipTabChange stops the clip, or keeps it going in picture in picture.
      } else if (target && !target.paused && document.pictureInPictureElement !== target) {
        target.pause();
      }
    };
    const observer = new IntersectionObserver(([entry]) => {
      inView.current = (entry?.intersectionRatio ?? 0) >= 0.6;
      follow();
    }, { threshold: [0, 0.6] });
    const onOut = () => { covered = true; follow(); };
    const onIn = () => { covered = false; follow(); };
    observer.observe(box);
    page?.addEventListener("page:beforeout", onOut);
    page?.addEventListener("page:afterin", onIn);
    document.addEventListener("visibilitychange", follow);
    return () => {
      observer.disconnect();
      page?.removeEventListener("page:beforeout", onOut);
      page?.removeEventListener("page:afterin", onIn);
      document.removeEventListener("visibilitychange", follow);
    };
  }, [autoplay, isClip]);

  const toggle = () => {
    const target = element.current;
    if (!started) {
      stopped.current = false;
      setTapped(true);
      setStarted(true);
    } else if (target?.paused) {
      stopped.current = false;
      void target.play().catch(() => undefined);
    } else {
      stopped.current = true;
      target?.pause();
    }
  };
  const noun = video.loop ? "GIF" : "video";
  const waiting = !started || (loops && paused);

  return (
    // A tap on the player is for the player, not for opening the post.
    <div ref={frame} onClick={(event) => event.stopPropagation()} className={`relative h-full w-full overflow-hidden bg-[#100f0d] ${className}`}>
      <video
        ref={element}
        poster={video.poster}
        muted={muted}
        loop={loops}
        controls={started && !loops && !failed}
        playsInline
        preload="none"
        aria-label={video.alt || (video.loop ? "GIF" : "Video")}
        onPlay={(event) => { setPaused(false); claimPlayback(event.currentTarget); }}
        onPause={() => setPaused(true)}
        onError={(event) => { if (event.currentTarget.getAttribute("src")) setFailed(true); }}
        className={`absolute inset-0 h-full w-full ${contain ? "object-contain" : "object-cover"}`}
      />
      {failed ? (
        <div role="status" className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/70 px-6 text-center text-[14px] text-white">
          <span>This {noun} couldn’t be played.</span>
          <button type="button" onClick={() => { setTapped(true); setFailed(false); setStarted(true); }} className="rounded-full border border-white/40 px-4 py-2 text-[13px] font-semibold">Try again</button>
        </div>
      ) : (loops || !started) && (
        <button type="button" aria-label={`${waiting ? "Play" : "Pause"} ${noun}`} onClick={toggle} className="absolute inset-0 grid cursor-pointer place-items-center border-0 bg-transparent p-0 focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-white">
          {waiting && <span className="grid h-14 w-14 place-items-center rounded-full border border-white/30 bg-[rgba(12,11,9,.52)] text-[#fffefb] backdrop-blur-[4px]"><Icon name="play_arrow" size={22} filled className="ml-0.5"/></span>}
        </button>
      )}
    </div>
  );
}

/** An animated picture. It moves on its own only when video may; otherwise a tap starts and stops it. */
export function AnimatedImage({ src, still, alt, className }: { src: string; still?: string; alt: string; className: string }) {
  const autoplay = useSettingEnabled("autoplay-video", true) && !wantsLessMotion();
  const [choice, setChoice] = useState<boolean | null>(null);
  const moving = choice ?? autoplay;
  return <>
    {moving || still
      ? <img src={moving ? src : still} alt={alt} loading="lazy" className={className}/>
      : <span role="img" aria-label={alt || "GIF"} className={`block bg-chip ${className}`}/>}
    <button type="button" aria-label={`${moving ? "Pause" : "Play"} GIF`} onClick={(event) => { event.stopPropagation(); setChoice(!moving); }} className="absolute inset-0 grid cursor-pointer place-items-center border-0 bg-transparent p-0 focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-white">
      {!moving && <span className="grid h-14 w-14 place-items-center rounded-full border border-white/30 bg-[rgba(12,11,9,.52)] text-[#fffefb]"><Icon name="play_arrow" size={22} filled className="ml-0.5"/></span>}
    </button>
  </>;
}
