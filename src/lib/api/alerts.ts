import { t } from "@lingui/core/macro";
import { apiRequest } from "./client";
import type { ActivityPerson } from "./activity";
import { answeredBy } from "./feed";
import type { Mate } from "./types";
import { foldedNames, placeReplyTo } from "../replyContext";

/**
 * Account alerts (the bell) and Stories, kept by the account's Pod through Memory. The bell asks for new posts
 * from someone the account follows; with Stories on they show only in Stories, otherwise as notifications.
 */
export type AlertAllow = "followers" | "mutuals" | "none";
export type AlertDelivery = "notifications" | "stories";
export type AlertEntry = { person: ActivityPerson; uri: string | null; did: string | null; posts: boolean; replies: boolean };
export type AlertSettings = { delivery: AlertDelivery; allow: AlertAllow };

type StoryPerson = {
  subject: string;
  person: ActivityPerson;
  unseen: boolean;
  items: { id: string; statusUri: string | null; text: string | null; place?: unknown; warning: string | null; createdAt: string; unseen: boolean }[];
};

export async function fetchAlerts(): Promise<AlertEntry[]> {
  const result = await apiRequest<{ data: AlertEntry[] }>("activity/alerts");
  return Array.isArray(result.data) ? result.data : [];
}

export async function setAlert(subject: { uri: string | null; did: string | null }, alerts: { posts: boolean; replies: boolean }) {
  const body: Record<string, unknown> = { ...alerts };
  if (subject.uri) body.uri = subject.uri;
  if (subject.did) body.did = subject.did;
  const result = await apiRequest<{ data: { posts: boolean; replies: boolean } }>("activity/alerts", {
    method: "PUT",
    body: JSON.stringify(body),
  });
  return result.data;
}

export async function fetchAlertSettings(): Promise<AlertSettings> {
  return (await apiRequest<{ data: AlertSettings }>("activity/alerts/settings")).data;
}

export async function saveAlertSettings(change: Partial<AlertSettings>): Promise<AlertSettings> {
  return (await apiRequest<{ data: AlertSettings }>("activity/alerts/settings", { method: "PUT", body: JSON.stringify(change) })).data;
}

/** "12m", "3h"; days for a story that is over. */
export function whenOf(iso: string, now = Date.now()): string {
  const minutes = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));
  if (minutes < 60) return `${Math.max(1, minutes)}m`;
  return minutes < 48 * 60 ? `${Math.round(minutes / 60)}h` : `${Math.floor(minutes / 1440)}d`;
}

/** Stories from the people the account gets alerts from, oldest post first within each person, as the viewer plays them. */
export async function fetchStories(): Promise<Mate[]> {
  const result = await apiRequest<{ data: StoryPerson[] }>("activity/stories");
  const people = Array.isArray(result.data) ? result.data : [];
  return people.map((entry) => ({
    id: entry.subject,
    subject: entry.subject,
    name: entry.person.name,
    handle: entry.person.handle ?? "",
    avatar: entry.person.avatarUrl ?? undefined,
    fresh: entry.unseen,
    frames: [...entry.items].reverse().map((item) => {
      const above = item.warning ? null : placeReplyTo(item.place);
      return {
        kind: "text" as const,
        when: whenOf(item.createdAt),
        at: item.createdAt,
        text: item.warning ? t`Filtered: ${item.warning}` : item.text ?? "",
        shown: above && item.text ? foldedNames(item.text, item.place) : undefined,
        replyTo: above ? answeredBy(above).name : undefined,
        uri: item.statusUri ?? undefined,
        liveId: item.id,
      };
    }),
  }));
}

/** Marks a person's Stories opened up to their newest post, on every device. */
export async function markStorySeen(subject: string, id: string): Promise<void> {
  await apiRequest("activity/stories/seen", { method: "POST", body: JSON.stringify({ subject, id }) });
}
