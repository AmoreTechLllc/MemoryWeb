import { apiRequest } from "./client";

/** Reports of posts, comments, accounts and whole servers. The Pod keeps them for Paper's moderators and passes them on: see Memory's routes/reports. */

export const REPORT_CATEGORIES = [
  "spam", "scam", "impersonation", "harassment", "hate", "private-info", "violence", "sexual", "intimate-images",
  "child-safety", "self-harm", "illegal", "copyright", "other",
] as const;
export type ReportCategory = (typeof REPORT_CATEGORIES)[number];

/** Somewhere a report went: Paper's moderators always, and the admins of another server or Bluesky's moderation service. */
export type ReportPlace = {
  kind: "moderators" | "server" | "bluesky";
  host: string | null;
  state: "sending" | "sent" | "failed" | "not-sent" | null;
  why: string | null;
};

/** What a whole server can be reported for. */
export const SERVER_CATEGORIES: readonly ReportCategory[] = ["spam", "scam", "harassment", "hate", "violence", "child-safety", "sexual", "illegal", "other"];

export type SentReport = {
  id: string;
  category: string;
  comment: string | null;
  status: "open" | "resolved" | "dismissed";
  createdAt: string | null;
  closedAt: string | null;
  subject: { kind: "post" | "account" | "server"; uri: string | null; /** Of a server. */ host?: string | null; account: { uri: string | null; name: string | null; handle: string | null; avatar: string | null } };
  to: ReportPlace[];
};

export type NewReport = { kind: "post" | "account" | "server"; uri: string; account?: string; category: ReportCategory; comment?: string; forward: boolean };

export function sendReport(report: NewReport): Promise<{ data: SentReport; duplicate: boolean }> {
  return apiRequest("reports", { method: "POST", body: JSON.stringify(report) });
}

export async function fetchReports(cursor?: string, signal?: AbortSignal): Promise<{ items: SentReport[]; cursor: string | null }> {
  return (await apiRequest<{ data: { items: SentReport[]; cursor: string | null } }>(`reports${cursor ? `?${new URLSearchParams({ cursor })}` : ""}`, { signal })).data;
}
