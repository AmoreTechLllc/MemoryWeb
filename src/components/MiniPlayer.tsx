import { t } from "@lingui/core/macro";
import { useCallback, useEffect, useRef, useState } from "react";
import Contained from "./Contained";
import MediaScrubber from "./MediaScrubber";
import MiniCaptions from "./MiniCaptions";
import Icon from "./ui/Icon";
import { useArea, useFloating, useGrip, useSize } from "./useFloating";
import { BACK, clock, closeMiniPlayer, forwardFor, miniPlayerVideo, muteMiniPlayer, nextRate, openFromMiniPlayer, skipMiniPlayer, toggleMiniPlayer, useMiniPlayer, youtubeOnPage, type MediaItem } from "../lib/miniPlayer";
import { boxFor, usualSize, type Corner } from "../lib/miniPlayerPlace";
import { CAPTIONS_KEY } from "../lib/captions";
import { formatLocale } from "../lib/i18n/format";
import { useStoredSetting } from "../lib/settings";
import { youtubePlayerUrl, youtubeVideo } from "../lib/youtube";

const GLASS = "border border-white/25 bg-[rgba(12,11,9,.58)] text-[#fffefb] backdrop-blur-[6px] active:opacity-70";
const ROUND = `relative grid h-[30px] w-[30px] flex-none place-items-center rounded-full ${GLASS} after:absolute after:-inset-x-[3px] after:-inset-y-[7px]`;
const PLAIN = "grid h-11 w-10 flex-none place-items-center text-ink active:opacity-60";
const BOX = "app-mini-player select-none overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";
const HIDE_AFTER_MS = 3_000;
/** A video shorter than this is looped or seen again rather than skipped through. */
const SKIPPABLE_S = 30;

const backLabelOf = (item: MediaItem) => (item.clip ? t`Back to Clips` : item.page && !item.page.startsWith("/link/") ? t`Back to post` : t`Open its page`);
const goesBack = (item: MediaItem) => Boolean(item.page || item.link || item.clip);

/** A player that couldn't be drawn doesn't go on unseen. */
function CloseIt() {
  useEffect(closeMiniPlayer, []);
  return null;
}

/** The floating player, over every page and tab. */
export default function MiniPlayer() {
  const { item } = useMiniPlayer();
  return item && <Contained fallback={<CloseIt/>}><Player item={item}/></Contained>;
}

function Player({ item }: { item: MediaItem }) {
  // The keys keep them apart: the kept video element is put in its frame by hand, and YouTube's player starts afresh.
  if (item.kind === "youtube") return <YouTubePlayer key={item.src} item={item}/>;
  return item.kind === "video" ? <VideoWindow key="video" item={item}/> : <AudioBar key="audio" item={item}/>;
}

/** The keys that work while the player has the focus. */
function keys(event: React.KeyboardEvent) {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  const onBox = event.target === event.currentTarget;
  const does = {
    " ": onBox ? toggleMiniPlayer : undefined,
    ArrowLeft: () => skipMiniPlayer(BACK),
    ArrowRight: () => skipMiniPlayer(-BACK),
    m: muteMiniPlayer,
    Escape: closeMiniPlayer,
  }[event.key];
  // The line to drag along has its own use for the arrows.
  if (!does || (event.target instanceof HTMLInputElement && event.key.startsWith("Arrow"))) return;
  event.preventDefault();
  does();
}

/** An arrow going round the number of seconds it skips. */
function SkipIcon({ seconds, size }: { seconds: number; size: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <g transform={seconds < 0 ? undefined : "matrix(-1 0 0 1 24 0)"}><path d="M5.1 7.2A9 9 0 1 1 3 13"/><path d="M4.6 3.2v4.4H9"/></g>
      <text x="12" y="16.1" textAnchor="middle" fill="currentColor" stroke="none" fontSize="8.4" fontWeight="700">{Math.abs(seconds)}</text>
    </svg>
  );
}

function Skip({ seconds, className, size }: { seconds: number; className: string; size: number }) {
  return <button type="button" aria-label={seconds < 0 ? t`Back ${Math.abs(seconds)} seconds` : t`Forward ${seconds} seconds`} onClick={() => skipMiniPlayer(seconds)} className={className}><SkipIcon seconds={seconds} size={size}/></button>;
}

