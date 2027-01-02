import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Contained from "./Contained";
import Icon from "./ui/Icon";
import Picture from "./Picture";
import type { PostVideo } from "../lib/api/types";
import { useSettingEnabled } from "../lib/settings";
import { setShownClip } from "../lib/clipPlayback";
import { comesThroughPipeline, retryDelay } from "../lib/mediaRetry";
import { arrive, comeBack, followReader, miniPlayer, offerPlace, playInMiniPlayer, readyToFollow, takeOut, useInMiniPlayer } from "../lib/miniPlayer";
import { useCaptions, useGivenCaptions } from "../lib/captions";
import { isLooking } from "../lib/quickLook";
import { attachVideo, claimPlayback, releasePlayback } from "../lib/videoSource";

const wantsLessMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

type Props = {
  video: PostVideo;
  className?: string;
  /** Shows the whole picture instead of filling the frame. */
  contain?: boolean;
  /**
   * A clip: plays like a GIF does (looping, a tap pauses), but with sound the page turns on and off. `onMuted` tells
   * the page when the sound was turned on or off in the mini player, `onLength` how long the video is once that is known,
   * and `onTime` where it is while it plays.
   */
  clip?: { muted: boolean; onMuted: (muted: boolean) => void; onLength?: (seconds: number) => void; onTime?: (at: number, seconds: number) => void };
  /** Whose it is and its post's page, for the mini player. Without it, the video stays in its place. */
  from?: { title: string; by?: string; page?: string; author?: string };
};

/** iOS starts a video with sound only where that very one was tapped before; other browsers need one tap anywhere. */
const eachNeedsATap = () => navigator.vendor.startsWith("Apple");

/**
 * A post's video, in its frame. With "Autoplay video" on it plays muted while it is on screen; off, it waits for a
 * tap. Nothing but the still image is fetched before it plays. It is only ever mounted where nothing covers it, so a
 * covered or locked video isn't fetched, and covering it again stops it. A GIF loops without sound, and a tap stops it.
 * A video can be moved into the mini player, and goes on here when it comes back. One that is heard moves there by
 * itself when the reader leaves it, and back when they return.
 */
export default function VideoPlayer(props: Props) {
  const fallback = <p role="status" className={`flex h-full w-full items-center justify-center bg-[#100f0d] px-6 text-center text-[14px] text-white ${props.className ?? ""}`}>{props.video.loop ? t`This GIF couldn’t be played.` : t`This video couldn’t be played.`}</p>;
  return <Contained fallback={fallback}><Player {...props} /></Contained>;
}

