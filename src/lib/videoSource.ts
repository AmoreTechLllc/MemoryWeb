/** An HLS playlist: what Bluesky serves its videos as. Everything else is a file the browser plays itself. */
export const isHls = (src: string) => /\.m3u8(?:[?#]|$)/i.test(src);

/** A moving file behind a "gif": the media pipeline republishes GIFs as short silent videos. */
export const isVideoFile = (src: string) => /\.(?:mp4|m4v|mov|webm|m3u8)(?:[?#]|$)/i.test(src);

/**
 * Gives the element its video. HLS plays natively where the browser can (Safari, Chrome on phones), and through
 * hls.js, fetched only then, where it can't. Returns what lets go of it again.
 */
export function attachVideo(element: HTMLVideoElement, src: string, on: { ready: () => void; failed: () => void }): () => void {
  const release = () => {
    element.pause();
    element.removeAttribute("src");
    element.load();
  };
  if (!isHls(src) || element.canPlayType("application/vnd.apple.mpegurl")) {
    element.src = src;
    on.ready();
    return release;
  }
  let left = false;
  let stop: (() => void) | undefined;
  import("hls.js")
    .then(({ default: Hls }) => {
      if (left) return;
      if (!Hls.isSupported()) return on.failed();
      const hls = new Hls({ capLevelToPlayerSize: true });
      stop = () => hls.destroy();
      let recovered = false;
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (!data.fatal) return;
        // A decoder that trips once usually carries on; anything else (gone, blocked, offline) is told.
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR && !recovered) {
          recovered = true;
          hls.recoverMediaError();
          return;
        }
        on.failed();
      });
      hls.loadSource(src);
      hls.attachMedia(element);
      on.ready();
    })
    .catch(() => { if (!left) on.failed(); });
  return () => {
    left = true;
    stop?.();
    release();
  };
}

let playing: HTMLMediaElement | null = null;

/** One video or episode plays at a time: the one that starts stops the one before it. */
export function claimPlayback(element: HTMLMediaElement) {
  if (playing && playing !== element) playing.pause();
  playing = element;
}

export function releasePlayback(element: HTMLMediaElement) {
  if (playing === element) playing = null;
}