/** In the corner that faces the middle of the screen: drags the player larger or smaller. */
function Grip({ size, setSize, corner, ratio, className = "" }: { size: number; setSize: (size: number) => void; corner: Corner; ratio: number; className?: string }) {
  const grip = useGrip(size, setSize, corner, ratio);
  const slants = corner === "br" || corner === "tl";
  return (
    <div role="slider" tabIndex={0} aria-label={t({ message: "Size", comment: "Of the mini player" })} aria-valuemin={180} aria-valuemax={960} aria-valuenow={size} {...grip} className={`grid touch-none place-items-center focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-current ${slants ? "cursor-nwse-resize" : "cursor-nesw-resize"} ${className}`}>
      <svg viewBox="0 0 12 12" width="12" height="12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" fill="none" aria-hidden="true" className={{ br: "", tr: "-rotate-90", tl: "rotate-180", bl: "rotate-90" }[corner]}><path d="M1.5 6.5v-5h5"/></svg>
    </div>
  );
}

/** Where the grip goes: opposite the corner the player sits in. */
const INNER: Record<Corner, string> = { br: "left-0 top-0", bl: "right-0 top-0", tr: "bottom-0 left-0", tl: "bottom-0 right-0" };

function VideoWindow({ item }: { item: MediaItem }) {
  const player = useMiniPlayer();
  const area = useArea();
  const [size, setSize] = useSize("paper-mini-size", usualSize(false, window.innerWidth));
  const [shape, setShape] = useState(16 / 9);
  const [shown, setShown] = useState(true);
  const [stirred, setStirred] = useState(0);
  const pinched = useRef(size);
  const stir = () => { setShown(true); setStirred((count) => count + 1); };
  const { box, corner, dragging } = useFloating("br", {
    onTap: (event) => { if (shown && event.pointerType !== "mouse") setShown(false); else stir(); },
    pinch: { start: () => { pinched.current = size; }, by: (factor) => setSize(pinched.current * factor) },
  });
  const putVideo = useCallback((frame: HTMLDivElement | null) => { frame?.prepend(miniPlayerVideo()); }, []);

  // The picture's own shape, as soon as it is known.
  useEffect(() => {
    const video = miniPlayerVideo();
    const read = () => { if (video.videoWidth && video.videoHeight) setShape(video.videoWidth / video.videoHeight); };
    read();
    video.addEventListener("loadedmetadata", read);
    video.addEventListener("resize", read);
    return () => {
      video.removeEventListener("loadedmetadata", read);
      video.removeEventListener("resize", read);
    };
  }, []);

  // While it plays, the buttons make way for the picture.
  useEffect(() => {
    if (!shown || !player.playing || player.loading) return;
    const timer = setTimeout(() => setShown(false), HIDE_AFTER_MS);
    return () => clearTimeout(timer);
  }, [shown, stirred, player.playing, player.loading]);

  const { width, height } = boxFor(size, shape, area);
  const visible = shown || !player.playing || player.loading;
  const skips = !item.clip && player.duration >= SKIPPABLE_S;
  const done = player.duration ? Math.min(100, (player.time / player.duration) * 100) : 0;
  return (
    <div
      ref={box} role="region" tabIndex={0} aria-label={t`Mini player: ${item.title}`} data-corner={corner} {...dragging}
      onKeyDown={keys} onClickCapture={(event) => { if ((event.target as Element).closest("button, input")) stir(); }} onFocus={(event) => { if (event.target.matches(":focus-visible")) stir(); }} onPointerEnter={(event) => { if (event.pointerType === "mouse") stir(); }}
      style={{ width, height, "--mini-height": `${height}px`, "--mini-words": `${Math.round(Math.min(20, Math.max(12, width / 26)))}px` } as React.CSSProperties}
      className={`${BOX} cursor-grab touch-none rounded-2xl border border-white/15 bg-[#0c0b09] shadow-[0_14px_34px_rgba(12,11,9,.44)] active:cursor-grabbing`}
    >
      <div ref={putVideo} className="absolute inset-0">
        {/* Until the first picture is there. */}
        {item.image && !player.time && <img src={item.image} alt="" draggable={false} referrerPolicy="no-referrer" className="pointer-events-none absolute inset-0 h-full w-full object-cover"/>}
      </div>
      <div data-controls={visible ? "shown" : "hidden"} className={`pointer-events-none absolute inset-0 transition-opacity duration-200 motion-reduce:transition-none ${visible ? "[&_button]:pointer-events-auto [&_input]:pointer-events-auto [&_[role=slider]]:pointer-events-auto" : "opacity-0 has-[:focus-visible]:opacity-100"}`}>
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,.4),rgba(0,0,0,0)_48%,rgba(0,0,0,.34))]"/>
        <Grip size={size} setSize={setSize} corner={corner} ratio={shape} className={`absolute z-[1] h-7 w-7 text-white/90 ${INNER[corner]}`}/>
        <div className={`absolute inset-x-1.5 top-1.5 flex gap-1.5 ${corner === "bl" ? "justify-start" : "justify-end"}`}>
          <button type="button" aria-label={player.playing ? t`Pause` : t`Play`} onClick={toggleMiniPlayer} className={ROUND}><Icon name={player.playing ? "pause" : "play"} size={14} filled/></button>
          <button type="button" aria-label={player.muted ? t({ message: "Unmute", comment: "Turn the sound on", context: "sound" }) : t({ message: "Mute", comment: "Turn the sound off", context: "sound" })} onClick={muteMiniPlayer} className={ROUND}><Icon name={player.muted ? "speaker-slash" : "speaker-high"} size={14}/></button>
          {goesBack(item) && <button type="button" aria-label={backLabelOf(item)} onClick={openFromMiniPlayer} className={ROUND}><Icon name="arrows-out-simple" size={14}/></button>}
          <button type="button" aria-label={t`Close video`} onClick={closeMiniPlayer} className={ROUND}><Icon name="x" size={13}/></button>
        </div>
        {skips && <div className="absolute inset-x-1.5 bottom-[18px] flex items-center justify-center gap-1.5">
          <Skip seconds={BACK} size={20} className={ROUND}/>
          <button type="button" aria-label={t`Speed: ${player.rate}`} onClick={nextRate} className={`relative h-[30px] min-w-[44px] rounded-full px-2 text-[12px] font-semibold tabular-nums ${GLASS}`}>{player.rate}×</button>
          <Skip seconds={forwardFor(item.kind)} size={20} className={ROUND}/>
        </div>}
        {skips && <MediaScrubber className="absolute inset-x-0 bottom-0"/>}
      </div>
      <MiniCaptions key={item.src} item={item} muted={player.muted} controls={visible} raised={skips}/>
      {player.loading && <span role="status" aria-label={t`Loading`} className="pointer-events-none absolute bottom-3 left-3 h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white motion-reduce:animate-none"/>}
      {!(skips && visible) && <div className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 bg-white/20"><div className="h-full bg-accent" style={{ width: `${done}%` }}/></div>}
    </div>
  );
}

