import { describe, expect, it } from "vitest";
import { knownLimit, nextLimit, outgoingLimits, QUOTE_LIMITS, REPLY_LIMITS } from "./postLimits";

describe("who may reply and quote", () => {
  it("sends nothing when anyone may do both", () => {
    expect(outgoingLimits("Anyone", "Anyone", false)).toEqual({});
  });
  it("sends the server's words", () => {
    expect(outgoingLimits("People you follow", "Nobody", false)).toEqual({ canReply: "following", canQuote: "nobody" });
    expect(outgoingLimits("Your followers", "Your followers", false)).toEqual({ canReply: "followers", canQuote: "followers" });
    expect(outgoingLimits("Mentioned only", "Anyone", false)).toEqual({ canReply: "mentioned" });
  });
  it("leaves the reply limit out of a reply and keeps the quote limit", () => {
    expect(outgoingLimits("Nobody", "Nobody", true)).toEqual({ canQuote: "nobody" });
  });
  it("reads an unknown stored choice as Anyone", () => {
    expect(knownLimit(QUOTE_LIMITS, "Mentioned only")).toBe("Anyone");
    expect(knownLimit(REPLY_LIMITS, "toString")).toBe("Anyone");
  });
  it("goes through every choice and back to the first", () => {
    const seen = ["Anyone"];
    for (let i = 0; i < 5; i += 1) seen.push(nextLimit(REPLY_LIMITS, seen[i]));
    expect(seen).toEqual([...Object.keys(REPLY_LIMITS), "Anyone"]);
  });
});
