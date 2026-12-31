import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "./client";
import { onFollowChange } from "./follows";

/** Friends are people who follow each other, on either network. An account can put up to 16 of them first. */
export const MAX_TOP_FRIENDS = 16;
export type Friend = {
  id: string;
  name: string;
  handle: string | null;
  avatarUrl: string | null;
  /** They are your friend too. */
  yours: boolean;
};
export type FriendVisibility = "everyone" | "friends" | "me";
export type FriendsPage = {
  /** The ones the person put first, in their order; on the first page only. */
  top: Friend[];
  items: Friend[];
  cursor: string | null;
  /** At least this many when `more` is true. */
  total: number;
  more: boolean;
  shared: number;
  /** Your own only. */
  visibility?: FriendVisibility;
};

/** One page of an account's friends; your own when `id` is null. */
export async function fetchFriends(id: string | null, options: { cursor?: string | null; q?: string } = {}, signal?: AbortSignal): Promise<FriendsPage> {
  const params = new URLSearchParams();
  if (id) params.set("id", id);
  if (options.cursor) params.set("cursor", options.cursor);
  if (options.q) params.set("q", options.q);
  return (await apiRequest<{ data: FriendsPage }>(`accounts/friends?${params}`, { signal })).data;
}

/** Fired after the account changed its top friends or who sees its friends. */
const FRIENDS_CHANGED_EVENT = "paper:friends-changed";

export async function saveTopFriends(top: string[], visibility: FriendVisibility): Promise<void> {
  await apiRequest("friends/top", { method: "PUT", body: JSON.stringify({ top, visibility }) });
  window.dispatchEvent(new Event(FRIENDS_CHANGED_EVENT));
}

/** Friends as last read, so a profile opened again has them at once. Ends with the page, and never crosses accounts. */
const kept = new Map<string, FriendsPage>();
const MAX_KEPT = 50;

/**
 * The first page of an account's friends (your own when `id` is null); null until read, and when it can't be (the
 * profile then shows without them). Nothing is read while `session` is null.
 */
export function useFriends(id: string | null, session: number | null): FriendsPage | null {
  const key = session === null ? null : `${session}|${id ?? ""}`;
  const [, setRead] = useState(0);
  const [round, setRound] = useState(0);
  const again = useCallback(() => setRound((now) => now + 1), []);
  useEffect(() => {
    window.addEventListener(FRIENDS_CHANGED_EVENT, again);
    // Following or unfollowing someone can make or end a friendship.
    const stop = onFollowChange(again);
    return () => { window.removeEventListener(FRIENDS_CHANGED_EVENT, again); stop(); };
  }, [again]);
  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    fetchFriends(id, {}, controller.signal)
      .then((page) => {
        kept.delete(key);
        if (kept.size >= MAX_KEPT) kept.delete(kept.keys().next().value!);
        kept.set(key, page);
        if (!controller.signal.aborted) setRead((now) => now + 1);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [key, id, round]);
  return key ? kept.get(key) ?? null : null;
}
