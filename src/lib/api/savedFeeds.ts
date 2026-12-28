import { t } from "@lingui/core/macro";
import { apiRequest } from "./client";

/** One saved feed, kept the way Bluesky keeps it: a feed generator, a list, or the Following timeline. */
export type SavedFeed = { id: string; type: "feed" | "list" | "timeline"; value: string; pinned: boolean };

/** The type of a feed that can be saved, or null when it can't (only Bluesky feeds and lists can, for now). */
export function savedFeedType(uri: string): SavedFeed["type"] | null {
  if (uri === "following") return "timeline";
  const match = /^at:\/\/did:[a-z]+:[A-Za-z0-9._:%-]+\/([a-z.]+)\/[A-Za-z0-9._:~-]+$/.exec(uri);
  if (match?.[1] === "app.bsky.feed.generator") return "feed";
  if (match?.[1] === "app.bsky.graph.list") return "list";
  return null;
}

/** The account's saved and pinned feeds, in order: the same list a Bluesky app signed in to its Pod shows. */
export async function fetchSavedFeeds() {
  const result = await apiRequest<{ data: { items: SavedFeed[] } }>("feeds/saved");
  return Array.isArray(result.data?.items) ? result.data.items : [];
}

/** Saves one feed, on Home (pinned) or only followed, or forgets it; answers the whole list. */
export async function setFeedPlace(uri: string, place: "home" | "saved" | "none") {
  const type = savedFeedType(uri);
  if (!type) throw new Error(t`This feed can't be pinned.`);
  const result = await apiRequest<{ data: { items: SavedFeed[] } }>("feeds/saved", {
    method: "POST",
    body: JSON.stringify({ type, value: uri, ...(place === "none" ? { remove: true } : { pinned: place === "home" }) }),
  });
  return Array.isArray(result.data?.items) ? result.data.items : [];
}