const BAR = 44;

/**
 * YouTube's own player under a bar of ours. Its rules let nothing be drawn over it and want it at least 200 by 200, so
 * all of our buttons are on the bar, which also moves it.
 */
function YouTubePlayer({ item }: { item: MediaItem }) {
  const area = useArea();
  const video = youtubeVideo(item.src);
  const [size, setSize] = useSize("paper-mini-size-youtube", usualSize(true, window.innerWidth));
  const { box, corner, dragging } = useFloating("br");
  const captioned = useStoredSetting(CAPTIONS_KEY, "") === "on";
  // Turning captions on or off elsewhere must not start it again.
  const [src] = useState(() => video && youtubePlayerUrl(video, window.location.origin, captioned ? formatLocale() : undefined));
  const connect = useCallback((frame: HTMLIFrameElement | null) => (frame ? youtubeOnPage(frame) : undefined), []);
  if (!video || !src) return null;
  const ratio = video.tall ? 9 / 16 : 16 / 9;
  const { width, height } = boxFor(size, ratio, area, true, BAR);
  const grip = <Grip size={size} setSize={setSize} corner={corner} ratio={ratio} className="h-11 w-8 flex-none text-ink2"/>;
  return (
    <div
      ref={box} role="region" tabIndex={0} aria-label={t`Mini player: ${item.title}`} data-corner={corner} onKeyDown={keys}
      style={{ width, "--mini-height": `${height + BAR}px` } as React.CSSProperties}
      className={`${BOX} app-mini-player-youtube rounded-2xl border border-rule bg-surface text-ink shadow-[0_14px_34px_rgba(12,11,9,.34)]`}
    >
      <div {...dragging} className="flex cursor-grab touch-none items-center active:cursor-grabbing" style={{ height: BAR }}>
        {corner.endsWith("r") && grip}
        {goesBack(item)
          ? <button type="button" aria-label={`${backLabelOf(item)}: ${item.title}`} onClick={openFromMiniPlayer} className="grid h-11 w-9 flex-none place-items-center text-ink2 active:opacity-60"><Icon name="arrows-out-simple" size={15}/></button>
          : null}
        <span className="min-w-0 flex-1 truncate text-[13px] font-semibold">{item.title}</span>
        <button type="button" aria-label={t`Close video`} onClick={closeMiniPlayer} className="grid h-11 w-10 flex-none place-items-center text-ink2 active:opacity-60"><Icon name="x" size={15}/></button>
        {corner.endsWith("l") && grip}
      </div>
      <iframe
        ref={connect}
        src={src}
        title={item.title}
        allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
        referrerPolicy="strict-origin-when-cross-origin"
        className="block w-full border-0 bg-black"
        style={{ height }}
      />
    </div>
  );
}

