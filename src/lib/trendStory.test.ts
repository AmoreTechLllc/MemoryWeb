import { expect, test } from "vitest";
import type { Post } from "./api/types";
import { posters, relatedTags } from "./trendStory";

let id = 0;
const post = (who: string, text: string, more: Partial<Post> = {}): Post => ({
  id: String(++id), kind: "text", author: { id: who, name: who, handle: `@${who}` }, when: "1h", text, thread: [], reactions: [], replies: 0, ...more,
} as Post);

test("related tags are those most people use with it, once each, without its own", () => {
  const posts = [
    post("ana", "Cold! #Dungeness #SeaSwimming #seaswimming #2026"),
    post("ben", "#dungeness #RNLI at the pier, see example.org/#Top"),
    post("cy", "#rnli #SeaSwimming"),
    post("cy", "#rnli again"),
  ];
  expect(relatedTags(posts, "dungeness")).toEqual(["SeaSwimming", "RNLI"]);
});

test("who posts most comes first, then whose posts drew most, and posts behind a warning don't count", () => {
  const posts = [post("ana", "one"), post("ben", "one", { replies: 4 }), post("cy", "one"), post("cy", "two"), post("dee", "hidden", { cw: "Injury" }),
    // A label blurs this person's picture everywhere else.
    post("eve", "one", { authorModeration: { action: "blur-media" } } as never), post("eve", "two", { authorModeration: { action: "blur-media" } } as never)];
  expect(posters(posts).map(({ author, posts: many }) => [author.id, many])).toEqual([["cy", 2], ["ben", 1], ["ana", 1]]);
});
