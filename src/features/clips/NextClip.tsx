import { useEffect, useRef } from "react";
import type { Post } from "../../lib/api/types";
import { retryDelay } from "../../lib/mediaRetry";
import { coversPost, useKeywordFilter } from "../../lib/useKeywordFilter";
import { useCheckNow } from "../../lib/mediaChecks";
import { usePostWarnings } from "../../lib/usePostWarnings";
import { attachVideo } from "../../lib/videoSource";

/**
 * Gets the beginning of a coming clip, so that it starts at once when the reader swipes to it: our media pipeline copies a
 * fediverse video the first time it is asked for, which can take seconds. It also tells how long the video is. Nothing
 * is fetched of a clip that something covers.
 */
export default function NextClip({ post, context, onLength }: { post: Post; context: string; onLength: (src: string, seconds: number) => void }) {
  const filter = useKeywordFilter(post, context);
  const { covered, coverOn } = usePostWarnings(post, filter?.action === "blur");
  useCheckNow(post.mediaCheck);
  const src = covered || coverOn || coversPost(filter) ? undefined : post.video?.src;
  const told = useRef(onLength);
  useEffect(() => { told.current = onLength; });

  useEffect(() => {
    if (!src) return;
    const video = document.createElement("video");
    video.muted = true;
    video.preload = "metadata";
    let release: (() => void) | undefined;
    let again: ReturnType<typeof setTimeout> | undefined;
    let failures = 0;
    const stop = () => {
      clearTimeout(again);
      video.onloadedmetadata = video.onerror = null;
      release?.();
      release = undefined;
    };
    const failed = () => {
      const delay = retryDelay(src, ++failures);
      if (delay === null) stop();
      else again = setTimeout(() => { release?.(); load(); }, delay);
    };
    const load = () => { release = attachVideo(video, src, { ready: () => undefined, failed }); };
    // Enough is loaded to begin with; the rest waits until the clip is watched.
    video.onloadedmetadata = () => {
      const seconds = video.duration;
      stop();
      told.current(src, seconds);
    };
    video.onerror = () => { if (video.getAttribute("src")) failed(); };
    load();
    return stop;
  }, [src]);
  return null;
}
