import { t } from "@lingui/core/macro";
import { useCallback, useEffect, useRef, useState } from "react";
import type { HeroSlide } from "../../lib/api/types";
import { toast } from "../../lib/toast";
import { claimPlayback, releasePlayback } from "../../lib/videoSource";

/**
 * Plays a podcast slide's episode. Nothing is fetched from its host before the reader taps play. It goes on while the
 * reader scrolls, stops when a video starts, and stops when its slide is gone, since nothing could stop it then.
 */
export function useEpisode(slides: HeroSlide[]) {
  const player = useRef<HTMLAudioElement | null>(null);
  const loaded = useRef<string | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);

  const stop = useCallback(() => {
    const audio = player.current;
    player.current = null;
    loaded.current = null;
    setPlaying(null);
    if (!audio) return;
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
    releasePlayback(audio);
  }, []);
  useEffect(() => stop, [stop]);

  const gone = playing !== null && !slides.some(({ id }) => id === playing);
  // Its pause event says that it stopped.
  useEffect(() => { if (gone) player.current?.pause(); }, [gone]);

  const toggle = useCallback((slide: HeroSlide) => {
    if (!slide.audio) return;
    if (loaded.current === slide.id && player.current) {
      if (player.current.paused) void player.current.play().catch(() => undefined);
      else player.current.pause();
      return;
    }
    stop();
    const audio = new Audio(slide.audio);
    player.current = audio;
    loaded.current = slide.id;
    const mine = () => player.current === audio;
    audio.addEventListener("play", () => {
      if (!mine()) return;
      claimPlayback(audio);
      setPlaying(slide.id);
      // What the lock screen shows.
      if ("mediaSession" in navigator && "MediaMetadata" in window) {
        navigator.mediaSession.metadata = new MediaMetadata({ title: slide.title, artist: slide.why ?? "", artwork: [{ src: slide.image }] });
      }
    });
    for (const event of ["pause", "ended"]) audio.addEventListener(event, () => { if (mine()) setPlaying(null); });
    audio.addEventListener("error", () => {
      if (!mine()) return;
      stop();
      toast(t`This episode can't be played here. Open its page instead.`);
    });
    void audio.play().catch(() => undefined);
  }, [stop]);

  return { playing, toggle };
}
