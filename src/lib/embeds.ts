import type { LinkCard } from "./api/types";

// The players other sites offer for their own pages, shown in a frame inside a post. The page's address says which
// player, so nothing is asked of the site before the reader taps. YouTube and PeerTube aren't here: they play in the
// mini player (videoLinks.ts). Netflix, Hulu, Disney+, Max and Prime Video offer no player to other sites, and
// Dailymotion's refuses any address without a player id from a Dailymotion account (seen 2026-12-28).
// Twitch's must be at least 400 by 300 (dev.twitch.tv/docs/embed), wider than a post on a phone.

export type Embed = {
  /** The site's name, as people know it. */
  site: string;
  /** Sound and video play; a post is only shown. */
  kind: "audio" | "video" | "post";
  src: string;
  /** Pixels tall at any width, or else as wide as the post at this shape. */
  height?: number;
  ratio?: number;
  /** The widest it looks right, for upright videos. */
  maxWidth?: number;
};

type Site = { hosts: string[]; site: string; find: (path: string, url: URL) => Omit<Embed, "site"> | null };

const WIDE = 16 / 9;
const video = (src: string): Omit<Embed, "site"> => ({ kind: "video", src, ratio: WIDE });
const audio = (src: string, height: number): Omit<Embed, "site"> => ({ kind: "audio", src, height });
const post = (src: string, height: number): Omit<Embed, "site"> => ({ kind: "post", src, height });

/** SoundCloud's own pages, which have the same shape as a person's. */
const SOUNDCLOUD_PAGES = /^\/(?:discover|search|stream|you|charts|upload|pages|settings|messages|notifications|terms-of-use|imprint)(?:\/|$)/;
const SOUNDCLOUD_LISTS = /^(?:tracks|albums|sets|reposts|likes|followers|following|popular-tracks|comments|spotlight)$/;
const MIXCLOUD_PAGES = /^\/(?:discover|search|upload|settings|dashboard|select|categories)(?:\/|$)/;
const MIXCLOUD_LISTS = /^(?:uploads|favorites|listens|playlists|followers|following|stream|posts|premium|reposts)$/;

