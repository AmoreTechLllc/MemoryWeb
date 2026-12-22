import { useSyncExternalStore } from "react";
import { apiRequest } from "./client";
import { readApiSession, subscribeToSession, useSignedInUserId } from "./session";

/** What Activity shows, from the notification list the account's Pod keeps for both protocols. */
export type ActivityKind = "react" | "reply" | "follow" | "accepted" | "quote" | "repost" | "mention";

export type ActivityPerson = {
  id: string;
  name: string;
  handle: string | null;
  avatarUrl: string | null;
  protocol: "activitypub" | "atproto";
};

export type LiveActivityItem = {
  /** The group's key: the same group on a later page merges into this one. */
  id: string;
  kind: ActivityKind;
  count: number;
  unreadCount: number;
  latestAt: string;
  latestId: string;
  people: ActivityPerson[];
  emoji: { name: string; url: string | null } | null;
  text: string | null;
  post: { uri: string; text: string | null } | null;
  statusUri: string | null;
  warning: string | null;
};

export type ActivityPage = { items: LiveActivityItem[]; nextMaxId: string | null };

/** Fired when this device marks activity read, so the bell's count updates at once. */
export const ACTIVITY_READ_EVENT = "paper-activity-read";

export async function fetchActivity(maxId?: string | null): Promise<ActivityPage> {
  const result = await apiRequest<{ data: ActivityPage }>(maxId ? `activity?maxId=${encodeURIComponent(maxId)}` : "activity");
  return { items: Array.isArray(result.data?.items) ? result.data.items : [], nextMaxId: result.data?.nextMaxId ?? null };
}

export async function fetchUnreadActivity(): Promise<{ count: number; more: boolean }> {
  const result = await apiRequest<{ data: { count: number; more: boolean } }>("activity/unread");
  return { count: Number(result.data?.count) || 0, more: result.data?.more === true };
}

/** Marks read everything up to this notification (or the newest), on every device: the Pod keeps one marker. */
export async function markActivityRead(lastReadId?: string) {
  await apiRequest("activity/read", { method: "POST", body: JSON.stringify(lastReadId ? { lastReadId } : {}) });
  window.dispatchEvent(new Event(ACTIVITY_READ_EVENT));
}

const POLL_MS = 60_000;

// One reader of the unread count for every bell on screen: started by the first, stopped with the last. The count
// is kept with the account it was read for, so another account's count never shows.
let badgeState: { account: number | null; value: string | undefined } = { account: null, value: undefined };
const badgeListeners = new Set<() => void>();
let stopBadge: (() => void) | null = null;

function startBadge() {
  let stopped = false;
  let latest = 0;
  const read = () => {
    if (document.visibilityState !== "visible") return;
    const account = readApiSession()?.user.id ?? null;
    if (account === null) return;
    const asked = ++latest;
    fetchUnreadActivity()
      .then(({ count, more }) => {
        // Only the newest request counts (an older one can answer last, with a count from before Mark all read),
        // and only for the account still signed in.
        if (stopped || asked !== latest || (readApiSession()?.user.id ?? null) !== account) return;
        badgeState = { account, value: count === 0 ? undefined : count > 99 || more ? "99+" : String(count) };
        for (const listener of badgeListeners) listener();
      })
      .catch(() => { /* Keep the last count: the next tick reads again. */ });
  };
  read();
  const timer = window.setInterval(read, POLL_MS);
  document.addEventListener("visibilitychange", read);
  window.addEventListener(ACTIVITY_READ_EVENT, read);
  const unsubscribe = subscribeToSession(read);
  return () => {
    stopped = true;
    badgeState = { account: null, value: undefined };
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", read);
    window.removeEventListener(ACTIVITY_READ_EVENT, read);
    unsubscribe();
  };
}

/**
 * The bell's badge: the unread count while signed in (none at 0, "99+" past 99), read every minute while Paper is
 * in front, when it comes back to the front, and when this device marks activity read. Signed out, the sample "3".
 */
function subscribeToBadge(onChange: () => void) {
  badgeListeners.add(onChange);
  if (!stopBadge) stopBadge = startBadge();
  return () => {
    badgeListeners.delete(onChange);
    if (badgeListeners.size === 0 && stopBadge) {
      stopBadge();
      stopBadge = null;
    }
  };
}

const noSubscription = () => () => {};

export function useActivityBadge(): string | undefined {
  const accountId = useSignedInUserId();
  // Signed out, nothing is read: the bell shows the sample count.
  const state = useSyncExternalStore(accountId === null ? noSubscription : subscribeToBadge, () => badgeState);
  if (accountId === null) return "3";
  return state.account === accountId ? state.value : undefined;
}
