import { isInCommunity } from "../community";
import { shownName } from "../shownName";
import { t } from "@lingui/core/macro";
import { isFeedUri } from "../feedUri";
import type { PostTaste } from "../forYouOrder";
import { API_BASE_URL, apiRequest } from "./client";
import { keywordFiltersKnown } from "./keywordFilterSync";
import { subscribeToSession } from "./session";
import type { AnsweredPostRef, HiddenReason, Author, ContentSafetyFields, LinkCard, MediaCaptions, MediaSlide, ModerationAction, ModerationReason, Post, PostAudio, PostImage, PostKind, PostLabel, PostModeration, PostVideo, QuotedPostRef, Reply } from "./types";
import { htmlToText, isHttpUrl, looksLikeHtml, sanitizePostHtml } from "../sanitizeHtml";
import { isVideoFile } from "../videoSource";
import { findingName, mediaFinding } from "../mediaChecks";
import { knownFrom, replyToOf, shownWords, type RawReplyTo } from "../replyContext";
import { firstLink, htmlToLinkedText, type TextLink } from "../textLinks";
import { formatLocale } from "../i18n/format";

// The Memory API's unified feed (GET /v1/at/feed) and thread (GET /v1/at/thread), mapped to Paper's Post.
// Every field from the API is checked before use: an item of an unknown shape is skipped, never a crash.

type Raw = Record<string, unknown>;

/** A page of posts, given out once the account's keyword filters are known too (both are asked for at once). */
export async function requestPosts(path: string, init?: RequestInit): Promise<unknown> {
  const [answer] = await Promise.all([apiRequest<unknown>(path, init), keywordFiltersKnown()]);
  return answer;
}

/** One Home feed tab and what it asks the API for; tabs with `comingSoon` have no API behind them yet. */
export type LiveFeedTab = {
  id: string;
  label: string;
  description: string;
  topic: boolean;
  mode?: "following" | "foryou" | "balanced" | "chronological";
  source?: "activitypods" | "atproto";
  comingSoon?: string;
};

