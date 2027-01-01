import { apiRequest } from "./client";

/** Reports of posts, comments and accounts. The Pod keeps them for Paper's moderators and passes them on: see Memory's routes/reports. */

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

export type SentReport = {
  id: string;
  category: string;
  comment: string | null;
  status: "open" | "resolved" | "dismissed";
  createdAt: string | null;
  closedAt: string | null;
  subject: { kind: "post" | "account"; uri: string | null; account: { uri: string | null; name: string | null; handle: string | null; avatar: string | null } };
  to: ReportPlace[];
};

export type NewReport = { kind: "post" | "account"; uri: string; account?: string; category: ReportCategory; comment?: string; forward: boolean };

export function sendReport(report: NewReport): Promise<{ data: SentReport; duplicate: boolean }> {
  return apiRequest("reports", { method: "POST", body: JSON.stringify(report) });
}

export async function fetchReports(cursor?: string, signal?: AbortSignal): Promise<{ items: SentReport[]; cursor: string | null }> {
  return (await apiRequest<{ data: { items: SentReport[]; cursor: string | null } }>(`reports${cursor ? `?${new URLSearchParams({ cursor })}` : ""}`, { signal })).data;
}
