import { apiRequest } from "./client";

/** Someone the Explore page lists, on the fediverse or on Bluesky's network, without those the account blocks or mutes. */
export type ExplorePerson = {
  /** What follows them and opens their profile: the actor URI, or the DID. */
  id: string;
  protocol: "ap" | "at";
  actorUri: string | null;
  did: string | null;
  handle: string | null;
  name: string | null;
  avatarUrl: string | null;
  note: string | null;
  following: boolean;
};

export type ExploreTrend = {
  name: string;
  /** The hashtag without #; null for a topic that is not one. */
  tag: string | null;
  /** Different people posting it in the last day, as Paper's relays see it. */
  people: number | null;
  posts: number | null;
  networks: ("ap" | "at")[];
  /** relays: counted from every relay Paper reads. bluesky: Bluesky's own trends. */
  source: "relays" | "bluesky";
};

const list = <T,>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : []);

/** `partial` is true when one of the networks didn't answer in time. */
export async function searchPeople(q: string, signal?: AbortSignal): Promise<{ people: ExplorePerson[]; partial: boolean }> {
  const result = await apiRequest<{ data?: ExplorePerson[]; partial?: boolean }>(`explore/people?${new URLSearchParams({ q })}`, { signal });
  return { people: list<ExplorePerson>(result.data), partial: result.partial === true };
}

export async function fetchTrends(signal?: AbortSignal): Promise<ExploreTrend[]> {
  return list<ExploreTrend>((await apiRequest<{ data?: ExploreTrend[] }>("explore/trending?limit=10", { signal })).data);
}

export async function fetchSuggestedPeople(signal?: AbortSignal): Promise<ExplorePerson[]> {
  return list<ExplorePerson>((await apiRequest<{ data?: ExplorePerson[] }>("explore/suggested", { signal })).data);
}
