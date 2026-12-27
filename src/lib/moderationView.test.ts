import { expect, it } from "vitest";
import { withoutSpoilers } from "./moderationView";

it("leaves out what is marked as a spoiler, and nothing else", () => {
  expect(withoutSpoilers("The end: ||she wins|| #film ||twice||")).toBe("The end: [spoiler] #film [spoiler]");
  expect(withoutSpoilers("a || b")).toBe("a || b");
  expect(withoutSpoilers("plain")).toBe("plain");
});
