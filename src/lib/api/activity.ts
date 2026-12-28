import { useSyncExternalStore } from "react";
import { onAccountChange } from "./accountStream";
import { apiRequest } from "./client";
import { readApiSession, subscribeToSession, useSignedInUserId } from "./session";
import { hasNotificationHideFilters, notificationFilterOf } from "../keywordFilters";
import { shownName } from "../shownName";

/** What Activity shows, from the notification list the account's Pod keeps for both protocols. */
export type ActivityKind = "react" | "reply" | "follow" | "accepted" | "quote" | "repost" | "mention" | "post";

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
  /** What foldedNames reads: their post's mentions and whom it answers. */
  place?: unknown;
  post: { uri: string; text: string | null } | null;
  statusUri: string | null;
  warning: string | null;
};

export type ActivityPage = { items: LiveActivityItem[]; nextMaxId: string | null };

/** Fired when this device marks activity read, so the bell's count updates at once. */
export const ACTIVITY_READ_EVENT = "paper-activity-read";
/** Live word from the account's Pod that its activity changed: screens that show it read it again. */
export const ACTIVITY_CHANGED_EVENT = "paper-activity-changed";

export async function fetchActivity(maxId?: string | null): Promise<ActivityPage> {
  const result = await apiRequest<{ data: ActivityPage }>(maxId ? `activity?maxId=${encodeURIComponent(maxId)}` : "activity");
  const items = Array.isArray(result.data?.items) ? result.data.items : [];
  return { items: items.map((item) => ({ ...item, people: item.people.map((person) => ({ ...person, name: shownName(person.name) })) })), nextMaxId: result.data?.nextMaxId ?? null };
}

export async function fetchUnreadActivity(): Promise<{ count: number; more: boolean }> {
  const result = await apiRequest<{ data: { count: number; more: boolean } }>("activity/unread");
  const counted = { count: Number(result.data?.count) || 0, more: result.data?.more === true };
  if (counted.count === 0 || !hasNotificationHideFilters()) return counted;
  // The Pod counts what the account's private filters hide (it can't read them), so what Activity leaves out of
  // its first page comes off here, the way Activity shows it.
  try {
    const page = await fetchActivity();
    const hidden = page.items.reduce((sum, item) => sum + (notificationFilterOf(item.text)?.hide ? item.unreadCount : 0), 0);
    return { ...counted, count: Math.max(0, counted.count - hidden) };
  } catch {
    return counted;
  }
}

/** Marks read everything up to this notification (or the newest), on every device: the Pod keeps one marker. */
type BadgeNavigator = Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };

/**
 * The number on Paper's Home Screen icon, kept with the unread count while this device gets pushes (the service
 * worker sets it when one arrives). With pushes off on this device it is cleared, since nothing would keep it right.
 */
export function showOnAppIcon(count: number) {
  const badge = navigator as BadgeNavigator;
  const on = localStorage.getItem("paper-push") === "on";
  const done = on && count > 0 ? badge.setAppBadge?.(count) : badge.clearAppBadge?.();
  void done?.catch(() => undefined);
}

export async function markActivityRead(lastReadId?: string) {
  await apiRequest("activity/read", { method: "POST", body: JSON.stringify(lastReadId ? { lastReadId } : {}) });
  window.dispatchEvent(new Event(ACTIVITY_READ_EVENT));
  const account = readApiSession()?.user.id;
  // The icon follows the read marker even when no bell is on screen.
  void fetchUnreadActivity()
    .then(({ count }) => { if (readApiSession()?.user.id === account) showOnAppIcon(count); })
    .catch(() => undefined);
}

const POLL_MS = 60_000;
const RETRY_MS = 5_000;

// One reader of the unread count for every bell on screen: started by the first, stopped with the last. The count
// is kept with the account it was read for, so another account's count never shows.
let badgeState: { account: number | null; value: string | undefined } = { account: null, value: undefined };
const badgeListeners = new Set<() => void>();
let stopBadge: (() => void) | null = null;

function startBadge() {
  let stopped = false;
  let latest = 0;
  let retry: number | undefined;
  /** With `again`, a read that fails is tried once more: the live word that asked for it won't come twice. */
  const readCount = (again: boolean) => {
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
        showOnAppIcon(count);
        for (const listener of badgeListeners) listener();
      })
      .catch(() => {
        // Keep the last count: the next tick reads again.
        if (again && !stopped && asked === latest) retry = window.setTimeout(() => readCount(false), RETRY_MS);
      });
  };
  const read = () => readCount(false);
  read();
  const timer = window.setInterval(read, POLL_MS);
  const stopLive = onAccountChange("activity", () => {
    window.dispatchEvent(new Event(ACTIVITY_CHANGED_EVENT));
    readCount(true);
  });
  document.addEventListener("visibilitychange", read);
  window.addEventListener(ACTIVITY_READ_EVENT, read);
  const unsubscribe = subscribeToSession(read);
  return () => {
    stopped = true;
    stopLive();
    badgeState = { account: null, value: undefined };
    window.clearInterval(timer);
    window.clearTimeout(retry);
    document.removeEventListener("visibilitychange", read);
    window.removeEventListener(ACTIVITY_READ_EVENT, read);
    unsubscribe();
  };
}

/**
 * The bell's badge: the unread count while signed in (none at 0, "99+" past 99), read every minute while Paper is
 * in front, when the account's live stream says something changed, when it comes back to the front, and when this device marks activity read. Signed out, the sample "3".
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
