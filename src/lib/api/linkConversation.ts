import { plural, t } from "@lingui/core/macro";
import { apiRequest } from "./client";
import { type Coverage, coverageFrom } from "./explore";
import { requestPosts, sessionGeneration, toPosts } from "./feed";
import { isHttpUrl } from "../sanitizeHtml";
import { pageAuthorsOf } from "./pageAuthors";
import type { PageAuthor, Post } from "./types";

// The page for a link: who is talking about it on both networks, and what else its author wrote.

export type LinkConversation = {
  /** People you follow first, then the site and its people, then those who say something, then bare links. One post per person. */
  posts: { post: Post; followed: boolean; fromSite: boolean }[];
  /** Some posts are still on their way to Memory. */
  waiting: boolean;
  site: LinkSite | null;
  /** What other sites have on the same event. */
  coverage: Coverage[];
};

/** The account that proves the page's domain is its own, and the starter packs it made. */
export type LinkSite = { account: PageAuthor; packs: { uri: string; name: string; description: string }[] };

export type AuthorArticle = { url: string; title: string; description: string | null; publishedAt: string | null };

export const linkPath = (url: string) => `/link/?${new URLSearchParams({ url })}`;

export async function fetchLinkConversation(url: string): Promise<LinkConversation> {
  const askedIn = sessionGeneration();
  const { data } = (await requestPosts(`explore/link?${new URLSearchParams({ url })}`)) as { data?: { posts?: { item?: unknown; followed?: unknown; fromSite?: unknown }[]; waiting?: unknown; site?: unknown; coverage?: unknown } };
  const entries = Array.isArray(data?.posts) ? data.posts : [];
  const posts = toPosts(entries.map((entry) => entry?.item), askedIn);
  return {
    posts: entries.flatMap((entry, index) => {
      const post = posts[index];
      return post ? [{ post, followed: entry.followed === true, fromSite: entry.fromSite === true }] : [];
    }),
    waiting: data?.waiting === true,
    site: linkSiteOf(data?.site),
    coverage: coverageFrom(data?.coverage),
  };
}

/** Exported for tests. */
export function linkSiteOf(value: unknown): LinkSite | null {
  const raw = (value ?? {}) as { account?: unknown; packs?: unknown };
  const account = pageAuthorsOf([raw.account])?.[0];
  if (!account) return null;
  const packs = (Array.isArray(raw.packs) ? raw.packs : []).filter((pack) => typeof pack?.uri === "string" && pack.uri.startsWith("at://") && typeof pack.name === "string" && pack.name !== "");
  return { account, packs: packs.map(({ uri, name, description }) => ({ uri, name, description: typeof description === "string" ? description : "" })) };
}

export async function fetchAuthorArticles(id: string): Promise<AuthorArticle[]> {
  const { data } = await apiRequest<{ data?: AuthorArticle[] }>(`accounts/articles?${new URLSearchParams({ id })}`);
  return (Array.isArray(data) ? data : []).filter((article) => isHttpUrl(article?.url) && typeof article.title === "string" && article.title !== "");
}

export const linkLoads = {
  conversation: (url: string) => ({ key: `link:${url}`, load: () => fetchLinkConversation(url) }),
  articles: (id: string) => ({ key: `articles:${id}`, load: () => fetchAuthorArticles(id) }),
};

/** "Ana, Ben and 3 others you follow shared this"; null when nobody the reader follows did. */
export function followedSharers(posts: LinkConversation["posts"]): string | null {
  const names = posts.filter(({ followed }) => followed).map(({ post }) => post.author.name);
  if (names.length === 0) return null;
  if (names.length === 1) return t`${names[0]}, who you follow, shared this`;
  if (names.length === 2) return t`${names[0]} and ${names[1]}, who you follow, shared this`;
  return plural(names.length - 2, { one: `${names[0]}, ${names[1]} and # other you follow shared this`, other: `${names[0]}, ${names[1]} and # others you follow shared this` });
}

/** "With Ana and 2 others from The Example"; null when nobody from the site is in the conversation. */
export function siteVoices(posts: LinkConversation["posts"], site: LinkSite | null): string | null {
  const names = site ? posts.filter(({ post, fromSite }) => fromSite && !site.account.ids.includes(post.author.id ?? "")).map(({ post }) => post.author.name) : [];
  if (!site || names.length === 0) return null;
  const who = names.length === 1 ? names[0] : names.length === 2 ? t`${names[0]} and ${names[1]}` : t`${names[0]} and ${names.length - 1} others`;
  return t`With ${who} from ${site.account.name}`;
}

/** The same page, however its address is written. */
export function samePage(a: string, b: string): boolean {
  const key = (address: string) => {
    const url = new URL(address);
    return `${url.host.replace(/^www\./, "")}${url.pathname.replace(/\/+$/, "")}${url.search}`;
  };
  try {
    return key(a) === key(b);
  } catch {
    return false;
  }
}
