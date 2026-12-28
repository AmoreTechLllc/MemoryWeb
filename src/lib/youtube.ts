// YouTube's videos play only in YouTube's own player, a page of theirs in a frame. Its rules
// (developers.google.com/youtube/terms/required-minimum-functionality) shape how Paper shows it: at least 200 by 200,
// nothing drawn over it, only ever in sight, and our address sent along. The player is spoken to with the messages of
// YouTube's IFrame API, so none of their code runs in Paper itself.

/** Sets no cookies until something is played. */
const HOST = "https://www.youtube-nocookie.com";
const ID = /^[\w-]{11}$/;

export type YouTubeVideo = { id: string; start: number; /** A Short, which is upright. */ tall: boolean };

/** "90", "90s" or "1h2m3s", in seconds. */
function secondsOf(value: string | null): number {
  if (!value) return 0;
  if (/^\d+s?$/.test(value)) return parseInt(value, 10);
  const parts = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(value);
  return parts ? Number(parts[1] ?? 0) * 3600 + Number(parts[2] ?? 0) * 60 + Number(parts[3] ?? 0) : 0;
}

/** The video a link leads to, or null for anything else, a channel or playlist included. */
export function youtubeVideo(page: string): YouTubeVideo | null {
  let url: URL;
  try {
    url = new URL(page);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const host = url.hostname.replace(/^(?:www|m|music)\./, "");
  const [first = "", second = ""] = url.pathname.split("/").filter(Boolean);
  let id: string | null = null;
  if (host === "youtu.be") id = first;
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (first === "watch") id = url.searchParams.get("v");
    else if (["shorts", "live", "embed", "v"].includes(first)) id = second;
  }
  if (!id || !ID.test(id)) return null;
  return { id, start: secondsOf(url.searchParams.get("t") ?? url.searchParams.get("start")), tall: first === "shorts" };
}

/** `captions`: the language to show them in from the start, for a reader who turned captions on. The player has its own button. */
export function youtubePlayerUrl({ id, start }: YouTubeVideo, origin: string, captions?: string): string {
  const query = new URLSearchParams({ autoplay: "1", playsinline: "1", rel: "0", enablejsapi: "1", origin, ...(start ? { start: String(start) } : {}), ...(captions ? { cc_load_policy: "1", cc_lang_pref: captions.split("-")[0] } : {}) });
  return `${HOST}/embed/${id}?${query}`;
}

export type YouTubeNews = { playing?: boolean; loading?: boolean; time?: number; duration?: number; muted?: boolean };
export type YouTubeRemote = { play: () => void; pause: () => void; mute: (on: boolean) => void; seek: (time: number) => void; disconnect: () => void };

const PLAYING = 1;
const BUFFERING = 3;
const GREETING_MS = 250;

/** What a message from the player says, in our words; null when it says nothing we use. */
export function youtubeNews(data: unknown): YouTubeNews | "failed" | null {
  let message: { event?: unknown; info?: unknown };
  try {
    message = typeof data === "string" ? JSON.parse(data) : null;
  } catch {
    return null;
  }
  if (!message || typeof message !== "object") return null;
  if (message.event === "onError") return "failed";
  if (message.event !== "infoDelivery" && message.event !== "initialDelivery") return null;
  if (!message.info || typeof message.info !== "object") return null;
  const info = message.info as Record<string, unknown>;
  const news: YouTubeNews = {
    ...(typeof info.playerState === "number" ? { playing: info.playerState === PLAYING || info.playerState === BUFFERING, loading: info.playerState === BUFFERING } : {}),
    ...(typeof info.currentTime === "number" ? { time: info.currentTime } : {}),
    ...(typeof info.duration === "number" ? { duration: info.duration } : {}),
    ...(typeof info.muted === "boolean" ? { muted: info.muted } : {}),
  };
  return Object.keys(news).length > 0 ? news : null;
}

/** Listens to the player in this frame, and works its controls. */
export function connectYouTube(frame: HTMLIFrameElement, on: { news: (news: YouTubeNews) => void; failed: () => void }): YouTubeRemote {
  const say = (message: object) => frame.contentWindow?.postMessage(JSON.stringify({ id: 1, channel: "widget", ...message }), HOST);
  const tell = (func: string, ...args: unknown[]) => say({ event: "command", func, args });
  // It answers only once it has started, and until then says nothing.
  const greeting = setInterval(() => say({ event: "listening" }), GREETING_MS);
  const hear = (event: MessageEvent) => {
    if (event.origin !== HOST || event.source !== frame.contentWindow) return;
    clearInterval(greeting);
    const news = youtubeNews(event.data);
    if (news === "failed") on.failed();
    else if (news) on.news(news);
  };
  window.addEventListener("message", hear);
  return {
    play: () => tell("playVideo"),
    pause: () => tell("pauseVideo"),
    mute: (muted) => tell(muted ? "mute" : "unMute"),
    seek: (time) => tell("seekTo", time, true),
    disconnect: () => {
      clearInterval(greeting);
      window.removeEventListener("message", hear);
    },
  };
}