function Player({ video, className = "", contain = false, clip, from }: Props) {
  const frame = useRef<HTMLDivElement>(null);
  const element = useRef<HTMLVideoElement>(null);
  const isClip = clip !== undefined;
  const loops = video.loop === true || isClip;
  const autoplay = useSettingEnabled("autoplay-video", true) && !wantsLessMotion();
  const [started, setStarted] = useState(false);
  const [failed, setFailed] = useState(false);
  // Our media pipeline may still be fetching it from its server: then it is asked for again.
  const [attempt, setAttempt] = useState(0);
  const [fetching, setFetching] = useState(false);
  const failures = useRef(0);
  const nextTry = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [paused, setPaused] = useState(true);
  // Started by a tap, a video has its sound; started by itself, it is muted.
  const [tapped, setTapped] = useState(false);
  // The reader stopped it: scrolling back to it doesn't start it again.
  const stopped = useRef(false);
  const inView = useRef(false);
  /** Not all of it is in view, but enough to still be watching it. */
  const glimpsed = useRef(false);
  const everTapped = useRef(false);
  const follows = useSettingEnabled("clip-pip", true);
  // In view, on the page in front, in the tab in front.
  const watched = useRef(false);
  const onMuted = clip?.onMuted;
  const muted = clip ? clip.muted : video.loop === true || !tapped;
  const away = useInMiniPlayer(video.src) && !video.loop;
  /** Where it goes on from, once it has loaded. */
  const startAt = useRef(0);
  const title = from?.title ?? "";
  const by = from?.by;
  const page = from?.page;
  const author = from?.author;
  const item = useMemo(() => ({ kind: "video" as const, src: video.src, image: video.poster, captions: video.captions, title: title || video.alt || t`Video`, by, page, author, loop: isClip, clip: isClip }), [video, title, by, page, author, isClip]);

  // Moved out: this place gives its copy up, and starts nothing by itself.
  const [wasAway, setWasAway] = useState(away);
  if (away !== wasAway) {
    setWasAway(away);
    if (away) {
      setStarted(false);
      setFetching(false);
    }
  }
  useEffect(() => {
    // Asked again here: a page opened by "Back to post" may have taken it over already.
    if (!away || miniPlayer().item?.src !== video.src) return;
    stopped.current = true;
    clearTimeout(nextTry.current);
  }, [away, video.src]);

  const resume = useCallback(({ time, muted: silent, playing }: { time: number; muted: boolean; playing: boolean }) => {
    clearTimeout(nextTry.current);
    failures.current = 0;
    startAt.current = time;
    stopped.current = !playing;
    setTapped(!silent);
    onMuted?.(silent);
    setFailed(false);
    setStarted(true);
  }, [onMuted]);
  useEffect(() => {
    if (video.loop) return;
    return offerPlace({ src: video.src, clip: isClip, shown: () => inView.current, resume });
  }, [video, isClip, resume]);
  useEffect(() => {
    if (isClip && element.current) return setShownClip({ element: element.current, item });
  }, [isClip, item]);

  const fail = useCallback(() => {
    clearTimeout(nextTry.current);
    const delay = retryDelay(video.src, ++failures.current);
    setFetching(delay !== null);
    if (delay === null) setFailed(true);
    else nextTry.current = setTimeout(() => setAttempt((count) => count + 1), delay);
  }, [video.src]);
  useEffect(() => () => clearTimeout(nextTry.current), [video.src]);

  useEffect(() => {
    if (!started || failed) return;
    const target = element.current;
    if (!target) return;
    const at = startAt.current;
    // Kept until it has loaded, for when it has to be asked for again.
    const goOn = () => {
      startAt.current = 0;
      target.currentTime = at;
    };
    if (at > 0) target.addEventListener("loadedmetadata", goOn, { once: true });
    const release = attachVideo(target, video.src, {
      ready: () => {
        // Asked for again after the reader scrolled on: it waits until they are back.
        if (failures.current > 0 && !watched.current) return;
        if (stopped.current) {
          target.preload = "metadata";
          return;
        }
        void target.play().catch(() => undefined);
      },
      failed: fail,
    });
    return () => {
      target.removeEventListener("loadedmetadata", goOn);
      release();
      releasePlayback(target);
    };
  }, [started, failed, video.src, attempt, fail]);

  // What the page's coming and going does to it, kept apart so that following it starts only once.
  const leave = useRef<(target: HTMLVideoElement) => boolean>(() => false);
  const returnTo = useRef<() => boolean>(() => false);
  useEffect(() => {
    leave.current = (target) => Boolean(from) && follows && !loops && !target.muted && target.volume > 0 && !target.ended && followReader(item, target.currentTime);
    returnTo.current = () => {
      if (loops) return false;
      const byItself = from && (!eachNeedsATap() || everTapped.current);
      const place = arrive(video.src) ?? (byItself ? comeBack(video.src) : null);
      if (place) resume(place);
      return place !== null;
    };
  }, [from, follows, loops, item, resume, video.src]);

  // Heard in a quick look that is closed, or that opens its post, it goes on like one whose page is left.
  useLayoutEffect(() => {
    const target = element.current;
    if (!target?.closest(".quick-look")) return;
    return () => { if (!isLooking() && !target.paused) leave.current(target); };
  }, []);

  // Plays on screen, rests off it: scrolled away, behind another tab of the app, or under a page opened on top.
  useEffect(() => {
    const box = frame.current;
    if (!box) return;
    const page = box.closest(".page");
    let covered = false;
    let seen = 0;
    /** The reader is back on its page or tab, where they left it, which may show less of it than a scroll asks for. */
    const backAt = () => glimpsed.current && !covered && !document.hidden && returnTo.current();
    const follow = () => {
      const target = element.current;
      watched.current = inView.current && !covered && !document.hidden;
      if (watched.current) {
        if (returnTo.current()) return;
        if (!autoplay || stopped.current) return;
        setStarted(true);
        if (target?.currentSrc) void target.play().catch(() => undefined);
      } else if (isClip && !covered && !document.hidden) {
        // Another tab was opened. From a tap, prepareClipTabChange has moved the clip into the mini player already.
        if (target && !target.paused && document.pictureInPictureElement !== target) target.pause();
      } else if (target && !target.paused && document.pictureInPictureElement !== target) {
        if (!document.hidden) {
          if (!covered && glimpsed.current && !target.muted) return;
          if (leave.current(target)) return;
        }
        target.pause();
      }
    };
    const observer = new IntersectionObserver(([entry]) => {
      // Most of it is seen, or it fills most of the screen: on a wide one a tall video never fits whole. In a tab that
      // was left, the screen counts as nothing high, and so would the video that fills it. One beside the file that is
      // shown is as high, but not as wide.
      inView.current = entry !== undefined && entry.isIntersecting && (entry.intersectionRatio >= 0.6
        || (entry.intersectionRect.height >= (entry.rootBounds?.height ?? Infinity) * 0.6 && entry.intersectionRect.width >= entry.boundingClientRect.width * 0.6));
      glimpsed.current = entry !== undefined && entry.intersectionRatio >= 0.3;
      const appeared = seen === 0;
      seen = entry?.intersectionRatio ?? 0;
      if (!(appeared && backAt())) follow();
    }, { threshold: [0, 0.2, 0.3, 0.4, 0.5, 0.6] });
    const onOut = () => { covered = true; follow(); };
    const onIn = () => { covered = false; if (!backAt()) follow(); };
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
  const popOut = () => {
    const target = element.current;
    playInMiniPlayer(item, { at: started ? target?.currentTime : 0, muted: started && target?.muted });
  };
  const captions = useCaptions(element, started && !failed && !video.loop, muted);
  const given = useGivenCaptions(video.captions, started && !failed && !video.loop);
  const waiting = !started || (loops && paused);
  // A still that comes through our pipeline is made from the video, which is fetched for it: only once it is on screen.
  const stillApart = !started && video.poster !== undefined && comesThroughPipeline(video.poster);

  return (
    // A tap on the player is for the player, not for opening the post.
    <div ref={frame} onClick={(event) => { event.stopPropagation(); everTapped.current = true; if (from && !loops) readyToFollow(); }} className={`relative h-full w-full overflow-hidden bg-[#100f0d] ${className}`}>
      <video
        ref={element}
        poster={stillApart ? undefined : video.poster}
        muted={muted}
        loop={loops}
        controls={started && !loops && !failed}
        playsInline
        preload="none"
        aria-label={video.alt || (video.loop ? "GIF" : t`Video`)}
        onLoadedMetadata={(event) => clip?.onLength?.(event.currentTarget.duration)}
        onTimeUpdate={clip?.onTime && ((event) => { if (!event.currentTarget.paused) clip.onTime?.(event.currentTarget.currentTime, event.currentTarget.duration); })}
        onPlaying={() => { failures.current = 0; setFetching(false); }}
        onPlay={(event) => { stopped.current = false; setPaused(false); claimPlayback(event.currentTarget); }}
        onPause={() => setPaused(true)}
        onVolumeChange={(event) => { if (!event.currentTarget.paused) claimPlayback(event.currentTarget); }}
        onError={(event) => { if (event.currentTarget.getAttribute("src")) fail(); }}
        className={`absolute inset-0 h-full w-full ${contain ? "object-contain" : "object-cover"}`}
      >
        {given && <track key={given.src} kind="captions" src={given.src} srcLang={given.language} label={given.label}/>}
      </video>
      {stillApart && <span aria-hidden="true" className="absolute inset-0"><Picture src={video.poster!} alt="" loading="lazy" className={`h-full w-full ${contain ? "object-contain" : "object-cover"}`}/></span>}
      {captions.available && !failed && !away && <>
        {captions.words && <p className={`pointer-events-none absolute z-[2] flex justify-center ${isClip ? "bottom-[206px] left-4 right-[68px]" : from ? "inset-x-[52px] bottom-[52px]" : "inset-x-3 bottom-[52px]"}`}><span className="max-w-[34em] whitespace-pre-line rounded-[6px] bg-black/75 px-2.5 py-1 text-center text-[15px] leading-[1.35] text-white [text-wrap:balance]">{captions.words}</span></p>}
        <button type="button" aria-label={t`Captions`} aria-pressed={captions.on} onClick={captions.toggle} className={`absolute z-[3] flex h-[26px] items-center rounded-[5px] border px-[7px] font-mono text-[11px] font-semibold tracking-[0.059em] after:absolute after:-inset-2 ${captions.on ? "border-transparent bg-[#fffefb] text-[#100f0d]" : "border-white/[.28] bg-[rgba(12,11,9,.66)] text-[#fffefb]"} ${isClip ? "bottom-[166px] left-4" : video.alt ? "left-[62px] top-[10px]" : "left-[11px] top-[10px]"}`}>CC</button>
      </>}
      {fetching && !failed && <div role="status" className="pointer-events-none absolute inset-x-0 bottom-3 text-center text-[13px] text-white"><span className="rounded-full bg-black/70 px-3 py-1.5">{video.loop ? t`Getting this GIF…` : t`Getting this video…`}</span></div>}
      {failed ? (
        <div role="status" className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/70 px-6 text-center text-[14px] text-white">
          <span>{video.loop ? t`This GIF couldn’t be played.` : t`This video couldn’t be played.`}</span>
          <button type="button" onClick={() => { failures.current = 0; stopped.current = false; setTapped(true); setFailed(false); setStarted(true); }} className="rounded-full border border-white/40 px-4 py-2 text-[13px] font-semibold"><Trans>Try again</Trans></button>
        </div>
      ) : away ? (
        <button type="button" onClick={() => { const place = takeOut(); if (place) resume({ ...place, playing: true }); }} className="absolute inset-0 flex cursor-pointer flex-col items-center justify-center gap-2.5 border-0 bg-black/60 px-6 text-center text-[13.5px] font-semibold text-[#fffefb] focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-white">
          <Icon name="picture-in-picture" size={26}/>
          <span><Trans>Playing in the mini player. Tap to play it here.</Trans></span>
        </button>
      ) : (loops || !started) && (
        <button type="button" aria-label={video.loop ? (waiting ? t`Play GIF` : t`Pause GIF`) : waiting ? t`Play video` : t`Pause video`} onClick={toggle} className="absolute inset-0 grid cursor-pointer place-items-center border-0 bg-transparent p-0 focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-white">
          {waiting && <span className="grid h-14 w-14 place-items-center rounded-full border border-white/30 bg-[rgba(12,11,9,.52)] text-[#fffefb] backdrop-blur-[4px]"><Icon name="play_arrow" size={22} filled className="ml-0.5"/></span>}
        </button>
      )}
      {/* Above the browser's own controls, which are along the bottom. */}
      {from && !loops && !failed && !away && (
        <button type="button" aria-label={t`Pop out video`} onClick={popOut} className="absolute bottom-[72px] right-[11px] z-[1] grid h-[34px] w-[34px] cursor-pointer place-items-center rounded-full border border-white/30 bg-[rgba(12,11,9,.62)] p-0 text-[#fffefb] backdrop-blur-[4px] after:absolute after:-inset-[5px]">
          <Icon name="picture-in-picture" size={16}/>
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
    {moving && comesThroughPipeline(src)
      ? <PipelineGif key={src} src={src} still={still} alt={alt} className={className}/>
      : moving || still
      ? <Picture src={moving ? src : still!} alt={alt} loading="lazy" className={className}/>
      : <span role="img" aria-label={alt || "GIF"} className={`block bg-chip ${className}`}/>}
    <button type="button" aria-label={moving ? t`Pause GIF` : t`Play GIF`} onClick={(event) => { event.stopPropagation(); setChoice(!moving); }} className="absolute inset-0 grid cursor-pointer place-items-center border-0 bg-transparent p-0 focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-white">
      {!moving && <span className="grid h-14 w-14 place-items-center rounded-full border border-white/30 bg-[rgba(12,11,9,.52)] text-[#fffefb]"><Icon name="play_arrow" size={22} filled className="ml-0.5"/></span>}
    </button>
  </>;
}

/**
 * A GIF from our media pipeline, which makes a short silent video of most of them: not every browser shows that as a
 * picture, so one that fails as a picture is tried as a video. When it fails as both, the pipeline may still be
 * fetching it: its still stands there until it is asked for again, and stays when it never comes.
 */
function PipelineGif({ src, still, alt, className }: { src: string; still?: string; alt: string; className: string }) {
  const [round, setRound] = useState(1);
  const [show, setShow] = useState<"picture" | "video" | "still">("picture");
  const delay = retryDelay(src, round);
  useEffect(() => {
    if (show !== "still" || delay === null) return;
    const timer = setTimeout(() => { setRound((count) => count + 1); setShow("picture"); }, delay);
    return () => clearTimeout(timer);
  }, [show, delay]);

  if (show === "picture") return <img src={src} alt={alt} loading="lazy" onError={() => setShow("video")} className={className}/>;
  if (show === "video") return <video src={src} poster={still} aria-label={alt || "GIF"} autoPlay muted loop playsInline onError={() => setShow("still")} className={className}/>;
  return still
    ? <Picture src={still} alt={alt} loading="lazy" className={className}/>
    : <span role="img" aria-label={alt || "GIF"} className={`block bg-chip ${className}`}/>;
}
