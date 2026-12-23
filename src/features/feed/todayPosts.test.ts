import { beforeEach, expect, test, vi } from "vitest";
import { toPost } from "../../lib/api/feed";
import type { Post } from "../../lib/api/types";
import { todayPosts } from "./todayPosts";

const filters = vi.hoisted(() => ({ list: [] as unknown[] }));
vi.mock("../../lib/api/keywordFilterSync", () => ({ readKeywordFilters: () => filters.list }));

const NOW = Date.parse("2026-12-23T21:00:00Z");
beforeEach(() => { filters.list = []; });

function live(id: string, extra: Record<string, unknown> = {}): Post {
  const post = toPost({ source: "atproto", atUri: `at://did:plc:a/app.bsky.feed.post/${id}`, authorWebId: "did:plc:a", authorName: "a.example", content: `Post ${id}`, createdAt: "2026-12-23T20:00:00Z", ...extra });
  if (!post) throw new Error("not a post");
  return post;
}
const texts = (posts: Post[]) => todayPosts(posts, NOW).map((post) => post.text);

test("keeps the last 24 hours, in order, five at most", () => {
  const recent = ["1", "2", "3", "4", "5", "6"].map((id) => live(id));
  expect(texts([live("old", { createdAt: "2026-12-22T20:59:00Z" }), live("undated", { createdAt: null }), ...recent])).toEqual(["Post 1", "Post 2", "Post 3", "Post 4", "Post 5"]);
});

test("leaves out posts that need a warning, a veil or a cover", () => {
  const moderation = (action: string, kind = "label") => ({ action, reasons: [{ kind, action, label: "x", labeler: "did:plc:l" }] });
  expect(texts([
    live("cw", { summary: "Spoilers" }),
    live("sensitive", { media: [{ type: "image", url: "https://a.example/1.png" }], moderationWarning: { message: "Adult" } }),
    live("spoiler", { content: "It was ||Marguerite||" }),
    live("covered", { moderation: moderation("cover") }),
    live("blurred", { moderation: moderation("blur-media") }),
    live("author", { authorModeration: moderation("blur-media", "account-label") }),
    live("keyword", { moderation: moderation("cover", "keyword-filter") }),
    live("fine"),
  ])).toEqual(["Post fine"]);
});

test("leaves out keyword-filtered posts, but not ones the filter only tags", () => {
  const filter = { id: "1", word: "crypto", group: "", action: "warn", reach: 0, scope: "Text and tags", expires: "Never", paused: false, whole: true, contexts: ["Home feed"] };
  const list = [live("1", { content: "crypto news" }), live("2")];
  filters.list = [filter];
  expect(texts(list)).toEqual(["Post 2"]);
  filters.list = [{ ...filter, action: "tag" }];
  expect(texts(list)).toEqual(["crypto news", "Post 2"]);
});

test("leaves out posts with nothing to show", () => {
  expect(texts([live("empty", { content: "" }), live("1")])).toEqual(["Post 1"]);
});
