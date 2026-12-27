// Videos on PeerTube servers, which anyone can run on any domain. Their pages have one of these addresses, and every
// server answers other sites about its public videos (GET /api/v1/videos/:id), with where the video itself is.

const PAGE = /^\/(?:w|videos\/watch)\/([1-9A-HJ-NP-Za-km-z]{22}|[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12})\/?$/i;
const WAIT_MS = 12_000;
/** Enough for a phone or the mini player where a server only has whole files. */
const TALLEST = 720;

/** Where a PeerTube page's video is described, or null for any other page. */
export function peertubeApi(page: string): string | null {
  let url: URL;
  try {
    url = new URL(page);
  } catch {
    return null;
  }
  const id = PAGE.exec(url.pathname)?.[1];
  return url.protocol === "https:" && id ? `${url.origin}/api/v1/videos/${id}` : null;
}

const secure = (value: unknown) => (typeof value === "string" && value.startsWith("https://") ? value : null);
const list = (value: unknown) => (Array.isArray(value) ? value.filter((entry): entry is Record<string, unknown> => Boolean(entry) && typeof entry === "object") : []);

/** The address to play: the stream that adapts to the connection, else the best file that isn't larger than needed. */
export function peertubeSource(answer: unknown): string | null {
  const video = answer && typeof answer === "object" ? (answer as Record<string, unknown>) : {};
  // Paper shows a warning over such media, and there is none here: its own page has one.
  if (video.nsfw === true) return null;
  const streams = list(video.streamingPlaylists);
  for (const stream of streams) {
    const playlist = secure(stream.playlistUrl);
    if (playlist) return playlist;
  }
  const files = list(video.files)
    .map((file) => ({ src: secure(file.fileUrl), height: Number((file.resolution as { id?: unknown } | null | undefined)?.id) || 0 }))
    .filter((file): file is { src: string; height: number } => file.src !== null)
    .sort((one, other) => one.height - other.height);
  return (files.filter(({ height }) => height <= TALLEST).at(-1) ?? files[0])?.src ?? null;
}

/** Asks the page's server for its video. Only ever called after a tap: the server sees who asks. */
export async function findPeertubeVideo(page: string): Promise<string> {
  const api = peertubeApi(page);
  const answer = api && await fetch(api, { credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(WAIT_MS) });
  const src = answer && answer.ok ? peertubeSource(await answer.json()) : null;
  if (!src) throw new Error("No video to play");
  return src;
}
