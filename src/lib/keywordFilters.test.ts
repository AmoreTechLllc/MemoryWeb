import { beforeEach, expect, it, vi } from "vitest";
import type { KeywordFilter, KeywordFilterAction } from "./keywordFilters";

const kept = vi.hoisted(() => ({ filters: [] as unknown[] }));
vi.mock("./api/keywordFilterSync", () => ({ readKeywordFilters: () => kept.filters }));
const { dropsPost, matchedKeywordFilter, notificationFilterOf } = await import("./keywordFilters");

const filter = (word: string, action: KeywordFilterAction, over: Partial<KeywordFilter> = {}): KeywordFilter =>
  ({ id: `${word}:${action}`, word, group: "", action, reach: 0, scope: "Text and tags", expires: "Never", paused: false, whole: true, contexts: ["Home feed", "Notifications"], ...over });
const post = { text: "The election and the harbour" };
const use = (...filters: KeywordFilter[]) => { kept.filters = filters; };
beforeEach(() => use());

it("hides a post both a hide and a warn filter match, whichever comes first", () => {
  const warn = filter("harbour", "warn");
  const drop = filter("election", "drop");
  for (const order of [[warn, drop], [drop, warn]]) {
    use(...order);
    expect(matchedKeywordFilter(post, "Home feed")?.action).toBe("drop");
    expect(dropsPost(post, "Home feed")).toBe(true);
    expect(notificationFilterOf(post.text)).toMatchObject({ hide: true });
  }
});

it("only warns for a warn filter, and prefers it to blur, dim and tag", () => {
  use(filter("harbour", "tag"), filter("harbour", "dim"), filter("harbour", "blur"), filter("harbour", "warn"));
  expect(matchedKeywordFilter(post, "Home feed")?.action).toBe("warn");
  expect(dropsPost(post, "Home feed")).toBe(false);
  expect(notificationFilterOf(post.text)).toMatchObject({ hide: false, title: "harbour" });
});

it("leaves a hide filter out where it is paused, ended or meant for another place", () => {
  const warn = filter("harbour", "warn");
  for (const over of [{ paused: true }, { expiresAt: 1 }, { contexts: ["Messages"] }]) {
    use(warn, filter("election", "drop", over));
    expect(matchedKeywordFilter(post, "Home feed")?.action).toBe("warn");
  }
});

it("matches a warning and an article's title and summary, as Memory does", () => {
  use(filter("election", "drop"));
  expect(dropsPost({ text: "Read this", cw: "Election" }, "Home feed")).toBe(true);
  const linkCard = { url: "https://a.example", domain: "a.example", title: "News", description: "On the election" };
  expect(dropsPost({ text: "Read this", linkCard }, "Home feed")).toBe(true);
  expect(dropsPost({ text: "Read this" }, "Home feed")).toBe(false);
});
