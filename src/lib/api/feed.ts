import { apiRequest } from "./client";
import { subscribeToSession } from "./session";
import type { Author, LinkCard, Post, PostImage, PostKind, Reply } from "./types";
import { htmlToText, isHttpUrl, looksLikeHtml, sanitizePostHtml } from "../sanitizeHtml";

// The Memory API's unified feed (GET /v1/at/feed) and thread (GET /v1/at/thread), mapped to Paper's Post.
// Every field from the API is checked before use: an item of an unknown shape is skipped, never a crash.

type Raw = Record<string, unknown>;

/** One Home feed tab and what it asks the API for; tabs with `comingSoon` have no API behind them yet. */
export type LiveFeedTab = {
  id: string;
  label: string;
  description: string;
  topic: boolean;
  mode?: "following" | "balanced" | "chronological";
  source?: "activitypods" | "atproto";
  comingSoon?: string;
};

export const LIVE_FEED_TABS: LiveFeedTab[] = [
  { id: "following", label: "Following", description: "People you follow, newest first", topic: false, mode: "following" },
  { id: "everything", label: "Everything", description: "Following, hashtags and relays, mixed", topic: false, mode: "balanced" },
  { id: "fediverse", label: "Fediverse", description: "ActivityPub posts, newest first", topic: false, mode: "chronological", source: "activitypods" },
  { id: "bluesky", label: "Bluesky", description: "AT Protocol posts, newest first", topic: false, mode: "chronological", source: "atproto" },
  { id: "discover", label: "Discover", description: "Suggestions from beyond your follows", topic: true, comingSoon: "Discover isn't connected to your account yet. Your Following and Everything feeds are live." },
];

export const FEED_PAGE_SIZE = 20;
const THREAD_PAGE_SIZE = 30;

function str(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function count(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

function record(value: unknown): Raw | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Raw) : null;
}

/** Short relative time, the way Paper's cards show it: now, 9m, 3h, 2d, then the date. */
export function formatWhen(value: unknown, now = Date.now()): string {
  const time = typeof value === "string" || value instanceof Date ? new Date(value).getTime() : NaN;
  if (!Number.isFinite(time)) return "";
  const seconds = Math.max(0, Math.round((now - time) / 1000));
  if (seconds < 60) return "now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  if (seconds < 86_400) return `${Math.floor(seconds / 3600)}h`;
  if (seconds < 7 * 86_400) return `${Math.floor(seconds / 86_400)}d`;
  const date = new Date(time);
  const sameYear = date.getFullYear() === new Date(now).getFullYear();
  return new Intl.DateTimeFormat(undefined, sameYear ? { month: "short", day: "numeric" } : { month: "short", day: "numeric", year: "numeric" }).format(date);
}

function hostOf(value: string): string {
  if (!value) return "";
  if (value.includes("://")) {
    try {
      return new URL(value).host;
    } catch {
      return "";
    }
  }
  return /^[a-z0-9.-]+(:\d+)?$/i.test(value) ? value.toLowerCase() : "";
}

function shortDid(did: string) {
  return did.length > 20 ? `${did.slice(0, 18)}…` : did;
}

function authorOf(item: Raw, source: "activitypub" | "atproto"): Author {
  const name = str(item.authorName);
  const webId = str(item.authorWebId);
  const avatar = isHttpUrl(item.authorAvatar) ? item.authorAvatar : undefined;

  if (source === "atproto") {
    // The feed carries the account's handle (or its DID while the handle is unresolved), not a display name.
    const handle = name && !name.startsWith("did:") ? name.replace(/^@/, "") : "";
    const did = webId || name;
    return { name: handle || shortDid(did) || "Bluesky account", handle: handle ? `@${handle}` : shortDid(did), avatar };
  }

  let username = "";
  let host = "";
  try {
    const url = new URL(webId);
    host = url.host;
    username = decodeURIComponent(url.pathname.split("/").filter(Boolean).at(-1) ?? "").replace(/^@/, "");
  } catch {
    // Not a URL: show the name alone.
  }
  const domain = hostOf(str(item.authorProviderEndpoint)) || host;
  const handle = username && domain ? `@${username}@${domain}` : username ? `@${username}` : domain;
  const display = name && name !== webId && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(name) ? name : username || domain || "Unknown account";
  return { name: display, handle, avatar };
}

/**
 * Who reposted, named the way a post's author is: the API's name where it has one, otherwise a handle made from
 * the account's address (@damon_@flipboard.social), never the bare address.
 */
function reposterOf(actor: Raw): Author {
  const actorId = str(actor.actorId);
  const protocol = str(actor.sourceProtocol) === "atproto" || actorId.startsWith("did:") ? "atproto" : "activitypub";
  const author = authorOf({ authorName: str(actor.displayName), authorWebId: actorId, authorAvatar: actor.avatar }, protocol);
  return { ...author, name: author.name || "Someone" };
}

