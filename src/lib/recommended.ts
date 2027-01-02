import type { ExplorePerson, ExploreTrend } from "./api/explore";
import type { CustomFeed, FeedsExplore } from "./api/feeds";
import type { PackSuggestion } from "./api/starterPacks";
import { matchedKeywordFilter } from "./keywordFilters";

// What Paper recommends without a post: Memory has left out what the account blocks, mutes or hides by label. Word
// filters may be known to this device alone, so they are applied here. None of these has a post around it to put
// behind a warning, so any of the reader's filters leaves it out, as with trending links.

const allowed = (...words: (string | null | undefined)[]) => !matchedKeywordFilter({ text: words.filter(Boolean).join("\n") }, "Discover");
const tagged = (tags: readonly string[]) => tags.map((tag) => `#${tag.replace(/^#/, "")}`).join(" ");

/** A topic counts as its hashtag too, for a filter on tags only. */
export const allowedTrends = (trends: ExploreTrend[]): ExploreTrend[] => trends.filter(({ name, tag }) => allowed(name, tag && tagged([tag])));
export const allowedPeople = (people: ExplorePerson[]): ExplorePerson[] => people.filter(({ name, handle, note }) => allowed(name, handle, note));
export const allowedPacks = (packs: PackSuggestion[]): PackSuggestion[] => packs.filter(({ name, description, tags }) => allowed(name, description, tagged(tags)));
export const allowedFeeds = (feeds: CustomFeed[]): CustomFeed[] => feeds.filter(({ name, description }) => allowed(name, description));

/** Every list of feeds to explore, and no subject left without any. */
export function allowedExplore(found: FeedsExplore): FeedsExplore {
  const { categories, ...lists } = found;
  return {
    ...Object.fromEntries(Object.entries(lists).map(([list, feeds]) => [list, allowedFeeds(feeds)])) as typeof lists,
    categories: categories.map((subject) => ({ ...subject, feeds: allowedFeeds(subject.feeds) })).filter(({ feeds }) => feeds.length > 0),
  };
}
