import { t } from "@lingui/core/macro";
import { isHttpUrl } from "../sanitizeHtml";
import { formatWhen, requestPosts, sessionGeneration, toPosts } from "./feed";
import { lineOf } from "../replyContext";
import { pageAuthorsOf } from "./pageAuthors";
import type { HeroSlide, LinkCard, Post } from "./types";
import { likeCount, replyCount } from "../i18n/counts";
import { compact } from "../i18n/format";

// What the carousel at the top of Home shows (GET /v1/explore/highlights): videos, links and podcasts, each with the
// post that shares it. Episodes from podcast platforms may have no post: those are shown with their show.

const LIMIT = 10;
const TITLE_LENGTH = 140;

const words = (value: unknown, limit: number) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, limit) : "");
const secure = (value: unknown): string | undefined => (isHttpUrl(value) && value.startsWith("https:") ? value : undefined);

/** 45 sec, 41 min, 1 hr 5 min. */
export function lengthOf(seconds: unknown): string | undefined {
  if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds < 1) return undefined;
  if (seconds < 60) return t`${Math.floor(seconds)} sec`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return t`${minutes} min`;
  return minutes % 60 ? t`${Math.floor(minutes / 60)} hr ${minutes % 60} min` : t`${minutes / 60} hr`;
}

/** A post's words as a title: its first line, cut between words. */
export function titleOf(text: string): string {
  const line = text.split("\n").map((part) => part.trim()).find(Boolean) ?? "";
  if (line.length <= TITLE_LENGTH) return line;
  const cut = line.slice(0, TITLE_LENGTH);
  return `${cut.slice(0, cut.lastIndexOf(" ") > 60 ? cut.lastIndexOf(" ") : TITLE_LENGTH).trimEnd()}…`;
}

const PLATFORMS: Record<string, string> = { castopod: "Castopod", peertube: "PeerTube", funkwhale: "Funkwhale", truefans: "TrueFans", voxport: "VoxPort" };

/** One entry with its post, or null when it can't be shown. */
export function toHeroSlide(input: unknown, post: Post | null): HeroSlide | null {
  const raw = input && typeof input === "object" ? (input as Record<string, unknown>) : {};
  const image = secure(raw.image);
  const url = isHttpUrl(raw.url) ? raw.url : undefined;
  const kind = raw.kind === "video" || raw.kind === "podcast" ? raw.kind : raw.kind === "link" ? (raw.article === true ? "article" : "link") : null;
  const source = kind === "podcast" && raw.source && typeof raw.source === "object" ? (raw.source as Record<string, unknown>) : null;
  if ((!post && !source) || !image || !kind || (kind !== "video" && !url)) return null;
  const site = words(raw.site, 120);
  const show = words(raw.show, 80);
  const length = lengthOf(raw.durationSeconds);
  const link = (title: string): LinkCard | undefined => (url ? {
    url,
    domain: site || new URL(url).hostname,
    title,
    description: words(raw.description, 300) || undefined,
    image,
    authorName: words(raw.authorName, 120) || undefined,
    authors: pageAuthorsOf(raw.authors),
    own: post?.linkCard?.url === url ? post.linkCard.own : undefined,
  } : undefined);
  const audio = kind === "podcast" ? secure(raw.audio) : undefined;
  if (!post) {
    const title = words(raw.title, 300);
    const platform = PLATFORMS[String(source!.platform)];
    if (!title || !show || !url) return null;
    const account = source!.account && typeof source!.account === "object" ? (source!.account as Record<string, unknown>) : null;
    return {
      id: url,
      kind,
      why: [platform ?? site, length].filter(Boolean).join(" · ") || undefined,
      title,
      image,
      who: show,
      handle: words(account?.handle, 320) || undefined,
      avatar: image,
      meta: typeof source!.publishedAt === "string" ? formatWhen(source!.publishedAt) : "",
      link: link(title),
      audio,
    };
  }
  const topic = kind === "video" ? words(raw.topic, 100) : "";
  const reposters = (kind === "video" && Array.isArray(raw.repostedBy) ? raw.repostedBy : []).map((person) => words(person?.name, 80)).filter(Boolean);
  const people = typeof raw.people === "number" ? raw.people : 0;
  const likes = post.live?.likes ?? 0;
  const title = words(raw.title, 300) || titleOf(lineOf(post)) || t`Video by ${post.author.name}`;
  return {
    id: url ?? post.id,
    kind,
    why: [show || site, length, topic && `#${topic}`].filter(Boolean).join(" · ") || undefined,
    title,
    image,
    who: post.author.name,
    handle: post.author.handle || undefined,
    avatar: post.author.avatar,
    meta: [post.when, people > 1 ? t`${compact.format(people)} shared this` : likes > 0 ? likeCount(likes, compact.format(likes)) : post.replies > 0 ? replyCount(post.replies, compact.format(post.replies)) : ""].filter(Boolean).join(" · "),
    post,
    link: link(title),
    audio,
    ...(kind === "video" && !url ? { ownVideo: true } : {}),
    ...(reposters.length ? { repostedBy: { name: reposters[0], others: reposters.length - 1 } } : {}),
    ...(kind === "video" && Array.isArray(raw.captions) && raw.captions.length > 0 ? { captioned: true } : {}),
  };
}

export async function fetchHighlights(): Promise<HeroSlide[]> {
  const askedIn = sessionGeneration();
  const answer = (await requestPosts(`explore/highlights?limit=${LIMIT}`)) as { data?: unknown } | null;
  const entries: Array<Record<string, unknown> | null> = Array.isArray(answer?.data) ? answer.data : [];
  const posts = toPosts(entries.map((entry) => entry?.item), askedIn);
  return entries.flatMap((entry, index) => toHeroSlide(entry, posts[index]) ?? []);
}