function AudioBar({ item }: { item: MediaItem }) {
  const player = useMiniPlayer();
  const [open, setOpen] = useState(false);
  const { box, corner, dragging } = useFloating("bl");
  const words = <>
    <span className="block truncate text-[13.5px] font-semibold leading-[1.3]">{item.title}</span>
    <span className="block truncate text-[12px] leading-[1.35] text-ink2">{player.loading && player.playing ? t`Loading…` : [player.duration ? t`${clock(player.duration - player.time)} left` : "", item.by].filter(Boolean).join(" · ")}</span>
  </>;
  return (
    <div
      ref={box} role="region" tabIndex={0} aria-label={t`Mini player: ${item.title}`} data-corner={corner} {...dragging} onKeyDown={keys}
      style={{ "--mini-height": open ? "110px" : "62px" } as React.CSSProperties}
      className={`${BOX} app-mini-player-audio cursor-grab touch-none rounded-2xl border border-rule bg-surface text-ink shadow-[0_10px_28px_rgba(12,11,9,.24)] active:cursor-grabbing`}
    >
      <div className="flex items-center gap-2.5 py-2 pl-2 pr-1">
        <button type="button" aria-expanded={open} aria-label={open ? t`Fewer controls` : t`Skip and speed`} onClick={() => setOpen(!open)} className="relative h-11 w-11 flex-none overflow-hidden rounded-[10px] bg-chip text-ink2">
          {item.image ? <img src={item.image} alt="" draggable={false} referrerPolicy="no-referrer" className="h-full w-full object-cover"/> : <Icon name="headphones" size={20}/>}
          <span className="absolute bottom-0 right-0 grid h-[18px] w-[18px] place-items-center rounded-tl-[8px] bg-surface text-ink"><Icon name="caret-down" size={10} className={open ? "" : "rotate-180"}/></span>
        </button>
        {goesBack(item)
          ? <button type="button" aria-label={`${backLabelOf(item)}: ${item.title}`} onClick={openFromMiniPlayer} className="min-w-0 flex-1 text-left">{words}</button>
          : <div className="min-w-0 flex-1">{words}</div>}
        <button type="button" aria-label={player.playing ? t`Pause` : t`Play`} onClick={toggleMiniPlayer} className={PLAIN}><Icon name={player.playing ? "pause" : "play"} size={22} filled/></button>
        <button type="button" aria-label={t`Close player`} onClick={closeMiniPlayer} className={`${PLAIN} !w-8 text-ink2`}><Icon name="x" size={16}/></button>
      </div>
      {open && <div className="flex h-12 items-start justify-center gap-7 pb-2">
        <Skip seconds={BACK} size={27} className={PLAIN}/>
        <button type="button" aria-label={t`Speed: ${player.rate}`} onClick={nextRate} className="my-1 h-9 min-w-[58px] rounded-full bg-chip px-3 text-[14px] font-semibold tabular-nums active:opacity-60">{player.rate}×</button>
        <Skip seconds={forwardFor(item.kind)} size={27} className={PLAIN}/>
      </div>}
      <MediaScrubber className="absolute inset-x-0 bottom-0"/>
    </div>
  );
}
