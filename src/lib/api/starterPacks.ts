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
  /** isMember: the account is in it, so it can leave. */
  viewer: { isCurator: boolean; isMember?: boolean };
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
  avatar?: string | null;
  banner?: string | null;
};

/** One of the signed-in account's own packs. */
export type OwnStarterPack = {
  id?: string;
  uri: string | null;
  curator?: string;
  name: string;
  description: string | null;
  avatar: string | null;
  banner?: string | null;
  topic?: string | null;
  language?: string | null;
  sensitive?: boolean;
  /** On the fediverse and on Bluesky for anyone; otherwise only here. */
  discoverable: boolean;
  feeds: string[];
  memberCount?: number;
  members?: OwnPackMember[];
};

/** pending: asked, not answered yet. rejected and revoked: they said no, or left. */
export type OwnPackMember = { actorUri: string; state: "accepted" | "pending" | "rejected" | "revoked" };

/** A pack the account is in or is asked to be in. One from elsewhere can come without its name. */
export type PackOfMine = { uri: string; curator: string; state: string; name?: string; avatar?: string | null; remote?: boolean };

/** Limits of the Pod provider, and so of every pack made here. */
export const PACK_NAME_MAX = 50;
export const PACK_DESCRIPTION_MAX = 300;
/** Whoever made it counts too. */
export const PACK_MEMBERS_MAX = 150;
export const PACK_FEEDS_MAX = 3;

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

/** Public starter packs, starter kits and collections of every network that have all these words, best first; adultLeftOut: packs for adults matched too and are hidden from this account. */
export async function searchStarterPacks(words: string): Promise<{ packs: PackSuggestion[]; adultLeftOut: boolean }> {
  const result = await apiRequest<{ packs: PackSuggestion[]; adultLeftOut?: boolean }>(`starter-packs/search?${new URLSearchParams({ q: words })}`);
  return { packs: Array.isArray(result.packs) ? result.packs : [], adultLeftOut: result.adultLeftOut === true };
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

/** What the editor holds. `avatar` and `banner` are addresses in the account's Pod. */
export type PackDraft = {
  name: string;
  description: string;
  avatar: string | null;
  banner: string | null;
  topic: string;
  language: string;
  sensitive: boolean;
  discoverable: boolean;
  feeds: string[];
  /** Actor URIs and DIDs, in the order they were added. */
  members: string[];
};

export const EMPTY_PACK: PackDraft = {
  name: "", description: "", avatar: null, banner: null, topic: "", language: "", sensitive: false, discoverable: true, feeds: [], members: [],
};

const inPack = (member: OwnPackMember) => member.state === "accepted" || member.state === "pending";

export function draftOf(pack: OwnStarterPack): PackDraft {
  return {
    name: pack.name,
    description: pack.description ?? "",
    avatar: pack.avatar,
    banner: pack.banner ?? null,
    topic: pack.topic ?? "",
    language: pack.language ?? "",
    sensitive: pack.sensitive === true,
    discoverable: pack.discoverable,
    feeds: pack.feeds,
    // Whoever made the pack is in it, but not as someone to add or take out.
    members: (pack.members ?? []).filter((member) => inPack(member) && member.actorUri !== pack.curator).map(({ actorUri }) => actorUri),
  };
}

const fieldsOf = (draft: PackDraft) => ({
  name: draft.name.trim(),
  description: draft.description.trim() || null,
  avatar: draft.avatar,
  banner: draft.banner,
  topic: draft.topic.trim() || null,
  language: draft.language || null,
  sensitive: draft.sensitive,
  discoverable: draft.discoverable,
  feeds: draft.feeds,
});

/** Only the fields that differ, so a change made elsewhere meanwhile stays. */
export function packChanges(before: PackDraft, after: PackDraft): Record<string, unknown> {
  const old = fieldsOf(before) as Record<string, unknown>;
  return Object.fromEntries(Object.entries(fieldsOf(after)).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(old[key])));
}

type MemberResult = { actorUri: string; result: string; reason?: string };
type PackAnswer = { data: OwnStarterPack; members?: MemberResult[]; warning?: unknown };

const packAt = (id: string) => `starter-packs/${encodeURIComponent(id)}`;
const batches = (ids: string[]) => Array.from({ length: Math.ceil(ids.length / PEOPLE_BATCH) }, (_, index) => ids.slice(index * PEOPLE_BATCH, (index + 1) * PEOPLE_BATCH));

/**
 * Creates the pack, or saves what changed in it: its details first, then who left it and who joins, 50 at a time.
 * `refused` are the people who could not be added, with the Pod's reason. When people can't all be saved, the pack as
 * it is by then comes back with `incomplete`, so that trying again goes on from there instead of making a second one.
 */
