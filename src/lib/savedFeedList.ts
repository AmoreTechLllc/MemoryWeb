import { savedFeedType, type SavedFeed } from "./api/savedFeeds";

/** What a change does to one saved feed: on Home, saved but not on Home, or no longer saved. */
export type FeedPlace = "home" | "saved" | "none";

export const placeOf = (items: SavedFeed[], uri: string): FeedPlace => {
  const item = items.find(({ value }) => value === uri);
  return item ? (item.pinned ? "home" : "saved") : "none";
};

/** The list with one feed moved: it keeps its position, and a feed new to the list goes last. */
export function withPlace(items: SavedFeed[], uri: string, place: FeedPlace): SavedFeed[] {
  if (place === "none") return items.filter(({ value }) => value !== uri);
  const pinned = place === "home";
  if (items.some(({ value }) => value === uri)) return items.map((item) => (item.value === uri ? { ...item, pinned } : item));
  const type = savedFeedType(uri);
  return type ? [...items, { id: uri, type, value: uri, pinned }] : items;
}
