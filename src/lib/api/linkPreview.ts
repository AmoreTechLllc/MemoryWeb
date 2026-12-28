import { t } from "@lingui/core/macro";
import { useEffect, useState, type RefObject } from "react";
import { embedOf } from "../embeds";
import { matchedKeywordFilter } from "../keywordFilters";
import { isHttpUrl } from "../sanitizeHtml";
import { apiRequest, MemoryApiRequestError } from "./client";
import { pageAuthorsOf } from "./pageAuthors";
import { subscribeToSession } from "./session";
import type { LinkCard, Post } from "./types";

// Previews of the pages posts link to (GET /v1/link-preview), read by Memory so the page never sees the reader.
// Asked for only as a post comes near the screen, each address once, a few at a time.

const KEPT = 300;
const AT_ONCE = 4;
/** After a failure that may pass (offline, a busy server), the address may be asked for again. */
const RETRY_MS = 60_000;

const known = new Map<string, LinkCard | null>();
/** Addresses Memory would not open: private or unsafe ones, or none there is. */
const refused = new Set<string>();
const loading = new Map<string, Promise<LinkCard | null>>();
const waiting: Array<() => void> = [];
let running = 0;

if (typeof window !== "undefined") subscribeToSession(() => { known.clear(); refused.clear(); });

const words = (value: unknown, limit: number) => (typeof value === "string" ? value.trim().slice(0, limit) : "");

const size = (value: unknown) => (typeof value === "number" && value > 0 ? value : undefined);

/** The frame Memory found for a fediverse page: never one of Paper's own pages, which a frame could then act as. */
function playerOf(value: unknown): LinkCard["player"] {
  const raw = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  if ((raw.site !== "pixelfed" && raw.site !== "loops") || !isHttpUrl(raw.url)) return undefined;
  const { protocol, origin } = new URL(raw.url);
  if (protocol !== "https:" || (typeof location !== "undefined" && origin === location.origin)) return undefined;
  return { site: raw.site, url: raw.url, width: size(raw.width), height: size(raw.height) };
}

/** The card of a page that couldn't be read, when its site has a player that can still show it. */
function bareCard(url: string): LinkCard | null {
  const embed = embedOf({ url });
  if (!embed) return null;
  const { kind, site } = embed;
  return { url, domain: new URL(url).hostname.replace(/^www\./, ""), title: kind === "post" ? t`Post on ${site}` : kind === "video" ? t`Video on ${site}` : t`Listen on ${site}` };
}

/** Memory's answer as a card; null when it says no more than the link itself does. */
export function previewCardOf(url: string, answer: unknown): LinkCard | null {
  if (!answer || typeof answer !== "object") return null;
  const raw = answer as Record<string, unknown>;
  const title = words(raw.title, 300);
  const page = isHttpUrl(raw.url) && raw.url !== url ? raw.url : undefined;
  const domain = new URL(page ?? url).hostname.replace(/^www\./, "");
  const authors = pageAuthorsOf(raw.authors);
  const image = isHttpUrl(raw.image) && raw.image.startsWith("https:") ? raw.image : undefined;
  if (!title || (!image && !authors && title.replace(/^www\./, "") === domain)) return null;
  return {
    url,
    domain,
    title,
    description: words(raw.description, 300) || undefined,
    image,
    authorName: words(raw.authorName, 120) || undefined,
    authors,
    page,
    player: playerOf(raw.player),
  };
}

async function read(url: string): Promise<LinkCard | null> {
  if (running >= AT_ONCE) await new Promise<void>((resolve) => waiting.push(resolve));
  running += 1;
  try {
    return previewCardOf(url, await apiRequest<unknown>(`link-preview?url=${encodeURIComponent(url)}`)) ?? bareCard(url);
  } finally {
    running -= 1;
    waiting.shift()?.();
  }
}

function keep(url: string, card: LinkCard | null) {
  known.delete(url);
  known.set(url, card);
  if (known.size > KEPT) known.delete(known.keys().next().value as string);
}

export function loadPreview(url: string): Promise<LinkCard | null> {
  const kept = known.get(url);
  if (kept !== undefined) return Promise.resolve(kept);
  const already = loading.get(url);
  if (already) return already;
  const failed = bareCard(url);
  refused.delete(url);
  const request = read(url).catch((error: unknown) => {
    if (error instanceof MemoryApiRequestError && error.status === 400) refused.add(url);
    // Memory's own no (a page it won't or can't read) stands; anything else may pass.
    if (!(error instanceof MemoryApiRequestError) || ![400, 502].includes(error.status))
      setTimeout(() => { if (known.get(url) === failed) known.delete(url); }, RETRY_MS);
    return failed;
  }).then((card) => {
    keep(url, card);
    loading.delete(url);
    return card;
  });
  loading.set(url, request);
  return request;
}

/** Whether Memory refused to open an address, once loadPreview has asked. */
export const wasRefused = (url: string) => refused.has(url);

type Previewed = Pick<Post, "previewUrl" | "linkCard">;

/**
 * The post with a card for the page it links to, once that is read. A card the post brought (Bluesky's) stays as it
 * is, and only gains what it lacks: a picture, a description, a player and who made the page. A preview whose words match one of the reader's
 * keyword filters is left out: the post itself was already judged without them.
 */
export function useLinkPreview<T extends Previewed>(post: T, element: RefObject<Element | null>, context: string): T {
  const url = post.previewUrl;
  const [loaded, setLoaded] = useState<{ url: string; card: LinkCard | null } | null>(null);
  const card = url === undefined ? null : loaded?.url === url ? loaded.card : known.get(url) ?? null;

  useEffect(() => {
    const target = element.current;
    if (!url || !target) return;
    let current = true;
    const load = () => void loadPreview(url).then((found) => { if (current) setLoaded({ url, card: found }); });
    if (typeof IntersectionObserver === "undefined") {
      load();
      return () => { current = false; };
    }
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      load();
    }, { root: target.closest(".page-content"), rootMargin: "900px 0px" });
    observer.observe(target);
    return () => { current = false; observer.disconnect(); };
  }, [url, element]);

  if (card && post.linkCard) {
    const { authorName, authors, page, player } = card;
    const more = matchedKeywordFilter({ text: "", linkCard: card }, context) ? undefined : card;
    const image = post.linkCard.image ?? more?.image;
    const description = post.linkCard.description ?? more?.description;
    return { ...post, linkCard: { ...post.linkCard, image, description, authorName, authors, page, player } };
  }
  if (!card || matchedKeywordFilter({ text: "", linkCard: card }, context)) return post;
  return { ...post, linkCard: card };
}
