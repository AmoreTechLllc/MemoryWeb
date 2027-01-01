import { beforeEach, expect, test, vi } from "vitest";
import type { ExplorePerson, ExploreTrend } from "./api/explore";
import type { CustomFeed } from "./api/feeds";
import type { PackSuggestion } from "./api/starterPacks";
import { allowedExplore, allowedPacks, allowedPeople, allowedTrends } from "./recommended";

const filters = vi.hoisted(() => ({ list: [] as unknown[] }));
vi.mock("./api/keywordFilterSync", () => ({ readKeywordFilters: () => filters.list }));
const filter = (extra: Record<string, unknown> = {}) => ({ id: "f", word: "crypto", group: "", action: "drop", reach: 0, scope: "Text and tags", expires: "Never", paused: false, whole: true, contexts: ["Discover"], ...extra });
beforeEach(() => { filters.list = [filter()]; });

const trend = (name: string, tag: string | null) => ({ name, tag }) as ExploreTrend;
const person = (name: string, note: string | null) => ({ name, handle: `@${name}`, note }) as ExplorePerson;
const pack = (name: string, tags: string[]) => ({ name, description: null, tags }) as unknown as PackSuggestion;
const feed = (name: string, description: string | null = null) => ({ name, description }) as CustomFeed;

test("topics, people, packs and feeds the reader filters are not recommended", () => {
  expect(allowedTrends([trend("#Crypto", "crypto"), trend("Crypto crash", null), trend("#birds", "birds")]).map(({ name }) => name)).toEqual(["#birds"]);
  expect(allowedPeople([person("ana", "All about crypto"), person("ben", "Birds"), person("cy", null)]).map(({ name }) => name)).toEqual(["ben", "cy"]);
  expect(allowedPacks([pack("Coins", ["crypto"]), pack("Birds", ["birds"])]).map(({ name }) => name)).toEqual(["Birds"]);
  const feeds = [feed("Crypto news"), feed("Coins", "crypto all day"), feed("Birds")];
  const found = allowedExplore({ popular: feeds, trending: [], forYou: feeds, fromFollows: [], paper: [], surf: [], categories: [{ category: "tech", feeds: feeds.slice(0, 2) }, { category: "nature", feeds }] });
  expect([found.popular, found.forYou, found.categories.flatMap((subject) => subject.feeds)].map((list) => list.map(({ name }) => name))).toEqual([["Birds"], ["Birds"], ["Birds"]]);
  expect(found.categories.map(({ category }) => category)).toEqual(["nature"]);
});

test("a filter that only warns, or for hashtags only, counts; one that is paused or for another place doesn't", () => {
  const trends = [trend("Crypto", "crypto")];
  for (const extra of [{ action: "warn" }, { scope: "Tags only" }]) {
    filters.list = [filter(extra)];
    expect(allowedTrends(trends)).toEqual([]);
  }
  for (const extra of [{ paused: true }, { contexts: ["Home feed"] }]) {
    filters.list = [filter(extra)];
    expect(allowedTrends(trends)).toEqual(trends);
  }
});
