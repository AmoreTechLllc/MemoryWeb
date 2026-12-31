import { t } from "@lingui/core/macro";
import type { FeedPerson } from "./api/ownFeeds";
import type { Post } from "./api/types";
import type { FeedEntry } from "./feedRules";

export const SOURCE_ICON = { list: "list-bullets", pack: "users-three" } as const;

export type People = ReadonlyMap<string, FeedPerson>;

/** What an entry is called on screen: an account by its name, once that is known. */
export const entryLabel = (entry: FeedEntry, people: People): string =>
  entry.type === "word" ? entry.value : entry.type !== "account" ? entry.name ?? (entry.type === "list" ? t`A list` : t`A starter pack`) : people.get(entry.value)?.name ?? (entry.handle ? `@${entry.handle.replace(/^@/, "")}` : entry.value);

/** Who is in a feed: the accounts put in it, then who wrote its posts, each once. */
export function peopleIn(include: readonly FeedEntry[], people: People, posts: readonly Post[]): (FeedPerson & { id: string })[] {
  const found = new Map<string, FeedPerson & { id: string }>();
  for (const entry of include) {
    if (entry.type === "account") found.set(entry.value, { id: entry.value, name: entryLabel(entry, people), handle: people.get(entry.value)?.handle ?? entry.handle ?? null, avatarUrl: people.get(entry.value)?.avatarUrl ?? null });
  }
  for (const { author, moderation } of posts) {
    // Not the picture of someone whose posts come with a cover.
    if (!moderation && author.id && !found.has(author.id)) found.set(author.id, { id: author.id, name: author.name, handle: author.handle.replace(/^@/, "") || null, avatarUrl: author.avatar ?? null });
  }
  return [...found.values()];
}
