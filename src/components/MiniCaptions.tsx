import { t } from "@lingui/core/macro";
import { useEffect, useState } from "react";
import { useCaptions, useGivenCaptions } from "../lib/captions";
import { miniPlayerVideo, type MediaItem } from "../lib/miniPlayer";

/**
 * The captions of the video in the mini player, shown as they were in its post: by the reader's choice, or while it is
 * muted. A video that has some gets a button to turn them on or off, shown with the player's other buttons.
 */
export default function MiniCaptions({ item, muted, controls, raised }: { item: MediaItem; muted: boolean; /** The player's buttons are shown. */ controls: boolean; /** There is a line of buttons at the bottom. */ raised: boolean }) {
  const [video] = useState(() => ({ current: miniPlayerVideo() }));
  const given = useGivenCaptions(item.captions, true);
  const { src, language, label } = given ?? {};
  // The video element is kept from one video to the next, so its track is put in and taken out by hand.
  useEffect(() => {
    if (!src) return;
    const track = document.createElement("track");
    Object.assign(track, { kind: "captions", src, srclang: language, label });
    video.current.append(track);
    return () => track.remove();
  }, [video, src, language, label]);
  const { available, on, words, toggle } = useCaptions(video, true, muted);
  return <>
    {available && !item.loop && (
      <button type="button" aria-label={t`Captions`} aria-pressed={on} onClick={toggle} className={`absolute bottom-[18px] left-1 h-[30px] w-[28px] rounded-full border font-mono text-[10px] font-semibold transition-opacity duration-200 after:absolute after:-inset-x-1 after:-inset-y-[7px] motion-reduce:transition-none ${on ? "border-transparent bg-[#fffefb] text-[#100f0d]" : "border-white/25 bg-[rgba(12,11,9,.58)] text-[#fffefb] backdrop-blur-[6px]"} ${controls ? "" : "pointer-events-none opacity-0 focus-visible:opacity-100"}`}>CC</button>
    )}
    {words && <p className={`pointer-events-none absolute inset-x-1.5 flex justify-center ${controls && (raised || available) ? "bottom-[54px]" : "bottom-2"}`}><span className="line-clamp-4 whitespace-pre-line rounded-[5px] bg-black/75 px-1.5 py-0.5 text-center text-[length:var(--mini-words,12px)] leading-[1.3] text-white [text-wrap:balance]">{words}</span></p>}
  </>;
}
