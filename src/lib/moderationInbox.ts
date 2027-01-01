import { useEffect, useState } from "react";
import { fetchReports, type SentReport } from "./api/reports";
import { readApiSession, useSignedInUserId } from "./api/session";
import { fetchStrikes, type Strike } from "./api/strikes";

// What is new in the moderation inbox: answers to the account's reports, and decisions about its own posts. When each
// tab was last opened is kept on this device, per account.

export type InboxTab = "reports" | "account";

/** Before a tab was ever opened here, only what happened this recently counts as new. */
const FIRST_LOOK_MS = 30 * 24 * 60 * 60_000;
const CHANGED = "paper-moderation-inbox-seen";
const keyOf = (user: number, tab: InboxTab) => `${CHANGED}:${user}:${tab}`;

function seenAt(user: number, tab: InboxTab): number {
  try {
    const at = Date.parse(localStorage.getItem(keyOf(user, tab)) ?? "");
    if (Number.isFinite(at)) return at;
  } catch { /* No storage: as if never opened. */ }
  return Date.now() - FIRST_LOOK_MS;
}

export function noteInboxSeen(tab: InboxTab) {
  const user = readApiSession()?.user.id;
  if (typeof user !== "number") return;
  try { localStorage.setItem(keyOf(user, tab), new Date().toISOString()); } catch { /* It counts as new again next time. */ }
  window.dispatchEvent(new CustomEvent(CHANGED, { detail: tab }));
}

const later = (at: string | null | undefined, than: number) => !!at && Date.parse(at) > than;
export const newReports = (reports: readonly SentReport[], since: number) => reports.filter((report) => report.status !== "open" && later(report.closedAt, since)).length;
export const newStrikes = (strikes: readonly Strike[], since: number) =>
  strikes.filter((strike) => later(strike.createdAt, since) || later(strike.liftedAt, since) || later(strike.appeal?.decidedAt, since)).length;

const NONE: Record<InboxTab, number> = { reports: 0, account: 0 };

/** How much is new in each tab, read while `on`. What can't be read counts as nothing new. */
export function useInboxNews(on: boolean): Record<InboxTab, number> {
  const user = useSignedInUserId();
  const [news, setNews] = useState<{ user: number; counts: Record<InboxTab, number> } | null>(null);
  useEffect(() => {
    if (!on || user === null) return;
    const leave = new AbortController();
    const put = (tab: InboxTab, count: number) => {
      if (!leave.signal.aborted) setNews((now) => ({ user, counts: { ...(now?.user === user ? now.counts : NONE), [tab]: count } }));
    };
    const seen = (event: Event) => put((event as CustomEvent<InboxTab>).detail, 0);
    window.addEventListener(CHANGED, seen);
    fetchReports(undefined, leave.signal).then(({ items }) => put("reports", newReports(items, seenAt(user, "reports"))), () => {});
    fetchStrikes(leave.signal).then((strikes) => put("account", newStrikes(strikes, seenAt(user, "account"))), () => {});
    return () => {
      leave.abort();
      window.removeEventListener(CHANGED, seen);
    };
  }, [on, user]);
  return news && news.user === user ? news.counts : NONE;
}
