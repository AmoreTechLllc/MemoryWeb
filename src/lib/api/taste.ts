import { apiRequest } from "./client";
import { sessionGeneration, toPosts } from "./feed";
import type { Post } from "./types";

/** "More like this" and "Less like this", kept privately in the account's Pod: see Memory's routes/tasteChoices. */
export type TasteEvent = "more" | "less";
/** What about the post, if the person said: its topic, its author, or only this post. */
export type TasteReason = "topic" | "person" | "post";
export type TasteChoice = { post: string; event: TasteEvent; reason: TasteReason | null; at: string };
/** `posts`: those of the choices that can still be shown. */
export type TastePage = { total: number; max: number; days: number; choices: TasteChoice[]; posts: Post[]; nextOffset: number | null };

export async function saveTaste(post: string, event: TasteEvent, reason: TasteReason | null = null): Promise<void> {
  await apiRequest("feeds/choices", { method: "POST", body: JSON.stringify({ post, event, reason }) });
}

export async function removeTaste(which: { post: string } | { all: true }): Promise<void> {
  await apiRequest("feeds/choices", { method: "DELETE", body: JSON.stringify(which) });
}

export async function fetchTaste(offset: number, signal?: AbortSignal): Promise<TastePage> {
  const askedIn = sessionGeneration();
  const { data } = await apiRequest<{ data: Omit<TastePage, "posts"> & { posts: unknown[] } }>(`feeds/choices?offset=${offset}`, { signal });
  return { ...data, posts: toPosts(data.posts, askedIn).filter((post): post is Post => post !== null) };
}
