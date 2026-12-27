import { t } from "@lingui/core/macro";
import { clock, seekMiniPlayer, useMiniPlayer } from "../lib/miniPlayer";

/** How far it is, as a line that can be dragged. */
export default function MediaScrubber({ className = "" }: { className?: string }) {
  const { time, duration } = useMiniPlayer();
  return <input
    type="range"
    aria-label={t({ message: "Position", comment: "How far a video or episode has played" })}
    aria-valuetext={t({ message: `${clock(time)} of ${clock(duration)}`, context: "time played" })}
    min={0}
    max={Math.max(1, Math.floor(duration))}
    value={Math.floor(time)}
    disabled={!duration}
    onChange={(event) => seekMiniPlayer(Number(event.currentTarget.value))}
    style={{ "--done": `${duration ? (time / duration) * 100 : 0}%` } as React.CSSProperties}
    className={`app-scrubber ${className}`}
  />;
}
