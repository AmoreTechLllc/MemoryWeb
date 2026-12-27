import { clock, seekMiniPlayer, useMiniPlayer } from "../lib/miniPlayer";

/** How far it is, as a line that can be dragged. */
export default function MediaScrubber({ className = "" }: { className?: string }) {
  const { time, duration } = useMiniPlayer();
  return <input
    type="range"
    aria-label="Position"
    aria-valuetext={`${clock(time)} of ${clock(duration)}`}
    min={0}
    max={Math.max(1, Math.floor(duration))}
    value={Math.floor(time)}
    disabled={!duration}
    onChange={(event) => seekMiniPlayer(Number(event.currentTarget.value))}
    style={{ "--done": `${duration ? (time / duration) * 100 : 0}%` } as React.CSSProperties}
    className={`app-scrubber ${className}`}
  />;
}
