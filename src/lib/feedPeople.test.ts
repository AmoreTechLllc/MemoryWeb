import { describe, expect, it } from "vitest";
import type { Post, PostModeration } from "./api/types";
import { peopleIn } from "./feedPeople";

const post = (id: string, over: Partial<Post> = {}) =>
  ({ id: `post-${id}`, author: { id, name: id, handle: `@${id}.example`, avatar: `https://${id}.example/a.webp` }, text: "", replies: 0, ...over }) as Post;
const decision = (action: PostModeration["action"]): PostModeration => ({ action, reasons: [] });

describe("peopleIn", () => {
  it("counts who wrote the posts when Memory's decision leaves them as they are", () => {
    const found = peopleIn([], new Map(), [post("ana", { moderation: decision("none") }), post("ben", { moderation: decision("inform") }), post("cy"), post("ana")]);
    expect(found).toEqual([
      { id: "ana", name: "ana", handle: "ana.example", avatarUrl: "https://ana.example/a.webp" },
      { id: "ben", name: "ben", handle: "ben.example", avatarUrl: "https://ben.example/a.webp" },
      { id: "cy", name: "cy", handle: "cy.example", avatarUrl: "https://cy.example/a.webp" }
    ]);
  });

  it("leaves out someone whose posts or account come with a cover", () => {
    expect(peopleIn([], new Map(), [post("ana", { moderation: decision("warn") }), post("ben", { moderation: decision("none"), authorModeration: decision("blur") })])).toEqual([]);
  });

  it("puts the accounts chosen for the feed first", () => {
    const people = new Map([["zed", { name: "Zed", handle: "zed.example", avatarUrl: null }]]);
    expect(peopleIn([{ type: "account", value: "zed" }], people, [post("ana")]).map(({ id }) => id)).toEqual(["zed", "ana"]);
  });
});
