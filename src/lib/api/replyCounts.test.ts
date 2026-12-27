import { expect, it } from "vitest";
import { toPost } from "./feed";

const replies = (over: object) => toPost({ source: "activitypub", objectUri: "https://a.example/2", content: "Hi", ...over })?.replies;

it("shows a reply's own answers, never its whole thread's", () => {
  expect(replies({ replyParentUri: "https://a.example/1", threadReplyCount: 9, replyCount: 2 })).toBe(2);
  expect(replies({ replyParentUri: "https://a.example/1", threadReplyCount: 9, replyCount: 0 })).toBe(0);
  // An older Memory gives no count of its own for a reply.
  expect(replies({ replyParentUri: "https://a.example/1", threadReplyCount: 9 })).toBe(0);
  expect(replies({ threadReplyCount: 9 })).toBe(9);
  expect(replies({ threadReplyCount: 9, replyCount: 9 })).toBe(9);
});