export const LIVE_FEED_TABS: LiveFeedTab[] = [
  { id: "following", label: t`Following`, description: t`People you follow, newest first`, topic: false, mode: "following" },
  { id: "foryou", label: t`For You`, description: t`People and hashtags you follow`, topic: false, mode: "foryou" },
  { id: "everything", label: t`Everything`, description: t`Following, hashtags and relays, mixed`, topic: false, mode: "balanced" },
  { id: "fediverse", label: t`Fediverse`, description: t`ActivityPub posts, newest first`, topic: false, mode: "chronological", source: "activitypods" },
  { id: "bluesky", label: "Bluesky", description: t`AT Protocol posts, newest first`, topic: false, mode: "chronological", source: "atproto" },
  { id: "discover", label: t`Discover`, description: t`Suggestions from beyond your follows`, topic: true, comingSoon: t`Discover isn't connected to your account yet. Your Following and Everything feeds are live.` },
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
  if (seconds < 60) return t`now`;
  if (seconds < 3600) return t({ message: `${Math.floor(seconds / 60)}m`, comment: "Minutes ago, very short: 9m" });
  if (seconds < 86_400) return t({ message: `${Math.floor(seconds / 3600)}h`, comment: "Hours ago, very short: 3h" });
  if (seconds < 7 * 86_400) return t({ message: `${Math.floor(seconds / 86_400)}d`, comment: "Days ago, very short: 2d" });
  const date = new Date(time);
  const sameYear = date.getFullYear() === new Date(now).getFullYear();
  return new Intl.DateTimeFormat(formatLocale(), sameYear ? { month: "short", day: "numeric" } : { month: "short", day: "numeric", year: "numeric" }).format(date);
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

/** The handle Memory read from the account itself; undefined when it doesn't know one. */
function knownHandle(value: unknown): string | undefined {
  const handle = str(value).replace(/^@/, "");
  return handle && !handle.startsWith("did:") && !/[\s/]/.test(handle) ? `@${handle}` : undefined;
}

function authorOf(item: Raw, source: "activitypub" | "atproto"): Author {
  const name = shownName(str(item.authorName));
  const webId = str(item.authorWebId);
  const avatar = isHttpUrl(item.authorAvatar) ? item.authorAvatar : undefined;
  // The name they chose, on either network. authorName is often only a handle or a username.
  const chosen = shownName(str(item.authorDisplayName));

  if (source === "atproto") {
    // authorName is the account's handle, or its DID while the handle is unresolved.
    const handle = knownHandle(item.authorHandle)?.slice(1) ?? (name && !name.startsWith("did:") ? name.replace(/^@/, "") : "");
    const did = webId || name;
    return { id: did.startsWith("did:") ? did : undefined, name: chosen || handle || shortDid(did) || t`Bluesky account`, handle: handle ? `@${handle}` : shortDid(did), avatar };
  }

  let username = "";
  let host = "";
  try {
    const url = new URL(webId);
    host = url.host;
    username = decodeURIComponent(url.pathname.split("/").filter(Boolean).at(-1) ?? "").replace(/^@/, "");
    // Bridgy Fed's addresses of Bluesky accounts end in a DID, which is nobody's username.
    if (username.startsWith("did:")) username = "";
  } catch {
    // Not a URL: show the name alone.
  }
  const domain = hostOf(str(item.authorProviderEndpoint)) || host;
  const known = knownHandle(item.authorHandle);
  if (known) username = known.slice(1).split("@")[0];
  const handle = known ?? (username && domain ? `@${username}@${domain}` : username ? `@${username}` : domain);
  const display = chosen ? chosen : name && name !== webId && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(name) ? name : username || domain || t`Unknown account`;
  return { id: webId.startsWith("https://") ? webId : undefined, name: display, handle, avatar };
}

/**
 * Who reposted, named the way a post's author is: the API's name where it has one, otherwise a handle made from
 * the account's address (@damon_@flipboard.social), never the bare address.
 */
function reposterOf(actor: Raw): Author {
  const actorId = str(actor.actorId);
  const protocol = str(actor.sourceProtocol) === "atproto" || actorId.startsWith("did:") ? "atproto" : "activitypub";
  const author = authorOf({ authorName: str(actor.displayName), authorWebId: actorId, authorAvatar: actor.avatar, authorHandle: actor.handle }, protocol);
  return { ...author, name: author.name || t`Someone` };
}

/** What For You is ordered by, of a post: see lib/forYouOrder. */
export function tasteOf(value: unknown): PostTaste | null {
  const taste = record(value);
  if (!taste) return null;
  const near = (Array.isArray(taste.near) ? taste.near : []).filter((one): one is [string, number] => Array.isArray(one) && typeof one[0] === "string" && typeof one[1] === "number");
  return {
    numbers: str(taste.numbers) || null,
    about: Array.isArray(taste.about) ? taste.about.filter((name): name is string => typeof name === "string") : [],
    ...(near.length ? { near } : {}),
  };
}

/** Only paths of Memory's own: a link to the server that a post came from is never followed. */
function captionsOf(value: unknown): MediaCaptions[] | undefined {
  const captions = (Array.isArray(value) ? value : []).flatMap((entry) => {
    const { language, url, automatic } = record(entry) ?? {};
    return typeof language === "string" && typeof url === "string" && /^\/media\/captions\/[\w.-]+$/.test(url) ? [{ language, url, ...(automatic === true ? { automatic } : {}) }] : [];
  });
  return captions.length > 0 ? captions : undefined;
}

/** A file's address. Memory gives those of a post that isn't public as a path of its own, since their server wouldn't show them to a browser. */
const fileOf = (url: unknown) => (isHttpUrl(url) ? url : typeof url === "string" && /^\/media\/private\/[\w.-]+$/.test(url) ? `${API_BASE_URL}/v1${url}` : undefined);

function mediaOf(item: Raw): { images: PostImage[]; kind: PostKind; ratio?: string; audio?: PostAudio; video?: PostVideo; slides?: MediaSlide[] } {
  const list = Array.isArray(item.media) ? item.media : [];
  const pictures: PostImage[] = [];
  let kind: PostKind = "text";
  let ratio: string | undefined;
  let audio: PostAudio | undefined;
  const slides: MediaSlide[] = [];
  let video: PostVideo | undefined;
  for (const entry of list) {
    const media = record(entry);
    const src = fileOf(media?.url);
    if (!media || !src) continue;
    const type = str(media.type) || "image";
    const alt = str(media.alt) || undefined;
    const width = count(media.width) || undefined;
    const height = count(media.height) || undefined;
    const captions = captionsOf(media.captions);
    if (type === "audio") {
      const sound: PostAudio = { src, alt, ...(captions ? { captions } : {}) };
      audio ??= sound;
      slides.push({ audio: sound });
      continue;
    }
    const poster = isHttpUrl(media.poster) ? media.poster : undefined;
    // A GIF is a picture as it was uploaded, and a short silent video once the pipeline has made one of it. Other
    // servers send theirs as such a video, which Memory marks.
    if (type === "video" || (type === "gif" && isVideoFile(src))) {
      const clip: PostVideo = { src, poster, alt, ...(type === "gif" || media.presentation === "gif" ? { loop: true } : {}), width, height, ...(captions ? { captions } : {}) };
      video ??= clip;
      slides.push({ video: clip });
    } else if (type === "image" || type === "gif") {
      const picture: PostImage = { src, alt, ...(type === "gif" ? { gif: true, ...(poster ? { still: poster } : {}) } : {}) };
      pictures.push(picture);
      slides.push({ image: picture });
      if (pictures.length === 1) kind = type === "gif" ? "gif" : "photo";
    } else {
      continue;
    }
    // Keep very tall or very wide pictures within the card's usual proportions.
    if (!ratio && width && height) ratio = `${width} / ${Math.round(Math.min(Math.max(height, width * 0.5), width * 1.25))}`;
  }
  if (pictures.length > 1) kind = "carousel";
  // A video on its own is the post's media, its still image standing for it wherever only a picture fits.
  if (video && pictures.length === 0) {
    kind = video.loop ? "gif" : "video";
    if (video.poster) pictures.push({ src: video.poster, alt: video.alt });
  }
  return { images: pictures, kind, ratio, audio, video, ...(slides.length > 1 && (video || audio) ? { slides } : {}) };
}

function linkCardOf(item: Raw, uri: string): LinkCard | undefined {
  // The preview a Bluesky post carries.
  const own = record(item.linkCard);
  if (own && isHttpUrl(own.url)) {
    const domain = new URL(own.url).host.replace(/^www\./, "");
    return { url: own.url, domain, title: str(own.title) || domain, description: str(own.description) || undefined, image: isHttpUrl(own.image) ? own.image : undefined };
  }
  const url = item.canonicalUrl;
  const title = str(item.title);
  if (str(item.postType) !== "article" || !title || !isHttpUrl(url)) return undefined;
  const summary = str(item.summary);
  return {
    url,
    domain: new URL(url).host.replace(/^www\./, ""),
    title,
    description: summary ? (looksLikeHtml(summary) ? htmlToText(sanitizePostHtml(summary)) : summary) : undefined,
    // Paper's own articles are read at the post's address. Any other page may be someone else's, which this post only
    // says is an article of its poster's: who made it is for the page's preview to confirm.
    own: url === uri || url === `${uri}/share` || undefined,
  };
}

const LINK_TYPES: ReadonlySet<string> = new Set(["link", "tag", "mention"]);

/** Where the text of a Bluesky post leads, moved by what trimming took off the text's start. */
function textLinksOf(value: unknown, trimmed: number, length: number): TextLink[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const links = value.map(record).flatMap((link): TextLink[] => {
    const type = str(link?.type);
    const target = str(link?.value);
    if (!link || !LINK_TYPES.has(type) || !target || (type === "link" && !isHttpUrl(target))) return [];
    const start = typeof link.start === "number" ? link.start - trimmed : NaN;
    const end = typeof link.end === "number" ? Math.min(link.end - trimmed, length) : NaN;
    return Number.isInteger(start) && Number.isInteger(end) && start >= 0 && end > start ? [{ start, end, type: type as TextLink["type"], value: target }] : [];
  });
  return links.length > 0 ? links : undefined;
}

const ACTIONS: ReadonlySet<string> = new Set(["none", "inform", "blur-media", "cover", "hide"]);
const REASON_KINDS: ReadonlySet<string> = new Set(["label", "account-label", "self-label", "sensitive", "content-warning", "keyword-filter"]);
// Self-labels that say what the media is; with one, the label settings decide and the sensitive flag is not used again.
const SELF_MEDIA_LABELS: ReadonlySet<string> = new Set(["porn", "sexual", "nudity", "graphic-media", "nsfw", "suggestive", "gore"]);

export function moderationOf(value: unknown): PostModeration | undefined {
  const raw = record(value);
  const action = raw ? str(raw.action) : "";
  if (!raw || !ACTIONS.has(action)) return undefined;
  const reasons: ModerationReason[] = [];
  for (const entry of Array.isArray(raw.reasons) ? raw.reasons : []) {
    const reason = record(entry);
    const kind = reason ? str(reason.kind) : "";
    const reasonAction = reason ? str(reason.action) : "";
    if (!reason || !REASON_KINDS.has(kind) || !ACTIONS.has(reasonAction) || reasonAction === "none") continue;
    const severity = str(reason.severity);
    reasons.push({
      kind: kind as ModerationReason["kind"],
      action: reasonAction as ModerationReason["action"],
      ...(str(reason.label) ? { label: str(reason.label) } : {}),
      ...(str(reason.labeler) ? { labeler: str(reason.labeler) } : {}),
      ...(str(reason.labelerName) ? { labelerName: str(reason.labelerName).slice(0, 120) } : {}),
      ...(severity === "alert" || severity === "inform" || severity === "none" ? { severity } : {}),
      ...(str(reason.visibility) ? { visibility: str(reason.visibility) } : {}),
      ...(str(reason.title) ? { title: str(reason.title).slice(0, 300) } : {}),
      ...(reason.adultOnly === true ? { adultOnly: true } : {}),
    });
  }
  return {
    action: action as ModerationAction,
    reasons,
    ...(raw.adultLocked === true ? { adultLocked: true } : {}),
    ...(raw.noOverride === true ? { noOverride: true } : {}),
    ...(raw.blurMedia === true ? { blurMedia: true } : {}),
    ...(raw.mediaLocked === true ? { mediaLocked: true } : {}),
    ...(raw.labelsUnavailable === true ? { labelsUnavailable: true } : {}),
  };
}

function labelsOf(value: unknown): PostLabel[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const labels = value.map(record).flatMap((label) => {
    if (!label || !str(label.val)) return [];
    return [{
      src: str(label.src),
      val: str(label.val),
      ...(str(label.labelerName) ? { labelerName: str(label.labelerName).slice(0, 120) } : {}),
      ...(str(label.name) ? { name: str(label.name).slice(0, 80) } : {}),
    }];
  });
  return labels.length > 0 ? labels : undefined;
}

function plainText(value: string) {
  return looksLikeHtml(value) ? htmlToText(sanitizePostHtml(value)) : value;
}

/**
 * The content warning, sensitive media and labels of an item. With Memory's decision (moderation), the author's
 * own warning and sensitive flag come from contentSafety, and labels from moderation; an older answer has only
 * moderationWarning, which veils the media or, with none, warns on the text.
 */
function contentSafetyOf(item: Raw, hasMedia: boolean): ContentSafetyFields & { cw?: string; sensitive?: boolean; sensitiveReason?: string } {
  const summary = str(item.summary);
  const summaryWarning = str(item.postType) !== "article" && summary ? plainText(summary) : undefined;
  const moderation = moderationOf(item.moderation);
  const authorModeration = moderationOf(item.authorModeration);
  const labels = labelsOf(item.labels);
  const authorLabels = labelsOf(item.authorLabels);
  const shared = {
    ...(labels ? { labels } : {}),
    ...(authorModeration ? { authorModeration } : {}),
    ...(authorLabels ? { authorLabels } : {}),
  };
  if (moderation) {
    const safety = record(item.contentSafety);
    const warning = safety ? str(safety.contentWarning) : "";
    const selfLabels = safety && Array.isArray(safety.selfLabels) ? safety.selfLabels.map(str) : [];
    const sensitive = hasMedia && safety?.sensitive === true && !selfLabels.some((label) => SELF_MEDIA_LABELS.has(label));
    // Found by Memory's media pipeline, not said by the author.
    const found = mediaFinding(safety?.found);
    const cwReason = moderation.reasons.find((reason) => reason.kind === "content-warning");
    const cw = (warning ? plainText(warning) : "") || summaryWarning;
    return {
      ...shared,
      moderation,
      cw,
      ...(cw && cwReason ? { cwExpanded: cwReason.action === "inform" } : {}),
      ...(sensitive ? { sensitive: true, sensitiveVeiled: moderation.reasons.some((reason) => reason.kind === "sensitive"), ...(found ? { sensitiveReason: findingName(found) } : {}) } : {}),
    };
  }
  let cw = summaryWarning;
  let sensitive = false;
  let sensitiveReason: string | undefined;
  const legacy = record(item.moderationWarning);
  const message = legacy ? str(legacy.message) : "";
  if (legacy) {
    if (hasMedia) {
      sensitive = true;
      sensitiveReason = message || undefined;
    } else if (!cw) {
      cw = message || t`Content warning`;
    }
  }
  return { ...shared, cw, ...(sensitive ? { sensitive: true, sensitiveVeiled: true, sensitiveReason } : {}) };
}

/** The post it quotes, one level deep. */
function quotedOf(item: Raw): QuotedPostRef | undefined {
  const quoted = record(item.quoted);
  const uri = str(quoted?.uri);
  if (!quoted || !uri) return undefined;
  const post = quoted.post ? toPost({ ...record(quoted.post), quoted: undefined }) : null;
  return { uri, post };
}

const HIDDEN_REASONS: ReadonlySet<string> = new Set<HiddenReason["reason"]>(["muted", "filter", "settings"]);

/** The post it answers, one level deep, or why that isn't shown. */
function answeredOf(item: Raw): AnsweredPostRef | undefined {
  const answered = record(item.answered);
  const uri = str(answered?.uri);
  if (!answered || !uri) return undefined;
  const post = answered.post ? toPost({ ...record(answered.post), quoted: undefined, answered: undefined }) : null;
  if (post) return { uri, post };
  const hidden = record(answered.hidden);
  const reason = str(hidden?.reason);
  return { uri, post, hidden: { reason: HIDDEN_REASONS.has(reason) ? reason as HiddenReason["reason"] : "unavailable", title: str(hidden?.title) || undefined } };
}

/** The author of the post above, as shown. */
export const answeredBy = (above: RawReplyTo): Author =>
  authorOf({ authorName: above.authorName, authorWebId: above.authorId, authorHandle: above.authorHandle }, above.authorId.startsWith("did:") ? "atproto" : "activitypub");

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
  let textLinks: TextLink[] | undefined;
  if (source === "activitypub" && looksLikeHtml(content)) {
    html = sanitizePostHtml(content).trim() || undefined;
    const plain = html ? htmlToLinkedText(html) : null;
    text = plain?.text ?? "";
    textLinks = plain?.links.length ? plain.links : undefined;
  }

  const { images, kind, ratio, audio, video, slides } = mediaOf(item);
  const linkCard = linkCardOf(item, uri);
  const hasMedia = images.length > 0 || video !== undefined || audio !== undefined;
  // Bluesky's own pictures come with Bluesky's labels.
  const unchecked = source === "activitypub" && Array.isArray(item.media) && item.media.some((file) => record(file)?.unchecked === true);
  const safety = contentSafetyOf(item, hasMedia || record(item.linkCard) !== null);
  if (!html) textLinks = textLinksOf(item.textLinks, content.length - content.trimStart().length, text.length);
  // The preview's own picture is unknown here, so a post marked or warned about in any way gets none.
  const plain = !safety.cw && record(item.contentSafety)?.sensitive !== true && !safety.sensitive && !["blur-media", "cover", "hide"].includes(safety.moderation?.action ?? "none");
  const quoted = quotedOf(item);
  const shared = str(item.sharedFeedUri);
  const sharedFeedUri = isFeedUri(shared) ? shared : undefined;
  // A quoted post shows itself: the address other apps keep in the words for it gets no preview of its own.
  const link = !plain || linkCard || hasMedia ? undefined : firstLink(text, html, textLinks);
  const previewUrl = !plain ? undefined : linkCard ? linkCard.url : quoted?.post || sharedFeedUri ? undefined : link;

  const group = record(item.repostGroup);
  const actors = group && Array.isArray(group.actors) ? group.actors.map(record).filter((actor): actor is Raw => actor !== null) : [];
  const repostedByYou = item.viewerHasReposted === true || group?.viewerHasReposted === true;
  const firstActor = actors[0];
  const repostBy = group && count(group.count) > 0 && firstActor
    ? reposterOf(firstActor)
    : repostedByYou && group
      ? { name: t`You`, handle: "", you: true }
      : undefined;

  const likes = count(item.likeCount);
  const reposts = Math.max(count(item.repostCount), count(group?.count));
  const isReply = Boolean(str(item.replyParentUri));
  const above = isReply ? replyToOf(item.replyTo) : null;
  const answered = above && answeredBy(above);

  return {
    id: uri,
    kind: images.length > 0 || video ? kind : audio ? "audio" : linkCard ? "link" : "text",
    author: authorOf(item, source),
    repostBy,
    viaTag: str(item.viaHashtag) || undefined,
    ...(item.popularVideo === true ? { popularVideo: true } : {}),
    when: formatWhen(item.createdAt),
    text,
    ...safety,
    ...(unchecked && !safety.sensitive ? { mediaCheck: uri } : {}),
    images: images.length > 0 ? images : undefined,
    ratio,
    alt: images[0]?.alt ?? video?.alt,
    audio,
    ...(slides ? { slides } : {}),
    video,
    linkCard,
    quoted,
    sharedFeedUri,
    previewUrl,
    thread: [],
    reactions: likes > 0 ? [["❤️", likes]] : [],
    // What opening the post lists. An older Memory only gives the thread's count, which for a reply is its root's.
    replies: typeof item.replyCount === "number" ? count(item.replyCount) : isReply ? 0 : count(item.threadReplyCount),
    live: {
      uri,
      source,
      ...(isInCommunity(uri) && isHttpUrl(item.canonicalUrl) ? { page: item.canonicalUrl } : {}),
      parentUri: str(item.replyParentUri) || undefined,
      replyTo: answered ? { name: answered.name, id: answered.id } : undefined,
      answered: isReply ? answeredOf(item) : undefined,
      shown: html && above && answered ? shownWords(html, knownFrom(above, answered.handle)) : undefined,
      createdAt: str(item.createdAt) || undefined,
      html,
      textLinks,
      language: str(item.language) || undefined,
      likes,
      reposts,
      likedByYou: item.viewerHasLiked === true,
      repostedByYou,
      feedToken: str(item.feedToken) || undefined,
      ...(item.taste ? { taste: tasteOf(item.taste) ?? undefined } : {}),
      byFollowed: item.viewerFollowsAuthor === true || undefined,
      article: str(item.postType) === "article" || undefined,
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
    // Why For You showed it says nothing where it is opened from here.
    remembered.set(post.live.uri, post.viaTag ? { ...post, viaTag: undefined } : post);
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

/**
 * Reads a post that was just edited again, so what is kept of it has the new words; its media and counts stay.
 * `sensitive`: the mark the edit gave its media, which the thread route doesn't tell from a post without media.
 */
export async function rereadPost(uri: string, sensitive: boolean): Promise<Post | undefined> {
  const askedIn = rememberedGeneration;
  const cached = remembered.get(uri);
  if (cached) {
    const marked = sensitive && Boolean(cached.images || cached.video || cached.audio) ? true : undefined;
    remembered.set(uri, {
      ...cached,
      // What the edit can change is taken from the answer alone, so what was taken off doesn't stay.
      sensitive: marked,
      sensitiveVeiled: marked,
      sensitiveReason: undefined,
      moderation: undefined,
      labels: undefined,
      // A fediverse post's link card comes from its words.
      ...(cached.live?.source === "activitypub" ? { linkCard: undefined, previewUrl: undefined } : {}),
    });
  }
  const root = await fetchThreadPage(uri).then((page) => page.root, () => null);
  if (askedIn !== rememberedGeneration) return undefined;
  if (root) remember([root]);
  else remembered.delete(uri);
  return root ?? undefined;
}

export function rememberedPost(uri: string): Post | undefined {
  return remembered.get(uri);
}

export type FeedPage = {
  posts: Post[];
  nextCursor: string | null;
  /** On a profile without posts to show: they couldn't be read from where the account lives. */
  unread?: boolean;
  /** On a profile: more of these posts are on their way to Memory. */
  arriving?: boolean;
};

/** One page of a Home feed tab: `cursor` is "start" for the first page, then the page's nextCursor. */
export async function fetchFeedPage(tab: LiveFeedTab, cursor = "start", signal?: AbortSignal): Promise<FeedPage> {
  const query = new URLSearchParams({ cursor, limit: String(FEED_PAGE_SIZE) });
  if (tab.mode) query.set("mode", tab.mode);
  if (tab.source) query.set("source", tab.source);
  return readPage(query, signal);
}

async function readPage(query: URLSearchParams, signal?: AbortSignal): Promise<FeedPage> {
  const askedIn = rememberedGeneration;
  const result = record(await requestPosts(`at/feed?${query.toString()}`, { signal }));
  const items = Array.isArray(result?.items) ? result.items : [];
  const posts = items.map(toPost).filter((post): post is Post => post !== null);
  if (askedIn === rememberedGeneration) remember(posts);
  const nextCursor = result?.hasMore === true && typeof result.nextCursor === "string" && result.nextCursor ? result.nextCursor : null;
  return { posts, nextCursor };
}

/** Where Clips takes its videos from: one of the feeds, or a hashtag someone opened (without #, `words` as for fetchTagPage). */
export type ClipSource = LiveFeedTab & { tag?: string; words?: string };

/** One page of the videos of a feed or hashtag. */
export async function fetchClipsPage({ mode, source, tag, words }: ClipSource, cursor = "start", signal?: AbortSignal): Promise<FeedPage> {
  const query = new URLSearchParams({ cursor, limit: String(FEED_PAGE_SIZE), clips: "true", taste: "true", mode: mode ?? "chronological" });
  if (source) query.set("source", source);
  if (tag) {
    query.set("hashtag", tag);
    query.set("words", words ?? tag);
    query.set("context", "search");
  }
  return readPage(query, signal);
}

/** One account's posts that Memory has, newest first: its fediverse address and/or its Bluesky DID; with `tag` (without #) only those. */
export async function fetchAuthorPage(author: { uri: string | null; did: string | null }, cursor = "start", signal?: AbortSignal, tag?: string): Promise<FeedPage> {
  const query = new URLSearchParams({ cursor, limit: String(FEED_PAGE_SIZE), context: "account" });
  if (author.uri) query.set("authorUri", author.uri);
  if (author.did) query.set("authorDid", author.did);
  if (tag) query.set("hashtag", tag);
  const result = record(await requestPosts(`at/feed?${query.toString()}`, { signal }));
  const items = Array.isArray(result?.items) ? result.items : [];
  const posts = items.map(toPost).filter((post): post is Post => post !== null);
  remember(posts);
  const nextCursor = result?.hasMore === true && typeof result.nextCursor === "string" && result.nextCursor ? result.nextCursor : null;
  return { posts, nextCursor, unread: result?.originUnread === true, arriving: result?.arriving === true };
}

/** What a pack's first posts are kept under (api/kept). */
export const packPostsKey = (uri: string) => `pack-posts:${uri}`;

/** Posts by the people in a starter pack, newest first, from both networks. */
export async function fetchPackPosts(pack: string, cursor = "start"): Promise<FeedPage> {
  const askedIn = rememberedGeneration;
  const result = record(await requestPosts(`at/feed?${new URLSearchParams({ cursor, limit: String(FEED_PAGE_SIZE), context: "feeds", pack })}`));
  const items = Array.isArray(result?.items) ? result.items : [];
  const posts = items.map(toPost).filter((post): post is Post => post !== null);
  if (askedIn === rememberedGeneration) remember(posts);
  const nextCursor = result?.hasMore === true && typeof result.nextCursor === "string" && result.nextCursor ? result.nextCursor : null;
  return { posts, nextCursor };
}

/** What to narrow a search for posts to: one network, the last day or week, only the people the account follows. */
export type PostScope = { network?: "ap" | "at"; within?: "day" | "week"; following?: boolean };
const DAY_MS = 86_400_000;

/** Posts with a hashtag (without #) or with these words that Memory has, newest first, from both networks. */
export async function fetchTagPage(tag: string, cursor = "start", { words = tag, scope = {}, signal }: { words?: string; scope?: PostScope; signal?: AbortSignal } = {}): Promise<FeedPage> {
  const query = new URLSearchParams({ cursor, limit: String(FEED_PAGE_SIZE), hashtag: tag, words, mode: scope.following ? "following" : "chronological", context: "search" });
  if (scope.network) query.set("source", scope.network === "ap" ? "activitypods" : "atproto");
  if (scope.within) query.set("since", new Date(Date.now() - (scope.within === "day" ? 1 : 7) * DAY_MS).toISOString());
  const askedIn = rememberedGeneration;
  const result = record(await requestPosts(`at/feed?${query.toString()}`, { signal }));
  const items = Array.isArray(result?.items) ? result.items : [];
  const posts = items.map(toPost).filter((post): post is Post => post !== null);
  if (askedIn === rememberedGeneration) remember(posts);
  const nextCursor = result?.hasMore === true && typeof result.nextCursor === "string" && result.nextCursor ? result.nextCursor : null;
  return { posts, nextCursor };
}

/** How much of that Memory has from the last 7 days; `today` is the last 24 hours. `more`: too many to count, so the numbers are the least there are. */
export type TagActivity = { posts: number; people: number; today: number; more: boolean };

export async function fetchTagActivity(tag: string, words = tag): Promise<TagActivity | null> {
  const data = record(record(await apiRequest(`hashtags/activity?${new URLSearchParams({ tag, words })}`))?.data);
  const { posts, people, today, more } = data ?? {};
  return typeof posts === "number" && typeof people === "number" && typeof today === "number" ? { posts, people, today, more: more === true } : null;
}

/** Posts from another route in the feed's item shape, mapped in place; null for one of an unknown shape. */
export function toPosts(items: unknown[], askedIn: number): (Post | null)[] {
  const posts = items.map(toPost);
  if (askedIn === rememberedGeneration) remember(posts.filter((post): post is Post => post !== null));
  return posts;
}

/** Taken before a request and passed to toPosts with its answer, so another account's answer is not remembered. */
export const sessionGeneration = () => rememberedGeneration;

export function toReply(post: Post): Reply {
  return {
    id: post.live?.uri ?? post.id,
    parentUri: post.live?.parentUri,
    post: post.live ? post : undefined,
    who: post.author.name,
    handle: post.author.handle,
    avatar: post.author.avatar,
    when: post.when,
    text: post.text,
    html: post.live?.html,
    textLinks: post.live?.textLinks,
    cw: post.cw,
    cwKind: post.cwKind,
    images: post.images?.length ? post.images : undefined,
    language: post.live?.language,
    mediaKind: post.images?.length || post.video ? post.kind : undefined,
    audio: post.audio,
    video: post.video,
    slides: post.slides,
    linkCard: post.linkCard,
    quoted: post.quoted,
    sharedFeedUri: post.sharedFeedUri,
    previewUrl: post.previewUrl,
    sensitive: post.sensitive,
    sensitiveReason: post.sensitiveReason,
    mediaCheck: post.mediaCheck,
    sensitiveVeiled: post.sensitiveVeiled,
    cwExpanded: post.cwExpanded,
    moderation: post.moderation,
    labels: post.labels,
    authorModeration: post.authorModeration,
    authorLabels: post.authorLabels,
  };
}

export type ThreadPage = {
  root: Post | null;
  /** True when the API may have asked where the posts come from for this thread again: worth another look in a moment. */
  refreshing: boolean;
  replies: Reply[];
  /** Older replies that these answer; they come again with their own page. */
  parents: Reply[];
  /** The replies in which the post's author goes on, in order; null on later pages and when Memory can't say. */
  continuation: string[] | null;
  replyCount: number;
  /** That the count holds all the replies the author's limits leave, so a larger one is wrong. */
  replyCountExact: boolean;
  nextCursor: string | null;
};

/** One page of a thread's replies (newest first), with its first post on the first page. */
export async function fetchThreadPage(rootUri: string, cursor?: string, signal?: AbortSignal): Promise<ThreadPage> {
  const query = new URLSearchParams({ rootUri, limit: String(THREAD_PAGE_SIZE) });
  if (cursor) query.set("cursor", cursor);
  const askedIn = rememberedGeneration;
  const result = record(await requestPosts(`at/thread?${query.toString()}`, { signal }));
  const rawRoot = record(result?.root);
  const fetchedRoot = toPost(rawRoot);
  const cached = rememberedPost(rootUri);
  // The thread's copy has the latest text, content warning and descriptions; the feed's copy fills in what the
  // thread route may leave out (counts, or media that couldn't be read just now).
  const media = fetchedRoot && (fetchedRoot.images || fetchedRoot.video || fetchedRoot.audio)
    ? { images: fetchedRoot.images, video: fetchedRoot.video, audio: fetchedRoot.audio, slides: fetchedRoot.slides, kind: fetchedRoot.kind, ratio: fetchedRoot.ratio, alt: fetchedRoot.alt }
    : {};
  const root = cached && fetchedRoot
    ? {
        ...cached,
        ...media,
        quoted: fetchedRoot.quoted ?? cached.quoted,
        sharedFeedUri: fetchedRoot.sharedFeedUri ?? cached.sharedFeedUri,
        author: knownHandle(rawRoot?.authorHandle) ? { ...cached.author, handle: fetchedRoot.author.handle } : cached.author,
        text: fetchedRoot.text,
        linkCard: fetchedRoot.linkCard ?? cached.linkCard,
        previewUrl: cached.linkCard ? cached.previewUrl : cached.images || cached.video || cached.audio ? undefined : fetchedRoot.previewUrl,
        cw: fetchedRoot.cw,
        cwKind: fetchedRoot.cwKind,
        cwSubject: fetchedRoot.cwSubject,
        sensitive: fetchedRoot.sensitive ?? cached.sensitive,
        sensitiveReason: fetchedRoot.sensitiveReason ?? cached.sensitiveReason,
        sensitiveVeiled: fetchedRoot.sensitiveVeiled ?? cached.sensitiveVeiled,
        mediaCheck: fetchedRoot.mediaCheck ?? cached.mediaCheck,
        cwExpanded: fetchedRoot.cwExpanded,
        // The thread's decision is for the post opened directly: what hides it in a list covers it here.
        moderation: fetchedRoot.moderation ?? cached.moderation,
        labels: fetchedRoot.labels ?? cached.labels,
        authorModeration: fetchedRoot.authorModeration ?? cached.authorModeration,
        authorLabels: fetchedRoot.authorLabels ?? cached.authorLabels,
        live: cached.live && { ...cached.live, html: fetchedRoot.live?.html, textLinks: fetchedRoot.live?.textLinks, parentUri: fetchedRoot.live?.parentUri, replyTo: fetchedRoot.live?.replyTo, answered: fetchedRoot.live?.answered ?? cached.live.answered, shown: fetchedRoot.live?.shown },
      }
    : cached ?? fetchedRoot;
  // A comment in a community has no page of its own: it is on that of the post.
  const onPage = (post: Post): Post => (root?.live?.page && post.live && !post.live.page && isInCommunity(post.live.uri) ? { ...post, live: { ...post.live, page: root.live.page } } : post);
  const postsIn = (items: unknown) => (Array.isArray(items) ? items.map(toPost).filter((post): post is Post => post !== null && post.live?.uri !== rootUri).map(onPage) : []);
  const replies = postsIn(result?.items);
  const parents = postsIn(result?.parents);
  if (askedIn === rememberedGeneration) remember([...(root && !cached ? [root] : []), ...parents, ...replies]);
  // The author's reply limits leave some out: a count from a feed, which still holds those, is too large.
  const replyCountExact = result?.replyCountExact === true;
  const replyCount = Math.max(count(result?.replyCount), replyCountExact ? 0 : root?.replies ?? 0);
  return {
    root: root ? { ...root, replies: replyCount } : null,
    // Of the threads it knows, only one on a post made here that nobody answered has no other place to ask.
    refreshing: !rawRoot || str(rawRoot.source) === "atproto" || rawRoot.authorId == null || replyCount > 0,
    replies: replies.map(toReply),
    parents: parents.map(toReply),
    continuation: Array.isArray(result?.continuation) ? result.continuation.filter((uri): uri is string => typeof uri === "string") : null,
    replyCount,
    replyCountExact,
    nextCursor: result?.hasMore === true && typeof result.nextCursor === "string" && result.nextCursor ? result.nextCursor : null,
  };
}

/** Sent when what the feeds show has changed under them, such as follows made during onboarding. */
export const FEEDS_STALE_EVENT = "paper:feeds-stale";

/** Has every feed load its first page again the next time it is shown. */
export function markFeedsStale() {
  window.dispatchEvent(new Event(FEEDS_STALE_EVENT));
}
