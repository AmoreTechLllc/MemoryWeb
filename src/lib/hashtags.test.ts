import { expect, test } from "vitest";
import { asTag } from "./hashtags";

test("a hashtag and the same words without the # are one tag", () => {
  for (const text of ["nfl", "#nfl", "#NFL", " NFL ", "＃nfl"]) expect(asTag(text)).toBe("nfl");
  for (const text of ["Final Fantasy", "FinalFantasy", "#finalfantasy", "final-fantasy"]) expect(asTag(text)).toBe("finalfantasy");
  expect(asTag("Don’t Look Up!")).toBe("dontlookup");
  expect(asTag("हिन्दी")).toBe("हिन्दी");
});

test("what can't be a hashtag isn't one", () => {
  for (const text of ["", "#", "c++", "@ada", "a.b", "x".repeat(65)]) expect(asTag(text)).toBeNull();
});
