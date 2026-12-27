import { describe, expect, it } from "vitest";
import { lookPath, postLook } from "./quickLook";
import type { Post } from "./api/types";

const post = (live?: string) => ({ id: "p1", ...(live && { live: { uri: live } }) }) as Post;

describe("where a quick look opens in full", () => {
  it("opens a live post by its address and a sample one by its id", () => {
    expect(lookPath(postLook(post("at://did:plc:a/app.bsky.feed.post/1")) as never)).toBe("/thread/?uri=at%3A%2F%2Fdid%3Aplc%3Aa%2Fapp.bsky.feed.post%2F1");
    expect(lookPath(postLook(post()) as never)).toBe("/post/p1/");
  });
  it("opens a person by handle, address or DID", () => {
    expect(lookPath({ kind: "person", id: "@ana@example.social" })).toBe("/person/?id=%40ana%40example.social");
  });
});
