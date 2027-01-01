import { describe, expect, it } from "vitest";
import type { SavedFeed } from "./api/savedFeeds";
import { placeOf, withPlace } from "./savedFeedList";

const uri = (name: string) => `at://did:plc:abc/app.bsky.feed.generator/${name}`;
const items: SavedFeed[] = [
  { id: "1", type: "timeline", value: "following", pinned: true },
  { id: "2", type: "feed", value: uri("art"), pinned: true },
  { id: "3", type: "feed", value: uri("birds"), pinned: false },
];

describe("saved feeds", () => {
  it("tells a feed on Home from one that is only followed", () => {
    expect([uri("art"), uri("birds"), uri("science")].map((value) => placeOf(items, value))).toEqual(["home", "saved", "none"]);
  });

  it("puts a followed feed on Home and takes it off without unfollowing it or moving it", () => {
    const on = withPlace(items, uri("birds"), "home");
    expect(on.map(({ value, pinned }) => [value, pinned])).toEqual([["following", true], [uri("art"), true], [uri("birds"), true]]);
    expect(withPlace(on, uri("birds"), "saved")).toEqual(items);
  });

  it("adds a newly followed feed last", () => {
    expect(withPlace(items, uri("science"), "home").at(-1)).toMatchObject({ type: "feed", value: uri("science"), pinned: true });
  });

  it("forgets an unfollowed feed", () => {
    expect(withPlace(items, uri("art"), "none").map(({ id }) => id)).toEqual(["1", "3"]);
  });

  it("leaves the list alone for what can't be saved", () => {
    expect(withPlace(items, "https://example.com/feed", "home")).toBe(items);
  });
});
