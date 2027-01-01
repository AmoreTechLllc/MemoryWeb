import { shownName } from "../shownName";
import type { ProfileFact, ProfileLink } from "./profileLinks";
import { apiRequest } from "./client";
import type { AlertAllow } from "./alerts";
import { noteFollow } from "./follows";

/**
 * Another account's profile, read by Memory from where the account lives (its own fediverse server, or Bluesky),
 * with this account's follow and bell. An account on both networks is one profile with both ids.
 */
export type AccountProtocol = "activitypub" | "atproto" | "both";
/** Who verified an account on Bluesky: Bluesky itself, or an organization it trusts to (`trusted`). */
export type Verifier = { did: string; name: string | null; trusted: boolean; at: string | null };
export type AccountProfile = {
  id: string;
  protocol: AccountProtocol;
  uri: string | null;
  did: string | null;
  handle: string;
  name: string;
  avatarUrl: string | null;
  bannerUrl: string | null;
  /** How the person describes the photo and the banner. Left out by a Memory from before 2026-12-27. */
  avatarAlt?: string | null;
  bannerAlt?: string | null;
  bio: string;
  /** The bio's own HTML when it has links; remote, so only used through bioText. */
  bioHtml?: string;
  /** Left out by a Memory from before 2026-12-27. */
  links?: ProfileLink[];
  facts?: ProfileFact[];
  joinedAt?: string | null;
  counts: { posts: number | null; followers: number | null; following: number | null };
  locked: boolean;
  isSelf: boolean;
  following: boolean;
  /** A follow request to them is waiting for their approval. */
  requested: boolean;
  alertsAllow: AlertAllow;
  alerts: { posts: boolean; replies: boolean };
  /** Null when not verified; empty for an account that is itself trusted to verify others. Left out by a Memory from before 2026-12-31. */
  verifiedBy?: Verifier[] | null;
  /** What they repost stays out of your feeds. Left out by a Memory from before 2026-12-31. */
  repostsHidden?: boolean;
};

export async function fetchAccount(id: string, signal?: AbortSignal): Promise<AccountProfile> {
  const { data } = await apiRequest<{ data: AccountProfile }>(`accounts/profile?${new URLSearchParams({ id })}`, { signal });
  // Your own keeps the codes, so that editing it doesn't lose them.
  return data.isSelf ? data : { ...data, name: shownName(data.name) };
}

/** `also`: the other addresses of the same person, whose buttons change too. */
export async function followAccount(id: string, also: (string | null)[] = []): Promise<{ following: boolean; requested: boolean }> {
  const { data } = await apiRequest<{ data: { following: boolean; requested: boolean } }>("accounts/follow", {
    method: "POST",
    body: JSON.stringify({ id }),
  });
  for (const one of new Set([id, ...also])) if (one) noteFollow(one, data);
  return data;
}

export async function unfollowAccount(id: string, also: (string | null)[] = []): Promise<void> {
  await apiRequest("accounts/unfollow", { method: "POST", body: JSON.stringify({ id }) });
  for (const one of new Set([id, ...also])) if (one) noteFollow(one, { following: false, requested: false });
}

/** Keeps what someone reposts out of your feeds, or lets it back in. Their own posts stay. */
export async function hideReposts(id: string, hidden: boolean): Promise<void> {
  await apiRequest("accounts/reposts", { method: "PUT", body: JSON.stringify({ id, hidden }) });
}

/** A row of another account's Feeds, Starter Packs or Lists tab (Memory's ProfileCollectionItem). */
export type ProfileCollectionKind = "feeds" | "starter-packs" | "lists";
export type ProfileCollectionItem = {
  uri: string;
  name: string;
  description: string;
  avatarUrl: string | null;
  likes: number | null;
  members: number | null;
  feeds: number | null;
  purpose: "curation" | "moderation" | null;
};

/** One page of an account's feeds, starter packs or lists, read from where the account lives. */
export async function fetchAccountCollections(
  id: string,
  kind: ProfileCollectionKind,
  cursor?: string | null,
  signal?: AbortSignal,
): Promise<{ items: ProfileCollectionItem[]; cursor: string | null }> {
  const params = new URLSearchParams({ id, kind });
  if (cursor) params.set("cursor", cursor);
  const data = (await apiRequest<{ data: { items?: ProfileCollectionItem[]; cursor?: string | null } }>(`accounts/collections?${params}`, { signal })).data;
  return { items: Array.isArray(data?.items) ? data.items : [], cursor: typeof data?.cursor === "string" ? data.cursor : null };
}

/** Where a person's profile opens, by their actor URI, DID or handle. */
export function personPath(id: string): string {
  return `/person/?${new URLSearchParams({ id })}`;
}

/** Where a starter pack opens, by its at:// or https address. */
export function packPath(uri: string): string {
  return `/starter-packs/?${new URLSearchParams({ uri })}`;
}
