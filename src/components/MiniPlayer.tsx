import { useCallback, useLayoutEffect, useRef, useState } from "react";
import MediaScrubber from "./MediaScrubber";
import MiniCaptions from "./MiniCaptions";
import Icon from "./ui/Icon";
import { clock, closeMiniPlayer, miniPlayerVideo, muteMiniPlayer, openFromMiniPlayer, toggleMiniPlayer, useMiniPlayer } from "../lib/miniPlayer";
import { settle, type Corner } from "../lib/miniPlayerPlace";

const ROUND = "relative grid h-[30px] w-[30px] flex-none place-items-center rounded-full border border-white/25 bg-[rgba(12,11,9,.58)] text-[#fffefb] backdrop-blur-[6px] active:opacity-70 after:absolute after:-inset-x-[3px] after:-inset-y-[7px]";
const PLAIN = "grid h-11 w-10 flex-none place-items-center text-ink active:opacity-60";
const EASE = "cubic-bezier(.32,.72,0,1)";

/** The floating player, over every page and tab. It is dragged to any corner, and off a side to close it. */
export default function MiniPlayer() {
  const player = useMiniPlayer();
  const { item } = player;
  const [corners, setCorners] = useState<Record<"video" | "audio", Corner>>({ video: "br", audio: "bl" });
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; dx: number; dy: number; at: number; speed: number } | null>(null);
  /** Where it was let go, to move from there into its corner. */
  const from = useRef<DOMRect | null>(null);
  const kind = item?.kind ?? "video";
  const corner = corners[kind];

  useLayoutEffect(() => {
    const element = box.current;
    const start = from.current;
    from.current = null;
    if (!element || !start) return;
    element.style.transform = "";
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const end = element.getBoundingClientRect();
    element.animate([{ transform: `translate(${start.left - end.left}px,${start.top - end.top}px)` }, { transform: "none" }], { duration: 320, easing: EASE });
  }, [corners]);

  const putVideo = useCallback((frame: HTMLDivElement | null) => { frame?.prepend(miniPlayerVideo()); }, []);
  if (!item) return null;

  const letGo = (event: React.PointerEvent, cancelled = false) => {
    const moved = drag.current;
    const element = box.current;
    if (!moved || moved.id !== event.pointerId || !element) return;
    drag.current = null;
    if (!moved.dx && !moved.dy) return;
    from.current = element.getBoundingClientRect();
    const area = document.body.getBoundingClientRect();
    // Held still before it was let go, it wasn't flicked.
    const speed = event.timeStamp - moved.at > 80 ? 0 : moved.speed;
    const next = cancelled ? corner : settle(from.current, { left: area.left, top: 0, width: area.width, height: window.innerHeight }, speed);
    if (next === "close") {
      from.current = null;
      closeMiniPlayer();
    } else setCorners((was) => ({ ...was, [kind]: next }));
  };
  const dragging = {
    onPointerDown: (event: React.PointerEvent) => {
      if (event.button !== 0 || (event.target as Element).closest("button, input")) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, dx: 0, dy: 0, at: event.timeStamp, speed: 0 };
    },
    onPointerMove: (event: React.PointerEvent) => {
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

  const playLabel = player.playing ? "Pause" : "Play";
  const goesBack = Boolean(item.page || item.link || item.clip);
  const backLabel = item.clip ? "Back to Clips" : item.page ? "Back to post" : "Open its page";
  const done = player.duration ? Math.min(100, (player.time / player.duration) * 100) : 0;

  // The keys keep the two apart: the video element is put in its frame by hand, and mustn't stay in the other's.
  if (item.kind === "video") return (
    <div key="video" ref={box} role="region" aria-label={`Mini player: ${item.title}`} data-corner={corner} {...dragging} className="app-mini-player app-mini-player-video cursor-grab touch-none select-none overflow-hidden rounded-2xl border border-white/15 bg-[#0c0b09] shadow-[0_14px_34px_rgba(12,11,9,.44)] active:cursor-grabbing">
      <div ref={putVideo} className="absolute inset-0">
        {/* Until the first picture is there. */}
        {item.image && !player.time && <img src={item.image} alt="" draggable={false} referrerPolicy="no-referrer" className="pointer-events-none absolute inset-0 h-full w-full object-cover"/>}
      </div>
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,.4),rgba(0,0,0,0)_48%)]"/>
      <div className="absolute inset-x-1.5 top-1.5 flex justify-end gap-1.5">
        <button type="button" aria-label={playLabel} onClick={toggleMiniPlayer} className={ROUND}><Icon name={player.playing ? "pause" : "play"} size={14} filled/></button>
        <button type="button" aria-label={player.muted ? "Unmute" : "Mute"} onClick={muteMiniPlayer} className={ROUND}><Icon name={player.muted ? "speaker-slash" : "speaker-high"} size={14}/></button>
        {goesBack && <button type="button" aria-label={backLabel} onClick={openFromMiniPlayer} className={ROUND}><Icon name="arrows-out-simple" size={14}/></button>}
        <button type="button" aria-label="Close video" onClick={closeMiniPlayer} className={ROUND}><Icon name="x" size={13}/></button>
      </div>
      <MiniCaptions key={item.src} item={item} muted={player.muted} className="bottom-2"/>
      {player.loading && <span role="status" aria-label="Loading" className="absolute bottom-3 left-3 h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white motion-reduce:animate-none"/>}
      <div className="absolute inset-x-0 bottom-0 h-0.5 bg-white/20"><div className="h-full bg-accent" style={{ width: `${done}%` }}/></div>
    </div>
  );

  const words = <>
    <span className="block truncate text-[13.5px] font-semibold leading-[1.3]">{item.title}</span>
    <span className="block truncate text-[12px] leading-[1.35] text-ink2">{player.loading && player.playing ? "Loading…" : [player.duration ? `${clock(player.duration - player.time)} left` : "", item.by].filter(Boolean).join(" · ")}</span>
  </>;
  return (
    <div key="audio" ref={box} role="region" aria-label={`Mini player: ${item.title}`} data-corner={corner} {...dragging} className="app-mini-player app-mini-player-audio cursor-grab touch-none select-none overflow-hidden rounded-2xl border border-rule bg-surface text-ink shadow-[0_10px_28px_rgba(12,11,9,.24)] active:cursor-grabbing">
      <div className="flex items-center gap-2.5 py-2 pl-2 pr-1">
        {item.image
          ? <img src={item.image} alt="" draggable={false} referrerPolicy="no-referrer" className="h-11 w-11 flex-none rounded-[10px] bg-chip object-cover"/>
          : <span className="grid h-11 w-11 flex-none place-items-center rounded-[10px] bg-chip text-ink2"><Icon name="headphones" size={20}/></span>}
        {goesBack
          ? <button type="button" aria-label={`${backLabel}: ${item.title}`} onClick={openFromMiniPlayer} className="min-w-0 flex-1 text-left">{words}</button>
          : <div className="min-w-0 flex-1">{words}</div>}
        <button type="button" aria-label={playLabel} onClick={toggleMiniPlayer} className={PLAIN}><Icon name={player.playing ? "pause" : "play"} size={22} filled/></button>
        <button type="button" aria-label="Close player" onClick={closeMiniPlayer} className={`${PLAIN} !w-8 text-ink2`}><Icon name="x" size={16}/></button>
      </div>
      <MediaScrubber className="absolute inset-x-0 bottom-0"/>
    </div>
  );
}
