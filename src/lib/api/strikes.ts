import { apiRequest } from "./client";

/** What Paper's moderators removed of the account's own, and its one appeal per decision: see Memory's routes/moderationStrikes. */

export const STRIKE_CATEGORIES = ["spam", "harassment", "abuse", "impersonation", "copyright", "illegal", "safety", "other"] as const;
export type StrikeCategory = (typeof STRIKE_CATEGORIES)[number];

export type Strike = {
  id: string;
  kind: "post" | "space";
  uri: string | null;
  /** What the post said: the post itself is gone. */
  said: string | null;
  category: string;
  reason: string | null;
  status: "active" | "lifted";
  createdAt: string | null;
  liftedAt: string | null;
  appeal: { at: string | null; decision: "upheld" | "rejected" | null; decidedAt: string | null; note: string | null } | null;
  /** Until when it can still be appealed; null when it can't. */
  appealUntil: string | null;
};

export const LONGEST_APPEAL = 2000;

export async function fetchStrikes(signal?: AbortSignal): Promise<Strike[]> {
  return (await apiRequest<{ data: { items: Strike[] } }>("moderation/strikes", { signal })).data.items;
}

export async function appealStrike(id: string, text: string): Promise<Strike> {
  return (await apiRequest<{ data: Strike }>(`moderation/strikes/${encodeURIComponent(id)}/appeal`, { method: "POST", body: JSON.stringify({ text }) })).data;
}
