/** An HLS playlist: what Bluesky serves its videos as. Everything else is a file the browser plays itself. */
export const isHls = (src: string) => /\.m3u8(?:[?#]|$)/i.test(src);

/** A moving file behind a "gif": the media pipeline republishes GIFs as short silent videos. */
export const isVideoFile = (src: string) => /\.(?:mp4|m4v|mov|webm|m3u8)(?:[?#]|$)/i.test(src);

/** HLS plays best natively on Apple's browsers. Chrome says it can too, but its own player fails on Bluesky's videos. */
const playsHlsWell = () => navigator.vendor.startsWith("Apple");

/**
 * Gives the element its video. HLS goes through hls.js, fetched only then, except on Apple's browsers and where
 * hls.js can't run. Returns what lets go of it again.
 */
export function attachVideo(element: HTMLVideoElement, src: string, on: { ready: () => void; failed: () => void }): () => void {
  const release = () => {
    element.pause();
    element.removeAttribute("src");
    element.load();
  };
  const native = Boolean(element.canPlayType("application/vnd.apple.mpegurl"));
  const playItself = () => {
    element.src = src;
    on.ready();
  };
  if (!isHls(src) || (native && playsHlsWell())) {
    playItself();
    return release;
  }
  let left = false;
  let stop: (() => void) | undefined;
  import("hls.js")
    .then(({ default: Hls }) => {
      if (left) return;
      if (!Hls.isSupported()) return native ? playItself() : on.failed();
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
    .catch(() => {
      if (left) return;
      if (native) playItself();
      else on.failed();
    });
  return () => {
    left = true;
    stop?.();
    release();
  };
}

/** What plays: an element, or a player that is spoken to. */
export type Heard = Pick<HTMLMediaElement, "muted" | "pause">;
let sounding: Heard | null = null;
let silent: Heard | null = null;

/**
 * One thing is heard at a time: what starts with sound, or has its sound turned on, stops what was heard before it.
 * One video moves silently in the page at a time too, and never stops what is heard: posts start theirs by themselves
 * as the reader scrolls. `apart`: the mini player, which goes on beside a silent one.
 */
export function claimPlayback(element: Heard, { apart = false } = {}) {
  if (element.muted) {
    if (sounding === element) sounding = null;
    if (apart) return;
    if (silent !== element) silent?.pause();
    silent = element;
    return;
  }
  if (silent === element) silent = null;
  else if (!apart) silent?.pause();
  if (sounding !== element) sounding?.pause();
  sounding = element;
}

export function releasePlayback(element: Heard) {
  if (sounding === element) sounding = null;
  if (silent === element) silent = null;
}

/** Stops what is heard, such as before the microphone records. */
export const hushPlayback = () => sounding?.pause();
