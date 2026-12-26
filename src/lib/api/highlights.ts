import { isHttpUrl } from "../sanitizeHtml";
import { requestPosts, sessionGeneration, toPosts } from "./feed";
import type { HeroSlide, Post } from "./types";

// What the carousel at the top of Home shows (GET /v1/explore/highlights): videos, links and podcasts, each with the
// post that shares it.

const LIMIT = 10;
const TITLE_LENGTH = 140;

const words = (value: unknown, limit: number) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, limit) : "");
const secure = (value: unknown): string | undefined => (isHttpUrl(value) && value.startsWith("https:") ? value : undefined);
const compact = new Intl.NumberFormat("en", { notation: "compact" });
const counted = (count: number, one: string, many: string) => `${compact.format(count)} ${count === 1 ? one : many}`;

/** 45 sec, 41 min, 1 hr 5 min. */
export function lengthOf(seconds: unknown): string | undefined {
  if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds < 1) return undefined;
  if (seconds < 60) return `${Math.floor(seconds)} sec`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} hr${minutes % 60 ? ` ${minutes % 60} min` : ""}`;
}

/** A post's words as a title: its first line, cut between words. */
export function titleOf(text: string): string {
  const line = text.split("\n").map((part) => part.trim()).find(Boolean) ?? "";
  if (line.length <= TITLE_LENGTH) return line;
  const cut = line.slice(0, TITLE_LENGTH);
  return `${cut.slice(0, cut.lastIndexOf(" ") > 60 ? cut.lastIndexOf(" ") : TITLE_LENGTH).trimEnd()}…`;
}

/** One entry with its post, or null when it can't be shown. */
export function toHeroSlide(input: unknown, post: Post | null): HeroSlide | null {
  const raw = input && typeof input === "object" ? (input as Record<string, unknown>) : {};
  const image = secure(raw.image);
  const url = isHttpUrl(raw.url) ? raw.url : undefined;
  const kind = raw.kind === "video" || raw.kind === "podcast" ? raw.kind : raw.kind === "link" ? (raw.article === true ? "article" : "link") : null;
  if (!post || !image || !kind || (kind !== "video" && !url)) return null;
  const site = words(raw.site, 120);
  const people = typeof raw.people === "number" ? raw.people : 0;
  const likes = post.live?.likes ?? 0;
  const title = words(raw.title, 300) || titleOf(post.text) || `Video by ${post.author.name}`;
  return {
    id: url ?? post.id,
    kind,
    why: [words(raw.show, 80) || site, lengthOf(raw.durationSeconds)].filter(Boolean).join(" · ") || undefined,
    title,
    image,
    who: post.author.name,
    handle: post.author.handle || undefined,
    avatar: post.author.avatar,
    meta: [post.when, people > 1 ? `${compact.format(people)} shared this` : likes > 0 ? counted(likes, "like", "likes") : post.replies > 0 ? counted(post.replies, "reply", "replies") : ""].filter(Boolean).join(" · "),
    post,
    link: url ? { url, domain: site || new URL(url).hostname, title, description: words(raw.description, 300) || undefined, image } : undefined,
    audio: kind === "podcast" ? secure(raw.audio) : undefined,
  };
}

export async function fetchHighlights(): Promise<HeroSlide[]> {
  const askedIn = sessionGeneration();
  const answer = (await requestPosts(`explore/highlights?limit=${LIMIT}`)) as { data?: unknown } | null;
  const entries: Array<Record<string, unknown> | null> = Array.isArray(answer?.data) ? answer.data : [];
  const posts = toPosts(entries.map((entry) => entry?.item), askedIn);
  return entries.flatMap((entry, index) => toHeroSlide(entry, posts[index]) ?? []);
}
