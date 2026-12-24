// @vitest-environment node
import { expect, it } from "vitest";
import { insertQuietly, takeOver, type OnScreen } from "./quietInsert";

const posts = (ids: string) => [...ids].map((id) => ({ id }));
const insert = (shown: string, newer: string, onScreen: Partial<OnScreen>) =>
  insertQuietly(posts(shown), posts(newer), { first: 0, last: 1, startInView: false, endInView: false, ...onScreen }).map(({ id }) => id).join("");

it("puts newer posts above the one being read, in the page's order", () => {
  expect(insert("abcdef", "xyabc", { first: 2, last: 3 })).toBe("xyabcdef");
  // The first post is partly scrolled past: above it is off screen too.
  expect(insert("abc", "xabc", { first: 0, last: 1 })).toBe("xabc");
});

it("waits while the start of the list is on screen", () => {
  const shown = posts("abcdef");
  expect(insertQuietly(shown, posts("xabc"), { first: 0, last: 2, startInView: true, endInView: false })).toBe(shown);
});

it("leaves out a post whose place is between two on screen, and puts in those before and after", () => {
  expect(insert("abcdef", "xabcydezf", { first: 2, last: 4 })).toBe("xabcdezf");
});

it("goes below a list that fits on the screen, where nothing moves", () => {
  expect(insert("ab", "xyab", { first: 0, last: 1, startInView: true, endInView: true })).toBe("abxy");
});

it("puts everything above when no post of the page is listed, and adds nothing twice", () => {
  expect(insert("abc", "xyx", { first: 1, last: 2 })).toBe("yxabc");
  const shown = posts("abc");
  expect(insertQuietly(shown, posts("cab"), { first: 1, last: 2, startInView: false, endInView: false })).toBe(shown);
});

it("isn't misled by a listed post that moved up the page", () => {
  // f was reposted and leads the page now: x is still newer than a.
  expect(insert("abcdef", "xfabc", { first: 3, last: 4 })).toBe("xabcdef");
});

it("gives the whole list what the part on the page got", () => {
  // h is hidden by a filter, z came with an older page meanwhile.
  expect(takeOver(posts("ahbcz"), posts("xabyc")).map(({ id }) => id).join("")).toBe("xahbycz");
});
