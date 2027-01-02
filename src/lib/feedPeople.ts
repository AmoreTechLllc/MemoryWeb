import { t } from "@lingui/core/macro";
import type { FeedPerson } from "./api/ownFeeds";
import type { Post } from "./api/types";
import { plain } from "./feedPreview";
import { entryKey, type FeedEntry, type SourceEntry, type WordEntry } from "./feedRules";
import { HASHTAG } from "./trendStory";

export const SOURCE_ICON = { list: "list-bullets", pack: "users-three", community: "chat-teardrop-dots" } as const;
/** What one without a name is called. */
export const sourceKind = (type: SourceEntry["type"]) => (type === "list" ? t`A list` : type === "pack" ? t`A starter pack` : t`A community`);

export type People = ReadonlyMap<string, FeedPerson>;

/** What an entry is called on screen: an account by its name, once that is known. */
export const entryLabel = (entry: FeedEntry, people: People): string =>
  entry.type === "word" ? entry.value : entry.type !== "account" ? entry.name ?? sourceKind(entry.type) : people.get(entry.value)?.name ?? (entry.handle ? `@${entry.handle.replace(/^@/, "")}` : entry.value);

/** Who is in a feed: the accounts put in it, then who wrote its posts, each once. */
export function peopleIn(include: readonly FeedEntry[], people: People, posts: readonly Post[]): (FeedPerson & { id: string })[] {
  const found = new Map<string, FeedPerson & { id: string }>();
  for (const entry of include) {
    if (entry.type === "account") found.set(entry.value, { id: entry.value, name: entryLabel(entry, people), handle: people.get(entry.value)?.handle ?? entry.handle ?? null, avatarUrl: people.get(entry.value)?.avatarUrl ?? null });
  }
  for (const { author, moderation, authorModeration } of posts) {
    // Not the picture of someone whose posts come with a cover.
    if (plain(moderation) && plain(authorModeration) && author.id && !found.has(author.id)) found.set(author.id, { id: author.id, name: author.name, handle: author.handle.replace(/^@/, "") || null, avatarUrl: author.avatar ?? null });
  }
  return [...found.values()];
}

/** At most this many of a post's hashtags are offered, so that a post full of them doesn't fill the card. */
const TAGS_MAX = 5;

/** The hashtags someone put in a post, each once, as they wrote them. */
export function tagsOf(post: Post): WordEntry[] {
  const found = new Map<string, WordEntry>();
  for (const [, value] of post.text.matchAll(HASHTAG)) {
    const entry: WordEntry = { type: "word", value };
    if (/\p{L}/u.test(value) && !found.has(entryKey(entry))) found.set(entryKey(entry), entry);
  }
  return [...found.values()].slice(0, TAGS_MAX);
}
