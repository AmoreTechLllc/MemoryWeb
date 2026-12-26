import { useSyncExternalStore } from "react";
import { isHttpUrl } from "../sanitizeHtml";
import { followAccount, unfollowAccount } from "./accounts";
import { apiRequest } from "./client";
import { readApiSession, subscribeToSession } from "./session";
import type { PageAuthor, Post } from "./types";

// The accounts that made a linked page. Memory only names one when the page and the account both say so.

export type FollowState = Pick<PageAuthor, "following" | "requested">;

/** Follows made here since the previews were read, so every card of the same author agrees. */
const changed = new Map<string, FollowState>();
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());

if (typeof window !== "undefined") subscribeToSession(() => { changed.clear(); tell(); });

const words = (value: unknown, limit: number) => (typeof value === "string" ? value.trim().slice(0, limit) : "");

export function pageAuthorsOf(value: unknown): PageAuthor[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const authors = value.slice(0, 3).flatMap((entry): PageAuthor[] => {
    if (!entry || typeof entry !== "object") return [];
    const raw = entry as Record<string, unknown>;
    const id = words(raw.id, 2048);
    const name = words(raw.name, 200);
    if (!id || !name) return [];
    return [{
      id,
      ids: Array.isArray(raw.ids) ? raw.ids.filter((one): one is string => typeof one === "string") : [id],
      name,
      handle: words(raw.handle, 320),
      avatar: isHttpUrl(raw.avatarUrl) ? raw.avatarUrl : undefined,
      locked: raw.locked === true,
      isSelf: raw.isSelf === true,
      following: raw.following === true,
      requested: raw.requested === true,
    }];
  });
  return authors.length ? authors : undefined;
}

/** Whether the account with this id wrote the page a post links to, or the article the post is. */
export function wrotePage(post: Pick<Post, "linkCard" | "author">, id: string | undefined): boolean {
  return isPageAuthor(post.linkCard?.authors, id) || Boolean(id && post.linkCard?.own && post.author.id === id);
}

/** Whether the account with this id made the page a post links to. */
export function isPageAuthor(authors: PageAuthor[] | undefined, id: string | undefined): boolean {
  return Boolean(id && authors?.some((author) => author.ids.includes(id)));
}

export function useFollowState(author: PageAuthor): FollowState {
  const state = useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }, () => changed.get(author.id));
  return state ?? author;
}

/** Follows, asks to follow, or takes either back. Signed out, on the samples, it only changes the button. */
export async function toggleFollow(author: PageAuthor, now: FollowState): Promise<void> {
  const on = now.following || now.requested;
  let next: FollowState = { following: !on && !author.locked, requested: !on && author.locked };
  if (readApiSession()) {
    if (on) await unfollowAccount(author.id);
    else next = await followAccount(author.id);
  }
  changed.set(author.id, { following: next.following, requested: next.requested });
  tell();
}

export type AuthorCredit = { handle: string; domains: string[] };

export async function readAuthorCredit(signal?: AbortSignal): Promise<AuthorCredit> {
  return (await apiRequest<{ data: AuthorCredit }>("profile/attribution-domains", { signal })).data;
}

export async function saveAuthorCredit(domains: string[]): Promise<AuthorCredit> {
  return (await apiRequest<{ data: AuthorCredit }>("profile/attribution-domains", { method: "PUT", body: JSON.stringify({ domains }) })).data;
}

/** The site in what someone typed or pasted ("https://www.example.com/about"), or null when there is none. */
export function siteOf(typed: string): string | null {
  const text = typed.trim();
  if (!text || /\s/.test(text)) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
    if (url.username || url.password) return null;
    const host = url.hostname.replace(/\.$/, "");
    return /^([a-z0-9-]+\.)+[a-z][a-z0-9-]*$/.test(host) ? host : null;
  } catch {
    return null;
  }
}

export const creatorTag = (handle: string) => `<meta name="fediverse:creator" content="${handle.replace(/["<>&]/g, "")}">`;