const SITES: Site[] = [
  {
    hosts: ["open.spotify.com"], site: "Spotify",
    find: (path) => {
      const [, type, id] = /^\/(?:intl-[a-z-]+\/)?(?:embed\/)?(?:user\/[^/]+\/)?(track|album|playlist|artist|episode|show)\/([A-Za-z0-9]{22})\/?$/.exec(path) ?? [];
      return type ? audio(`https://open.spotify.com/embed/${type}/${id}`, /track|episode|show/.test(type) ? 152 : 352) : null;
    },
  },
  {
    hosts: ["music.apple.com", "geo.music.apple.com"], site: "Apple Music",
    find: (path, url) => {
      const [, type] = /^\/[a-z]{2}\/(album|song|playlist|music-video)\/(?:[^/]+\/)?[\w.-]+\/?$/.exec(path) ?? [];
      if (!type) return null;
      const track = /^\d+$/.test(url.searchParams.get("i") ?? "") ? `?i=${url.searchParams.get("i")}` : "";
      const src = `https://embed.music.apple.com${path}${track}`;
      return type === "music-video" ? video(src) : audio(src, track || type === "song" ? 175 : 450);
    },
  },
  {
    hosts: ["podcasts.apple.com"], site: "Apple Podcasts",
    find: (path, url) => {
      if (!/^\/[a-z]{2}\/podcast\/(?:[^/]+\/)?id\d+\/?$/.test(path)) return null;
      const episode = /^\d+$/.test(url.searchParams.get("i") ?? "") ? `?i=${url.searchParams.get("i")}` : "";
      return audio(`https://embed.podcasts.apple.com${path}${episode}`, episode ? 175 : 450);
    },
  },
  {
    hosts: ["vimeo.com", "player.vimeo.com"], site: "Vimeo",
    find: (path, url) => {
      const [, id, inPath] = /^\/(?:video\/|channels\/[\w-]+\/|groups\/[\w-]+\/videos\/)?(\d{5,12})(?:\/([\da-f]{8,12}))?\/?$/.exec(path) ?? [];
      // An unlisted video opens only with the code its address carries.
      const code = inPath ?? /^[\da-f]{8,12}$/.exec(url.searchParams.get("h") ?? "")?.[0];
      return id ? video(`https://player.vimeo.com/video/${id}?${code ? `h=${code}&` : ""}autoplay=1&dnt=1`) : null;
    },
  },
  {
    hosts: ["tiktok.com"], site: "TikTok",
    find: (path) => {
      const id = /^\/@[\w.-]+\/(?:video|photo)\/(\d{8,24})\/?$/.exec(path)?.[1];
      return id ? { kind: "video", src: `https://www.tiktok.com/player/v1/${id}?autoplay=1&rel=0&music_info=1&description=1`, ratio: 9 / 16, maxWidth: 325 } : null;
    },
  },
  {
    hosts: ["soundcloud.com"], site: "SoundCloud",
    find: (path) => {
      const [, , second, third] = path.split("/");
      if (!second || SOUNDCLOUD_PAGES.test(path) || !/^\/[\w-]+\/(?:sets\/)?[\w-]+\/?$/.test(path)) return null;
      const set = second === "sets";
      if (set ? !third : SOUNDCLOUD_LISTS.test(second)) return null;
      return audio(`https://w.soundcloud.com/player/?url=${encodeURIComponent(`https://soundcloud.com${path}`)}&auto_play=true&visual=false&hide_related=true`, set ? 352 : 166);
    },
  },
  {
    hosts: ["bandcamp.com"], site: "Bandcamp",
    find: (path, url) => (url.hostname !== "bandcamp.com" && /^\/(?:track|album)\/[\w-]+\/?$/.test(path)
      ? audio(`https://bandcamp.com/EmbeddedPlayer/url=${encodeURIComponent(`https://${url.hostname}${path}`)}/size=large/bgcol=ffffff/linkcol=333333/tracklist=false/artwork=small/transparent=true/`, 120)
      : null),
  },
  {
    hosts: ["deezer.com"], site: "Deezer",
    find: (path) => {
      const [, type, id] = /^\/(?:[a-z]{2}\/)?(track|album|playlist|episode|show)\/(\d+)\/?$/.exec(path) ?? [];
      return type ? audio(`https://widget.deezer.com/widget/auto/${type}/${id}`, /track|episode/.test(type) ? 152 : 352) : null;
    },
  },
  {
    hosts: ["tidal.com"], site: "TIDAL",
    find: (path) => {
      const [, type, id] = /^\/(?:browse\/)?(track|album|playlist|video)\/([\w-]+)(?:\/u)?\/?$/.exec(path) ?? [];
      if (!type) return null;
      const src = `https://embed.tidal.com/${type}s/${id}`;
      return type === "video" ? video(src) : audio(src, type === "track" ? 120 : 352);
    },
  },
  {
    hosts: ["mixcloud.com"], site: "Mixcloud",
    find: (path) => {
      const [, , second] = path.split("/");
      return second && /^\/[^/]+\/[^/]+\/?$/.test(path) && !MIXCLOUD_PAGES.test(path) && !MIXCLOUD_LISTS.test(second)
        ? audio(`https://player-widget.mixcloud.com/widget/iframe/?hide_cover=1&feed=${encodeURIComponent(path.endsWith("/") ? path : `${path}/`)}`, 120)
        : null;
    },
  },
  {
    hosts: ["ted.com"], site: "TED",
    find: (path) => {
      const talk = /^\/talks\/(\w+)\/?$/.exec(path)?.[1];
      return talk ? video(`https://embed.ted.com/talks/${talk}`) : null;
    },
  },
  {
    hosts: ["streamable.com"], site: "Streamable",
    find: (path) => {
      const id = /^\/(?:[eo]\/)?([a-z0-9]{3,8})\/?$/.exec(path)?.[1];
      return id && !/^(?:login|signup|terms|privacy|about|pricing|support|contact|features)$/.test(id) ? video(`https://streamable.com/e/${id}?autoplay=1`) : null;
    },
  },
  {
    hosts: ["instagram.com"], site: "Instagram",
    find: (path) => {
      const [, type, id] = /^\/(?:[\w.]+\/)?(p|reel|reels|tv)\/([\w-]{5,40})\/?$/.exec(path) ?? [];
      return type ? post(`https://www.instagram.com/${type === "p" || type === "tv" ? type : "reel"}/${id}/embed/`, 560) : null;
    },
  },
  {
    hosts: ["x.com", "twitter.com"], site: "X",
    find: (path) => {
      const id = /^\/(?:\w{1,20}|i\/web)\/status\/(\d{1,20})(?:\/(?:photo|video)\/\d)?\/?$/.exec(path)?.[1];
      return id ? post(`https://platform.twitter.com/embed/Tweet.html?id=${id}&dnt=true`, 300) : null;
    },
  },
];

function byAddress(page: string): Embed | null {
  let url: URL;
  try {
    url = new URL(page);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const entry = SITES.find(({ hosts }) => hosts.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`)));
  const found = entry?.find(url.pathname, url);
  return entry && found ? { site: entry.site, ...found } : null;
}

const NAMES = { pixelfed: "Pixelfed", loops: "Loops" } as const;

/** The player for a link, or null when its site offers none. */
export function embedOf(link: Pick<LinkCard, "url" | "page" | "player">): Embed | null {
  const { player } = link;
  if (player) {
    const shape = player.width && player.height ? player.height / player.width : 1.5;
    return player.site === "loops"
      ? { site: NAMES.loops, kind: "video", src: player.url, ratio: 9 / 16, maxWidth: 326 }
      : { site: NAMES.pixelfed, kind: "post", src: `${player.url}?caption=1&layout=full`, height: Math.round(Math.min(shape, 2) * 350) };
  }
  // A short address says whose page it is only once Memory has followed it.
  return byAddress(link.url) ?? (link.page ? byAddress(link.page) : null);
}

/** What a frame is allowed: to run and sign in to its own site, and to open links in a new tab, never to move Paper. */
export const EMBED_SANDBOX = "allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation allow-forms allow-storage-access-by-user-activation";
export const EMBED_ALLOW = "autoplay; encrypted-media; fullscreen; picture-in-picture; clipboard-write; web-share";

/** How tall a frame says it is, in the messages Pixelfed, Loops, Instagram and X send; null for any other message. */
export function heightSaid(data: unknown): number | null {
  let said = data;
  if (typeof said === "string") {
    if (said.length > 4000 || !said.startsWith("{")) return null;
    try {
      said = JSON.parse(said);
    } catch {
      return null;
    }
  }
  const field = (from: unknown, name: string) => (from && typeof from === "object" ? (from as Record<string, unknown>)[name] : undefined);
  const x = field(said, "twttr.embed");
  const height = field(said, "type") === "pixelfed:embed" || (field(said, "context") === "loops-embed" && field(said, "event") === "resize") ? field(said, "height")
    : field(said, "type") === "MEASURE" ? field(field(said, "details"), "height")
      : field(x, "method") === "twttr.private.resize" ? field([field(x, "params")].flat()[0], "height") : undefined;
  return typeof height === "number" && height >= 80 && height <= 3000 ? Math.ceil(height) : null;
}

const TIKTOK = "https://www.tiktok.com";
/** A browser that won't let a page turn sound on stops the video within this time. */
const REFUSAL_MS = 1000;

/**
 * TikTok's player starts without sound, though the reader tapped Play. This turns the sound on once the video runs; if
 * the browser then stops the video, it goes on without. Give it each of the frame's messages; `tell` answers the frame.
 */
export function tiktokSound(tell: (message: object, origin: string) => void, now: () => number = Date.now) {
  let asked: number | null = null;
  let settled = false;
  const say = (type: string) => tell({ type, "x-tiktok-player": true }, TIKTOK);
  return (origin: string, data: unknown) => {
    if (settled || origin !== TIKTOK || !data || typeof data !== "object") return;
    const { type, value } = data as Record<string, unknown>;
    if (type !== "onStateChange") return;
    if (asked === null) {
      if (value !== 1) return;
      asked = now();
      say("unMute");
    } else if (now() - asked > REFUSAL_MS) {
      settled = true;
    } else if (value === 2) {
      settled = true;
      say("mute");
      say("play");
    }
  };
}
