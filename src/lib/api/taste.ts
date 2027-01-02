import { apiRequest } from "./client";
import { sessionGeneration, toPosts } from "./feed";
import type { KnownChoice, PostTaste } from "../forYouOrder";
import { tasteOf } from "./feed";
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

/** All the choices with what For You is ordered by, which this device does (lib/forYouOrder). */
export async function fetchForYouTaste(): Promise<{ choices: KnownChoice[]; interests: string[]; topics: string[]; days: number; complete: boolean }> {
  const { data } = await apiRequest<{ data: { choices: (Omit<KnownChoice, "numbers" | "about"> & { numbers?: unknown; about?: unknown })[]; interests: string[]; topics?: string[]; days: number; complete: boolean } }>("feeds/choices/taste");
  return { ...data, topics: data.topics ?? [], choices: data.choices.map((choice) => ({ ...choice, ...(tasteOf(choice) ?? { numbers: null, about: [] }) })) };
}

/** What posts on screen are about, by address, for those whose meaning wasn't known yet when they came. Says nothing of what was done with them. */
export async function fetchTastes(posts: string[]): Promise<{ tastes: Map<string, PostTaste>; complete: boolean }> {
  const { data } = await apiRequest<{ data: { posts: ({ post: string } & Record<string, unknown>)[]; complete: boolean } }>("feeds/taste", { method: "POST", body: JSON.stringify({ posts }) });
  return { tastes: new Map(data.posts.flatMap((one) => { const taste = tasteOf(one); return taste ? [[one.post, taste] as const] : []; })), complete: data.complete };
}

export async function fetchTaste(offset: number, signal?: AbortSignal): Promise<TastePage> {
  const askedIn = sessionGeneration();
  const { data } = await apiRequest<{ data: Omit<TastePage, "posts"> & { posts: unknown[] } }>(`feeds/choices?offset=${offset}`, { signal });
  return { ...data, posts: toPosts(data.posts, askedIn).filter((post): post is Post => post !== null) };
}