function mediaOf(item: Raw): { images: PostImage[]; kind: PostKind; ratio?: string } {
  const list = Array.isArray(item.media) ? item.media : [];
  const images: PostImage[] = [];
  let kind: PostKind = "text";
  let ratio: string | undefined;
  for (const entry of list) {
    const media = record(entry);
    if (!media) continue;
    const type = str(media.type) || "image";
    // Paper's cards draw pictures; a video or GIF shows by its poster frame, and one without a poster is left out.
    const src = type === "image" ? media.url : type === "video" || type === "gif" ? media.poster : undefined;
    if (!isHttpUrl(src)) continue;
    images.push({ src, alt: str(media.alt) || undefined });
    if (images.length === 1) {
      kind = type === "video" ? "video" : type === "gif" ? "gif" : "photo";
      const width = count(media.width);
      const height = count(media.height);
      // Keep very tall or very wide pictures within the card's usual proportions.
      if (width && height) ratio = `${width} / ${Math.round(Math.min(Math.max(height, width * 0.5), width * 1.25))}`;
    }
  }
  if (images.length > 1 && kind === "photo") kind = "carousel";
  return { images, kind, ratio };
}

function linkCardOf(item: Raw): LinkCard | undefined {
  const url = item.canonicalUrl;
  const title = str(item.title);
  if (str(item.postType) !== "article" || !title || !isHttpUrl(url)) return undefined;
  const summary = str(item.summary);
  return {
    url,
    domain: new URL(url).host.replace(/^www\./, ""),
    title,
    description: summary ? (looksLikeHtml(summary) ? htmlToText(sanitizePostHtml(summary)) : summary) : undefined,
  };
}

/** One API feed or thread item as a Paper Post, or null when it has no address to open it by. */
export function toPost(input: unknown): Post | null {
  const item = record(input);
  if (!item) return null;
  const uri = str(item.atUri) || str(item.objectUri);
  if (!uri) return null;
  const source = str(item.source) === "atproto" ? "atproto" : "activitypub";

  const content = typeof item.content === "string" ? item.content : "";
  let html: string | undefined;
  let text = content.trim();
  if (source === "activitypub" && looksLikeHtml(content)) {
    html = sanitizePostHtml(content).trim() || undefined;
    text = html ? htmlToText(html) : "";
  }

  const { images, kind, ratio } = mediaOf(item);
  const linkCard = linkCardOf(item);
  const summary = str(item.summary);
  let cw = str(item.postType) !== "article" && summary ? (looksLikeHtml(summary) ? htmlToText(sanitizePostHtml(summary)) : summary) : undefined;
  let sensitive = false;
  let sensitiveReason: string | undefined;
  const warning = record(item.moderationWarning);
  const warningMessage = warning ? str(warning.message) : "";
  if (warning) {
    if (images.length > 0) {
      sensitive = true;
      sensitiveReason = warningMessage || undefined;
    } else if (!cw) {
      cw = warningMessage || "Content warning";
    }
  }

  const group = record(item.repostGroup);
  const actors = group && Array.isArray(group.actors) ? group.actors.map(record).filter((actor): actor is Raw => actor !== null) : [];
  const repostedByYou = item.viewerHasReposted === true || group?.viewerHasReposted === true;
  const firstActor = actors[0];
  const repostBy = group && count(group.count) > 0 && firstActor
    ? reposterOf(firstActor)
    : repostedByYou && group
      ? { name: "You", handle: "", you: true }
      : undefined;

  const likes = count(item.likeCount);
  const reposts = Math.max(count(item.repostCount), count(group?.count));
  const isReply = Boolean(str(item.replyParentUri));

  return {
    id: uri,
    kind: images.length > 0 ? kind : linkCard ? "link" : "text",
    author: authorOf(item, source),
    repostBy,
    when: formatWhen(item.createdAt),
    text,
    cw,
    sensitive: sensitive || undefined,
    sensitiveReason,
    images: images.length > 0 ? images : undefined,
    ratio,
    alt: images[0]?.alt,
    linkCard,
    thread: [],
    reactions: likes > 0 ? [["❤️", likes]] : [],
    // A reply's thread count is its root's, so only a post that starts a thread shows it.
    replies: isReply ? 0 : count(item.threadReplyCount),
    live: {
      uri,
      source,
      html,
      likes,
      reposts,
      likedByYou: item.viewerHasLiked === true,
      repostedByYou,
      remote: source === "activitypub" && item.authorId == null,
    },
  };
}

// Posts the feed already showed, so the thread opens at once with the feed's counts and media
// (the thread route's own copy of the post leaves those out).
const remembered = new Map<string, Post>();
const REMEMBER_LIMIT = 400;

