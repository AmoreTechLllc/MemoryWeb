import { expect, it } from "vitest";
import { chatBadgeOf } from "./chatUnread";

it("shows a count up to nine, then 9+, and nothing at none", () => {
  expect([0, 1, 9, 10, 250].map(chatBadgeOf)).toEqual([undefined, "1", "9", "9+", "9+"]);
});
