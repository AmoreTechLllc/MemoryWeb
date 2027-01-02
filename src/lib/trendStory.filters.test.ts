import { expect, it, vi } from "vitest";
import type { KeywordFilter } from "./keywordFilters";
import type { Post } from "./api/types";

const kept = vi.hoisted(() => ({ filters: [] as unknown[] }));
vi.mock("./api/keywordFilterSync", () => ({ readKeywordFilters: () => kept.filters }));
const { matchedKeywordFilter } = await import("./keywordFilters");
const { isOpen } = await import("./trendStory");

it("goes by the filters of the place the post is shown in", () => {
  const post = { id: "1", text: "The finale", author: { name: "Ann", handle: "ann" } } as unknown as Post;
  kept.filters = [{ id: "f", word: "finale", action: "warn", contexts: ["Subscribed feeds"], terms: [], scope: "Text and tags", expires: "Never", paused: false } as unknown as KeywordFilter];
  expect(matchedKeywordFilter(post, "Subscribed feeds")).toBeTruthy();
  expect(isOpen(post, "Subscribed feeds")).toBe(false);
  expect(isOpen(post)).toBe(true);
});
