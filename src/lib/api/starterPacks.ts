import { t } from "@lingui/core/macro";
import { apiRequest } from "./client";

/** A pack as Memory serves it for viewing: ours or one read from its own server, with the viewer's blocks applied. */
export type StarterPackView = {
  source: "local" | "activitypub" | "atproto";
  uri: string;
  /** The curator's ActivityPub actor or ATProto DID. */
  curator: string;
  name: string;
  description: string | null;
  topic: string | null;
  sensitive: boolean;
  avatar: string | null;
  banner: string | null;
  updatedAt: string | null;
  memberCount: number;
  /** Members in the pack's order: an ActivityPub actor URI or a DID each. */
  members: { id: string; featuredAt: string | null }[];
  /** Bluesky feed generators (at:// URIs) bundled with the pack. */
  feeds: string[];
  complete: boolean;
  viewer: { isCurator: boolean };
};

export type PackPerson = {
  protocol: "ap" | "at";
  /** The ActivityPub actor URI or the DID. */
  id: string;
  handle: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  summary: string | null;
};

export type PackSuggestion = {
  uri: string;
  protocol: "ap" | "at";
  curator: string;
  curatorHandle: string | null;
  name: string;
  description: string | null;
  members: number | null;
  joined: number | null;
  tags: string[];
};

/** One of the signed-in account's own packs. */
export type OwnStarterPack = {
  id?: string;
  uri: string | null;
  name: string;
  description: string | null;
  avatar: string | null;
  discoverable: boolean;
  feeds: string[];
  members?: unknown[];
};

const PEOPLE_BATCH = 50;

export async function viewStarterPack(uri: string) {
  const result = await apiRequest<{ data: StarterPackView | null }>(`starter-packs/view?uri=${encodeURIComponent(uri)}`);
  if (!result.data) throw new Error(t`The pack came back empty.`);
  return result.data;
}

/**
 * What to show for a pack's people, 50 at a time. A batch that fails doesn't take the others with it: its ids come
 * back in `missing`, so the screen can say so and ask again for just those.
 */
export async function packPeople(ids: string[]) {
  const unique = [...new Set(ids)];
  const people: PackPerson[] = [];
  const missing: string[] = [];
  for (let start = 0; start < unique.length; start += PEOPLE_BATCH) {
    const batch = unique.slice(start, start + PEOPLE_BATCH);
    try {
      const result = await apiRequest<{ data: PackPerson[] }>("starter-packs/people", {
        method: "POST",
        body: JSON.stringify({ accounts: batch }),
      });
      people.push(...(Array.isArray(result.data) ? result.data : []));
    } catch {
      missing.push(...batch);
    }
  }
  return { people, missing };
}

/** Public packs about the saved interests (or the ones given), from curators who asked to be found. */
export async function fetchPackSuggestions(interests: string[] = []) {
  const query = interests.length ? `?interests=${encodeURIComponent(interests.join(","))}` : "";
  const result = await apiRequest<{ packs: PackSuggestion[] }>(`onboarding/pack-suggestions${query}`);
  return Array.isArray(result.packs) ? result.packs : [];
}

export async function fetchOwnStarterPacks() {
  const result = await apiRequest<{ data: OwnStarterPack[] | null }>("starter-packs");
  return Array.isArray(result.data) ? result.data : [];
}

/** A short name for a feed generator from its at:// URI, until feed details can be read. */
export function feedLabel(uri: string) {
  const rkey = uri.split("/").pop() ?? uri;
  return rkey.replace(/[-_]+/g, " ").trim() || uri;
}

/** What adding someone to a pack did: joined, asked (they approve features by hand), already there, or refused. */
export type PackAddResult = "accepted" | "pending" | "already_member" | "refused";

/** Adds one person (actor URI or DID) to one of the account's own packs. */
export async function addToStarterPack(packId: string, actor: string): Promise<PackAddResult> {
  const result = await apiRequest<{ members?: { actorUri?: string; result?: string }[] }>(`starter-packs/${encodeURIComponent(packId)}/members`, {
    method: "POST",
    body: JSON.stringify({ actorUris: [actor] }),
  });
  const answer = Array.isArray(result?.members) ? result.members[0]?.result : undefined;
  return answer === "accepted" || answer === "pending" || answer === "already_member" ? answer : "refused";
}