function remember(posts: Post[]) {
  for (const post of posts) {
    if (!post.live) continue;
    remembered.delete(post.live.uri);
    remembered.set(post.live.uri, post);
  }
  while (remembered.size > REMEMBER_LIMIT) {
    const oldest = remembered.keys().next().value;
    if (oldest === undefined) break;
    remembered.delete(oldest);
  }
}

// Viewer details (liked, reposted) belong to the account that loaded them. The generation counts
// session changes (in this tab or another one), so a response asked for by an earlier account is never remembered.
let rememberedGeneration = 0;
if (typeof window !== "undefined") {
  subscribeToSession(() => {
    rememberedGeneration += 1;
    remembered.clear();
  });
}

export function rememberedPost(uri: string): Post | undefined {
  return remembered.get(uri);
}

export type FeedPage = { posts: Post[]; nextCursor: string | null };

/** One page of a Home feed tab: `cursor` is "start" for the first page, then the page's nextCursor. */
export async function fetchFeedPage(tab: LiveFeedTab, cursor = "start", signal?: AbortSignal): Promise<FeedPage> {
  const query = new URLSearchParams({ cursor, limit: String(FEED_PAGE_SIZE) });
  if (tab.mode) query.set("mode", tab.mode);
  if (tab.source) query.set("source", tab.source);
  const askedIn = rememberedGeneration;
  const result = record(await apiRequest<unknown>(`at/feed?${query.toString()}`, { signal }));
  const items = Array.isArray(result?.items) ? result.items : [];
  const posts = items.map(toPost).filter((post): post is Post => post !== null);
  if (askedIn === rememberedGeneration) remember(posts);
  const nextCursor = result?.hasMore === true && typeof result.nextCursor === "string" && result.nextCursor ? result.nextCursor : null;
  return { posts, nextCursor };
}

export function toReply(post: Post): Reply {
  return {
    id: post.live?.uri ?? post.id,
    who: post.author.name,
    handle: post.author.handle,
    avatar: post.author.avatar,
    when: post.when,
    text: post.text,
    html: post.live?.html,
    cw: post.cw,
    cwKind: post.cwKind,
    images: post.images?.length ? post.images : undefined,
    sensitive: post.sensitive,
    sensitiveReason: post.sensitiveReason,
  };
}

export type ThreadPage = {
  root: Post | null;
  /** True when the API asked the origin server for this thread again (a remote post, or one Memory hasn't seen). */
  refreshing: boolean;
  replies: Reply[];
  replyCount: number;
  nextCursor: string | null;
};

/** One page of a thread's replies (newest first), with its first post on the first page. */
export async function fetchThreadPage(rootUri: string, cursor?: string, signal?: AbortSignal): Promise<ThreadPage> {
  const query = new URLSearchParams({ rootUri, limit: String(THREAD_PAGE_SIZE) });
  if (cursor) query.set("cursor", cursor);
  const result = record(await apiRequest<unknown>(`at/thread?${query.toString()}`, { signal }));
  const rawRoot = record(result?.root);
  const fetchedRoot = toPost(rawRoot);
  const cached = rememberedPost(rootUri);
  // The thread's copy has the latest text and content warning; the feed's copy fills in what the thread
  // route may leave out (counts, media).
  const root = cached && fetchedRoot
    ? {
        ...cached,
        text: fetchedRoot.text,
        cw: fetchedRoot.cw,
        cwKind: fetchedRoot.cwKind,
        cwSubject: fetchedRoot.cwSubject,
        sensitive: fetchedRoot.sensitive ?? cached.sensitive,
        sensitiveReason: fetchedRoot.sensitiveReason ?? cached.sensitiveReason,
        live: cached.live && { ...cached.live, html: fetchedRoot.live?.html },
      }
    : cached ?? fetchedRoot;
  const items = Array.isArray(result?.items) ? result.items : [];
  const replies = items.map(toPost).filter((post): post is Post => post !== null && post.live?.uri !== rootUri);
  const replyCount = Math.max(count(result?.replyCount), root?.replies ?? 0);
  return {
    root: root ? { ...root, replies: replyCount } : null,
    refreshing: !rawRoot || (str(rawRoot.source) !== "atproto" && rawRoot.authorId == null),
    replies: replies.map(toReply),
    replyCount,
    nextCursor: result?.hasMore === true && typeof result.nextCursor === "string" && result.nextCursor ? result.nextCursor : null,
  };
}

/** Sent when what the feeds show has changed under them, such as follows made during onboarding. */
export const FEEDS_STALE_EVENT = "paper:feeds-stale";

/** Has every feed load its first page again the next time it is shown. */
export function markFeedsStale() {
  window.dispatchEvent(new Event(FEEDS_STALE_EVENT));
}
