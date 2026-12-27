import { useEffect, useState } from "react";
import { useCaptions, useGivenCaptions } from "../lib/captions";
import { miniPlayerVideo, type MediaItem } from "../lib/miniPlayer";

/** The captions of the video in the mini player, shown as they were in its post: by the reader's choice, or while it is muted. */
export default function MiniCaptions({ item, muted, className = "" }: { item: MediaItem; muted: boolean; className?: string }) {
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
  const { words } = useCaptions(video, true, muted);
  if (!words) return null;
  return <p className={`pointer-events-none absolute inset-x-1.5 flex justify-center ${className}`}><span className="line-clamp-4 whitespace-pre-line rounded-[5px] bg-black/75 px-1.5 py-0.5 text-center text-[length:var(--mini-words,12px)] leading-[1.3] text-white [text-wrap:balance]">{words}</span></p>;
}
