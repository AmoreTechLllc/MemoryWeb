import { isHttpUrl } from "../sanitizeHtml";
import { matchedKeywordFilter } from "../keywordFilters";
import { siteOf } from "../coverage";
import { apiRequest } from "./client";
import { type Coverage, coverageFrom } from "./explore";
import { pageAuthorsOf } from "./pageAuthors";
import type { PageAuthor } from "./types";

// The people, places and other things that trending pages name, as far as Memory is sure who or what is meant.

export type EntityKind = "person" | "place" | "organization" | "work" | "event";
export type EntityName = { id: string; name: string; description: string | null; kind: EntityKind; picture: string | null };
export type EntityOverview = EntityName & {
  /** A large picture, and its page on Wikimedia Commons with its author and licence. */
  photo: { url: string; page: string } | null;
  /** The first paragraph of the article at `wikipedia`, as written there (CC BY-SA 4.0), so never without that link. */
  intro: string | null;
  wikipedia: string | null;
};
export type EntityStory = Coverage & { coverage: Coverage[] };
export type EntityNews = { stories: EntityStory[]; others: EntityName[] };
export type TrendNews = EntityNews & { about: EntityOverview | null };
export type EntityDetail = EntityNews & { about: EntityOverview; account: PageAuthor | null };

const ID = /^Q[1-9]\d{0,14}$/;
const KINDS: ReadonlySet<unknown> = new Set<EntityKind>(["person", "place", "organization", "work", "event"]);
type Raw = Record<string, unknown>;
const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);

function nameOf(value: unknown): EntityName | null {
  const raw = (value ?? {}) as Raw;
  const name = text(raw.name);
  if (typeof raw.id !== "string" || !ID.test(raw.id) || !name || !KINDS.has(raw.kind)) return null;
  return { id: raw.id, name, description: text(raw.description), kind: raw.kind as EntityKind, picture: isHttpUrl(raw.picture) ? raw.picture : null };
}

/** The names in an answer, each once. */
export function namesFrom(value: unknown): EntityName[] {
  const seen = new Set<string>();
  return (Array.isArray(value) ? value : []).map(nameOf).filter((name): name is EntityName => name !== null && !seen.has(name.id) && Boolean(seen.add(name.id)));
}

function overviewOf(value: unknown): EntityOverview | null {
  const name = nameOf(value);
  if (!name) return null;
  const { photo, intro, wikipedia } = value as { photo?: Raw | null; intro?: unknown; wikipedia?: unknown };
  const article = isHttpUrl(wikipedia) && /^https:\/\/[a-z]+\.wikipedia\.org\//.test(wikipedia) ? wikipedia : null;
  return {
    ...name,
    photo: isHttpUrl(photo?.url) && isHttpUrl(photo?.page) ? { url: photo.url, page: photo.page } : null,
    intro: article && text(intro),
    wikipedia: article,
  };
}

const newsOf = (value: Raw): EntityNews => ({
  stories: coverageFrom(value.stories).map((story) => ({ ...story, coverage: coverageFrom((story as Partial<EntityStory>).coverage) })),
  others: namesFrom(value.others),
});

export async function fetchTrendNews(name: string): Promise<TrendNews> {
  const { data } = await apiRequest<{ data?: Raw }>(`explore/trend?${new URLSearchParams({ name })}`);
  return { about: overviewOf(data?.about), ...newsOf(data ?? {}) };
}

export async function fetchEntity(id: string): Promise<EntityDetail> {
  const { data } = await apiRequest<{ data?: Raw }>(`explore/entity?${new URLSearchParams({ id })}`);
  const about = overviewOf(data);
  if (!about) throw new Error("The answer has no such entity");
  return { about, ...newsOf(data ?? {}), account: pageAuthorsOf([data?.account])?.[0] ?? null };
}

/** Who an account is, where Wikidata or Wikipedia and the account itself agree on it; `stories` lately named them. */
export type KnownAs = { about: EntityOverview; stories: number };
export async function fetchKnownAs(account: string): Promise<KnownAs | null> {
  const { data } = await apiRequest<{ data?: Raw | null }>(`accounts/known-as?${new URLSearchParams({ id: account })}`);
  const about = overviewOf(data);
  return about && { about, stories: typeof data?.stories === "number" && data.stories > 0 ? Math.trunc(data.stories) : 0 };
}

export const entityLoads = {
  knownAs: (account: string) => ({ key: `known-as:${account}`, load: () => fetchKnownAs(account) }),
  trend: (trend: string) => {
    const name = trend.replace(/^[#＃]/, "");
    return { key: `trend-news:${name.toLocaleLowerCase()}`, load: () => fetchTrendNews(name) };
  },
  entity: (id: string) => ({ key: `entity:${id}`, load: () => fetchEntity(id) }),
};

export const entityPath = (id: string) => `/about/?${new URLSearchParams({ id })}`;
/** `words`: a search as it was typed, which also finds posts that write the hashtag as words. */
export const trendPath = (name: string, tag: string, words?: string) => `/trend/?${new URLSearchParams({ name, tag, ...(words ? { words } : {}) })}`;
export const isEntityId = (value: unknown): value is string => typeof value === "string" && ID.test(value);

const FILTERED_AS = "Discover";
const allowed = (item: { text: string; linkCard?: { url: string; domain: string; title: string; description?: string } }) => !matchedKeywordFilter(item, FILTERED_AS);
/** Names have no post around them to put behind a warning, so any of the reader's filters leaves them out. */
export const shownNames = <T extends EntityName>(names: T[]): T[] => names.filter(({ name, description }) => allowed({ text: `${name} ${description ?? ""}` }));
/** A paragraph with a word the reader filters out is left out; the rest of the overview stays. */
export const withAllowedIntro = (about: EntityOverview): EntityOverview => (about.intro && !allowed({ text: about.intro }) ? { ...about, intro: null } : about);
export const shownStories = (stories: EntityStory[]): EntityStory[] =>
  stories.filter(({ url, title, description }) => allowed({ text: "", linkCard: { url, domain: siteOf(url), title, description: description ?? undefined } }));

/** What is known about a trend, without what the reader filters out; null when that is nothing. */
export function shownNews(news: TrendNews | null): TrendNews | null {
  if (!news) return null;
  const [about = null] = shownNames(news.about ? [withAllowedIntro(news.about)] : []);
  const stories = shownStories(news.stories);
  return about || stories.length ? { about, stories, others: shownNames(news.others) } : null;
}
