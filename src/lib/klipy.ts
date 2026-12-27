import { formatLocale } from "./i18n/format";
/**
 * Klipy's GIF library, asked straight from the reader's own app: its terms want both the search and the GIFs to come
 * to them from Klipy, never through a server of ours, and its results kept in the order given.
 */
import { t } from "@lingui/core/macro";
export type KlipyGif = {
  slug: string;
  title: string;
  /** The GIF itself, which goes in the post, as `playable` writes it. */
  url: string;
  width?: number;
  height?: number;
  /** A smaller moving picture, for the grid. */
  preview: string;
  still?: string;
};
export type KlipyPage = { gifs: KlipyGif[]; next: number | null };

const BASE = "https://api.klipy.com/api/v1";
const KEY = import.meta.env.VITE_KLIPY_APP_KEY?.trim() ?? "";
const PER_PAGE = 24;
const TIMEOUT_MS = 8_000;

export const klipyReady = KEY.length > 0;

type Raw = Record<string, unknown>;
const record = (value: unknown): Raw | null => (value && typeof value === "object" && !Array.isArray(value) ? value as Raw : null);
const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

/** A file on Klipy's own servers; anything else in an answer is left out. */
function fileUrl(value: unknown): string | undefined {
  if (typeof value !== "string" || !URL.canParse(value)) return undefined;
  const url = new URL(value);
  return url.protocol === "https:" && /(?:^|\.)klipy\.com$/i.test(url.hostname) ? url.href : undefined;
}
const side = (value: unknown) => (Number.isInteger(value) && (value as number) > 0 && (value as number) <= 10_000 ? value as number : undefined);

/**
 * The GIF's address with its size and the names of its video files, as Bluesky's own picker writes it: without them its
 * app shows a link instead of the moving GIF. Klipy answers with the same file either way.
 */
function playable(gif: { url: string; width?: number; height?: number }, videos: Record<"mp4" | "webm", string | undefined>): string {
  const url = new URL(gif.url);
  const folder = (address: URL) => address.origin + address.pathname.slice(0, address.pathname.lastIndexOf("/") + 1);
  if (!gif.width || !gif.height) return url.href;
  url.search = "";
  url.searchParams.set("hh", String(gif.height));
  url.searchParams.set("ww", String(gif.width));
  for (const format of ["mp4", "webm"] as const) {
    const video = videos[format] ? new URL(videos[format]) : undefined;
    // Only the name is written, so the file has to lie beside the GIF.
    const name = video && folder(video) === folder(url) ? new RegExp(`/([\\w-]+)\\.${format}$`, "i").exec(video.pathname)?.[1] : undefined;
    if (name) url.searchParams.set(format, name);
  }
  return url.href;
}

/** One result, or null for what isn't a GIF (a sponsored tile, a shape we don't know). */
export function toGif(value: unknown): KlipyGif | null {
  const raw = record(value);
  const sizes = record(raw?.file);
  const slug = text(raw?.slug);
  if (!raw || !sizes || !slug) return null;
  const pick = (order: string[], format: string) => {
    for (const size of order) {
      const file = record(record(sizes[size])?.[format]);
      const url = fileUrl(file?.url);
      if (url) return { size, url, width: side(file?.width), height: side(file?.height) };
    }
    return undefined;
  };
  // "md" is what a post shows it at; "hd" can be many megabytes.
  const gif = pick(["md", "hd", "sm"], "gif");
  if (!gif || !/\.gif$/i.test(new URL(gif.url).pathname)) return null;
  const { size, ...file } = gif;
  return {
    slug,
    title: text(raw.title).slice(0, 300),
    ...file,
    url: playable(file, { mp4: pick([size], "mp4")?.url, webm: pick([size], "webm")?.url }),
    preview: (pick(["sm", "xs", "md"], "webp") ?? pick(["sm", "xs", "md"], "gif") ?? gif).url,
    still: pick(["md", "sm", "hd"], "jpg")?.url,
  };
}

/** Says to Klipy that two searches are the same reader's, which orders results: a random name that is only this app's. */
function readerName(): string {
  const kept = "paper:klipy-reader";
  try {
    const known = localStorage.getItem(kept);
    if (known) return known;
    const made = crypto.randomUUID();
    localStorage.setItem(kept, made);
    return made;
  } catch {
    return "guest";
  }
}

async function ask(path: string, init: RequestInit = {}, signal?: AbortSignal): Promise<unknown> {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  const response = await fetch(`${BASE}/${encodeURIComponent(KEY)}/gifs/${path}`, {
    ...init, credentials: "omit", referrerPolicy: "no-referrer", signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  if (!response.ok) throw new Error(response.status === 429 ? t`GIF search is busy. Try again in a moment` : t`GIFs couldn’t be loaded`);
  return record(await response.json())?.data;
}

/** A page of GIFs for a search, or of what is popular now. */
export async function findGifs(query: string, page: number, signal?: AbortSignal): Promise<KlipyPage> {
  const words = query.trim().slice(0, 100);
  const params = new URLSearchParams({ page: String(page), per_page: String(PER_PAGE), customer_id: readerName(), format_filter: "gif,webp,jpg,mp4,webm", content_filter: "medium" });
  if (words) params.set("q", words);
  params.set("locale", formatLocale());
  const data = record(await ask(`${words ? "search" : "trending"}?${params}`, {}, signal));
  const list = Array.isArray(data?.data) ? data.data : [];
  return { gifs: list.flatMap((entry) => toGif(entry) ?? []), next: data?.has_next === true ? page + 1 : null };
}

/** Klipy's own subjects, for the row above the grid. */
export async function gifTopics(signal?: AbortSignal): Promise<Array<{ label: string; query: string }>> {
  const data = record(await ask("categories", {}, signal));
  const list = Array.isArray(data?.categories) ? data.categories : [];
  return list.slice(0, 12).flatMap((entry) => {
    const topic = record(entry);
    const label = text(topic?.category) || text(topic?.query);
    return label ? [{ label, query: text(topic?.query) || label }] : [];
  });
}

/** Tells Klipy a GIF was used, which it asks for; nothing waits for it. */
export function reportUse(slug: string, query: string): void {
  void ask(`share/${encodeURIComponent(slug)}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ customer_id: readerName(), ...(query.trim() ? { q: query.trim() } : {}) }),
  }).catch(() => {});
}
