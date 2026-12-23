import { apiRequest } from "./client";
import type { AlertAllow } from "./alerts";

/**
 * Another account's profile, read by Memory from where the account lives (its own fediverse server, or Bluesky),
 * with this account's follow and bell. An account on both networks is one profile with both ids.
 */
export type AccountProtocol = "activitypub" | "atproto" | "both";
export type AccountProfile = {
  id: string;
  protocol: AccountProtocol;
  uri: string | null;
  did: string | null;
  handle: string;
  name: string;
  avatarUrl: string | null;
  bannerUrl: string | null;
  bio: string;
  counts: { posts: number | null; followers: number | null; following: number | null };
  locked: boolean;
  isSelf: boolean;
  following: boolean;
  /** A follow request to them is waiting for their approval. */
  requested: boolean;
  alertsAllow: AlertAllow;
  alerts: { posts: boolean; replies: boolean };
};

export async function fetchAccount(id: string, signal?: AbortSignal): Promise<AccountProfile> {
  return (await apiRequest<{ data: AccountProfile }>(`accounts/profile?${new URLSearchParams({ id })}`, { signal })).data;
}

export async function followAccount(id: string): Promise<{ following: boolean; requested: boolean }> {
  return (await apiRequest<{ data: { following: boolean; requested: boolean } }>("accounts/follow", {
    method: "POST",
    body: JSON.stringify({ id }),
  })).data;
}

export async function unfollowAccount(id: string): Promise<void> {
  await apiRequest("accounts/unfollow", { method: "POST", body: JSON.stringify({ id }) });
}

/** Where a person's profile opens, by their actor URI, DID or handle. */
export function personPath(id: string): string {
  return `/person/?${new URLSearchParams({ id })}`;
}
