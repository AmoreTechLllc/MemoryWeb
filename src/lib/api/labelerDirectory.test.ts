import { describe, expect, it } from "vitest";
import { labelerPageOf } from "./labelerDirectory";

const did = "did:plc:aaaaaaaaaaaaaaaaaaaaaaaa";

describe("a page of labelers", () => {
  it("keeps what can be shown and drops the rest", () => {
    expect(labelerPageOf({
      items: [
        { did, profile: { name: " Art ", handle: "@art.example", avatar: "javascript:alert(1)", description: null }, likeCount: 90, labelCount: 2, labels: ["AI", 3, ""] },
        { did: "nope", profile: null },
        null,
      ],
      total: 40,
      cursor: "20",
    })).toEqual({ items: [{ did, name: "Art", handle: "@art.example", avatar: null, description: null, likes: 90, labelCount: 2, labels: ["AI"] }], total: 40, cursor: "20" });
  });
  it("takes a labeler without a profile", () => {
    expect(labelerPageOf({ items: [{ did }] })).toEqual({ items: [{ did, name: null, handle: null, avatar: null, description: null, likes: 0, labelCount: 0, labels: [] }], total: 1, cursor: null });
  });
  it("refuses an answer without labelers", () => {
    for (const wrong of [null, {}, { items: "x" }]) expect(() => labelerPageOf(wrong)).toThrow();
  });
});
