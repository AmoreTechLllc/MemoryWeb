import { expect, test } from "vitest";
import { asTag } from "./hashtags";

test("a hashtag and the same words without the # are one tag", () => {
  for (const text of ["nfl", "#nfl", "#NFL", " NFL ", "＃nfl"]) expect(asTag(text)).toBe("nfl");
  for (const text of ["Final Fantasy", "FinalFantasy", "#finalfantasy", "final-fantasy"]) expect(asTag(text)).toBe("finalfantasy");
  for (const [text, tag] of [["Don’t Look Up!", "dontlookup"], ["AT&T", "att"], ["St. Louis", "stlouis"], ["AC/DC", "acdc"], ["(NFL)", "nfl"]]) expect(asTag(text)).toBe(tag);
  expect(asTag("हिन्दी")).toBe("हिन्दी");
});

test("what can't be a hashtag isn't one", () => {
  for (const text of ["", "#", "c++", "@ada", "@ada@seed.example", "name.bsky.social", "https://a.example/b", "a.b", "x".repeat(65)]) expect(asTag(text)).toBeNull();
});
