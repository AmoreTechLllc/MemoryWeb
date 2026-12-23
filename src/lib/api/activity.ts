import { useSyncExternalStore } from "react";
import { apiRequest, apiStream } from "./client";
import { readApiSession, subscribeToSession, useSignedInUserId } from "./session";
import { hasNotificationHideFilters, notificationFilterOf } from "../keywordFilters";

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
  return { items: Array.isArray(result.data?.items) ? result.data.items : [], nextMaxId: result.data?.nextMaxId ?? null };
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

// One reader of the unread count for every bell on screen: started by the first, stopped with the last. The count
// is kept with the account it was read for, so another account's count never shows.
let badgeState: { account: number | null; value: string | undefined } = { account: null, value: undefined };
const badgeListeners = new Set<() => void>();
let stopBadge: (() => void) | null = null;

/**
 * Holds Memory's live stream (GET /activity/stream) open while Paper is on screen and signed in, and calls changed
 * each time it says something changed. Off screen it closes: pushes cover that, and the timer still reads on return.
 * It reconnects after a drop, waiting longer each time (5 s up to 2 min; 5 min when Memory has no stream now), and
 * stops for an account the Pod no longer accepts until the session changes. Returns its stop.
 */
function startLive(changed: () => void): () => void {
  let stopped = false;
  let controller: AbortController | null = null;
  let retry: number | undefined;
  let wait = 5_000;
  let refusedFor: number | null = null;
  const close = () => {
    window.clearTimeout(retry);
    controller?.abort();
    controller = null;
  };
  const later = (ms: number) => {
    window.clearTimeout(retry);
    retry = window.setTimeout(connect, ms);
  };
  async function connect() {
    if (stopped || controller || document.visibilityState !== "visible") return;
    const account = readApiSession()?.user.id ?? null;
    if (account === null || account === refusedFor) return;
    const mine = new AbortController();
    controller = mine;
    try {
      const response = await apiStream("activity/stream", mine.signal);
      if (response.status === 401) {
        refusedFor = account;
        return;
      }
      if (!response.ok || !response.body) {
        later(response.status === 503 ? 300_000 : wait);
        wait = Math.min(wait * 2, 120_000);
        return;
      }
      // Something may have come while no stream was open.
      changed();
      const openedAt = Date.now();
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true }).replace(/\r\n?/g, "\n");
        let end = buffer.indexOf("\n\n");
        while (end >= 0) {
          const frame = buffer.slice(0, end);
          buffer = buffer.slice(end + 2);
          if (/^event: activity$/m.test(frame) && (readApiSession()?.user.id ?? null) === account) changed();
          end = buffer.indexOf("\n\n");
        }
        if (buffer.length > 65_536) break;
      }
      // A stream that stayed up a while starts the waits over; one that keeps dropping at once waits longer each time.
      if (Date.now() - openedAt > 60_000) wait = 5_000;
      later(wait);
      wait = Math.min(wait * 2, 120_000);
    } catch {
      if (!mine.signal.aborted) {
        later(wait);
        wait = Math.min(wait * 2, 120_000);
      }
    } finally {
      if (controller === mine) controller = null;
    }
  }
  const onVisibility = () => {
    if (document.visibilityState === "visible") void connect();
    else close();
  };
  const onSession = () => {
    // Another account, or signed out: start again for whoever is signed in now.
    refusedFor = null;
    wait = 5_000;
    close();
    void connect();
  };
  document.addEventListener("visibilitychange", onVisibility);
  const unsubscribe = subscribeToSession(onSession);
  void connect();
  return () => {
    stopped = true;
    close();
    document.removeEventListener("visibilitychange", onVisibility);
    unsubscribe();
  };
}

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
        showOnAppIcon(count);
        for (const listener of badgeListeners) listener();
      })
      .catch(() => { /* Keep the last count: the next tick reads again. */ });
  };
  read();
  const timer = window.setInterval(read, POLL_MS);
  const stopLive = startLive(() => {
    window.dispatchEvent(new Event(ACTIVITY_CHANGED_EVENT));
    read();
  });
  document.addEventListener("visibilitychange", read);
  window.addEventListener(ACTIVITY_READ_EVENT, read);
  const unsubscribe = subscribeToSession(read);
  return () => {
    stopped = true;
    stopLive();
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
