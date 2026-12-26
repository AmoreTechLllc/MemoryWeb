import { apiRequest } from "./client";
import { requestPosts, sessionGeneration, toPosts } from "./feed";
import { isHttpUrl } from "../sanitizeHtml";
import type { Post } from "./types";

// The page for a link: who is talking about it on both networks, and what else its author wrote.

export type LinkConversation = {
  /** People you follow first, then those who say something, then bare links. One post per person. */
  posts: { post: Post; followed: boolean }[];
  /** Some posts are still on their way to Memory. */
  waiting: boolean;
};

export type AuthorArticle = { url: string; title: string; description: string | null; publishedAt: string | null };

export const linkPath = (url: string) => `/link/?${new URLSearchParams({ url })}`;

export async function fetchLinkConversation(url: string): Promise<LinkConversation> {
  const askedIn = sessionGeneration();
  const { data } = (await requestPosts(`explore/link?${new URLSearchParams({ url })}`)) as { data?: { posts?: { item?: unknown; followed?: unknown }[]; waiting?: unknown } };
  const entries = Array.isArray(data?.posts) ? data.posts : [];
  const posts = toPosts(entries.map((entry) => entry?.item), askedIn);
  return {
    posts: entries.flatMap((entry, index) => {
      const post = posts[index];
      return post ? [{ post, followed: entry.followed === true }] : [];
    }),
    waiting: data?.waiting === true,
  };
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
  if (names.length === 1) return `${names[0]}, who you follow, shared this`;
  if (names.length === 2) return `${names[0]} and ${names[1]}, who you follow, shared this`;
  return `${names[0]}, ${names[1]} and ${names.length - 2} ${names.length === 3 ? "other" : "others"} you follow shared this`;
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
