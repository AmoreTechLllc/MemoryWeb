import { expect, test } from "vitest";
import { asTag } from "./hashtags";

test("a hashtag and the same words without the # are one tag", () => {
  for (const text of ["nfl", "#nfl", "#NFL", " NFL ", "＃nfl"]) expect(asTag(text)).toBe("nfl");
  expect(asTag("Super Bowl")).toBe("superbowl");
  expect(asTag("हिन्दी")).toBe("हिन्दी");
});

test("what can't be a hashtag isn't one", () => {
  for (const text of ["", "#", "c++", "@ada", "a.b", "x".repeat(65)]) expect(asTag(text)).toBeNull();
});