export async function saveStarterPack(pack: OwnStarterPack | null, draft: PackDraft): Promise<{ pack: OwnStarterPack; refused: MemberResult[]; incomplete: boolean }> {
  const refused: MemberResult[] = [];
  const note = (answer: PackAnswer) => {
    refused.push(...(answer.members ?? []).filter(({ result }) => result === "refused"));
    return answer.data;
  };
  let saved: OwnStarterPack;
  let add: string[];
  let remove: string[] = [];
  if (pack?.id) {
    const before = draftOf(pack);
    const changes = packChanges(before, draft);
    saved = Object.keys(changes).length
      ? (await apiRequest<PackAnswer>(packAt(pack.id), { method: "PATCH", body: JSON.stringify(changes) })).data
      : pack;
    add = draft.members.filter((id) => !before.members.includes(id));
    remove = before.members.filter((id) => !draft.members.includes(id));
  } else {
    const [first = [], ...rest] = batches(draft.members);
    saved = note(await apiRequest<PackAnswer>("starter-packs", {
      method: "POST",
      body: JSON.stringify({ ...fieldsOf(draft), ...(first.length ? { members: first } : {}) }),
    }));
    add = rest.flat();
  }
  try {
    for (const [method, ids] of [["DELETE", remove], ["POST", add]] as const) {
      for (const actorUris of batches(ids)) {
        saved = note(await apiRequest<PackAnswer>(`${packAt(saved.id!)}/members`, { method, body: JSON.stringify({ actorUris }) }));
      }
    }
  } catch {
    return { pack: saved, refused, incomplete: true };
  }
  return { pack: saved, refused, incomplete: false };
}

export async function deleteStarterPack(id: string) {
  await apiRequest(packAt(id), { method: "DELETE" });
}

/** Puts a picture into the account's Pod; the answer is its address there, for the pack. */
export async function uploadPackPicture(file: File): Promise<string> {
  const form = new FormData();
  form.set("file", file, file.name || "picture");
  return (await apiRequest<{ url: string }>("starter-packs/images", { method: "POST", body: form })).url;
}

/** The packs the account is in, and those that wait for its answer. */
export async function fetchPacksWithMe(): Promise<PackOfMine[]> {
  const lists = await Promise.all(["starter-packs/requests", "starter-packs/featuring-me"].map((path) => apiRequest<{ data: PackOfMine[] | null }>(path)));
  const byUri = new Map(lists.flatMap(({ data }) => data ?? []).map((pack) => [pack.uri, pack]));
  return [...byUri.values()].filter(({ state }) => state === "accepted" || state === "pending");
}

export async function answerPackRequest(packUri: string, answer: "accept" | "decline") {
  await apiRequest(`starter-packs/requests/${answer}`, { method: "POST", body: JSON.stringify({ packUri }) });
}

/** Leaves someone's pack. On Bluesky that is a public note in the account's repository, which `undo` takes back. */
export async function leaveStarterPack(packUri: string, undo = false) {
  await apiRequest("starter-packs/remove-me", { method: "POST", body: JSON.stringify({ packUri, ...(undo ? { undo } : {}) }) });
}

export async function fetchPackApproval(): Promise<boolean> {
  return (await apiRequest<{ data: { approval: string } }>("starter-packs/settings")).data.approval === "manual";
}

/** Whether the account is asked before it joins someone's pack. */
export async function setPackApproval(ask: boolean) {
  await apiRequest("starter-packs/settings", { method: "PUT", body: JSON.stringify({ approval: ask ? "manual" : "automatic" }) });
}

/** The page others can open: Bluesky's own for a Bluesky pack, Paper's for any other. */
export function packShareUrl(uri: string): string {
  const [, did, key] = /^at:\/\/(did:[^/]+)\/app\.bsky\.graph\.starterpack\/([^/]+)$/.exec(uri) ?? [];
  return did && key ? `https://bsky.app/starter-pack/${did}/${key}` : `${window.location.origin}/starter-packs/?${new URLSearchParams({ uri })}`;
}

const PACK_PAGES = [/^\/starter-kits\/[\w-]{4,64}\/[^/]+\/?$/, /^\/kits\/\d{15,24}\/?$/, /^\/collections\/\d{15,24}\/?$/];

/**
 * The pack a link in a post is to, by its address: a Bluesky starter pack, a Loops or Pixelfed starter kit, a Mastodon
 * collection, or Paper's own link to a pack. Null for any other link.
 */
export function packOfLink(href: string | null | undefined): string | null {
  const address = linkedPack(href);
  if (!address || !href || address !== href.trim()) return address;
  if (address.startsWith("at://")) return address;
  const { hostname, pathname } = new URL(address);
  const known = hostname === "bsky.app" ? /^\/starter-pack\/[^/]+\/[^/]+\/?$/.test(pathname)
    : hostname === "go.bsky.app" ? /^\/[\w-]+\/?$/.test(pathname)
    : PACK_PAGES.some((page) => page.test(pathname));
  return known ? address : null;
}

/** A pack address that may be opened from a link: an at:// starter pack, or an https collection or web page of a pack. */
export function linkedPack(value: unknown): string | null {
  const address = typeof value === "string" ? value.trim() : "";
  if (!address || address.length > 2048) return null;
  if (/^at:\/\/did:[a-z]+:[A-Za-z0-9._:%-]+\/app\.bsky\.graph\.starterpack\/[A-Za-z0-9._:~-]+$/.test(address)) return address;
  try {
    const url = new URL(address);
    // Paper's own link to a pack names the pack it opens.
    if (url.origin === window.location.origin && url.pathname.startsWith("/starter-packs")) return linkedPack(url.searchParams.get("uri"));
    return url.protocol === "https:" ? address : null;
  } catch {
    return null;
  }
}
