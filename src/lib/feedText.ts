import type { CustomFeed, FeedsExplore } from "./api/feeds";

const compact = new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 });
const people = (count: number) => `${compact.format(count)} ${count === 1 ? "person" : "people"}`;

/** Who made a feed: their name, or their handle. */
export const feedMaker = (feed: CustomFeed) => feed.creator.name ?? (feed.creator.handle ? `@${feed.creator.handle}` : "Unknown maker");
/** Their handle, when their name is shown beside it and says something else. */
export const feedMakerHandle = ({ creator: { name, handle } }: CustomFeed) => (name && handle && name.replace(/^@/, "") !== handle ? `@${handle}` : null);
export const feedReach = (feed: CustomFeed) => `${compact.format(feed.likes)} ${feed.likes === 1 ? "like" : "likes"}`;
/** For a trending feed: how many people took to it today. */
export const feedRise = (feed: CustomFeed) => (feed.likesToday === null ? feedReach(feed) : `Liked by ${people(feed.likesToday)} today`);

const MOST_FEATURED = 8;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The feeds shown large. Not the most liked ones, which are always the same few: those made with Paper first, then
 * one from each subject, a different one of its best three each day. Only feeds that say what they are and have a
 * picture, and none that needs to know who reads.
 */
export function featuredFeeds(feeds: Pick<FeedsExplore, "paper" | "categories">, now = Date.now()): CustomFeed[] {
  const day = Math.floor(now / DAY_MS);
  const presentable = (feed: CustomFeed) => Boolean(feed.avatarUrl && feed.description) && !feed.personal;
  const subjects = feeds.categories.flatMap(({ feeds: inCategory }) => {
    const best = inCategory.filter(presentable).slice(0, 3);
    return best.length ? [best[day % best.length]!] : [];
  });
  // Another subject comes first each day too.
  const start = subjects.length ? day % subjects.length : 0;
  const picked = new Map([...feeds.paper.filter(presentable).slice(0, 3), ...subjects.slice(start), ...subjects.slice(0, start)].map((feed) => [feed.uri, feed]));
  return [...picked.values()].slice(0, MOST_FEATURED);
}
