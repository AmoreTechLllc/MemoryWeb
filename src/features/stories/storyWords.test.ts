import { describe, expect, it } from "vitest";
import { fitWords, tappableWords, wrapWords } from "./storyWords";
import { fillsWell, placePicture } from "./storyPicture";

const byLength = (line: string) => line.length * 10;

describe("words on a story", () => {
  it("finds hashtags and links once each, without the punctuation after a link", () => {
    expect(tappableWords("Low tide #Beach (https://tides.example/x). #beach #1 a#b #浜辺")).toEqual(["#Beach", "https://tides.example/x", "#浜辺"]);
  });

  it("breaks lines at spaces, keeps the writer's own, and splits a word only when it is too long", () => {
    expect(wrapWords("one two three\nfour", 80, byLength)).toEqual(["one two", "three", "four"]);
    expect(wrapWords("ab abcdefgh", 50, byLength)).toEqual(["ab", "abcde", "fgh"]);
    expect(wrapWords("潮が引いた浜辺", 40, byLength)).toEqual(["潮が引い", "た浜辺"]);
  });

  it("takes the largest size that fits, and says when none does", () => {
    const at = (size: number) => (line: string) => line.length * size * 0.5;
    const sizes = { largest: 100, smallest: 40, lineHeight: 1 };
    expect(fitWords("hi", { width: 900, height: 600 }, sizes, at)).toMatchObject({ size: 100, fits: true });
    const long = fitWords("word ".repeat(40), { width: 900, height: 600 }, sizes, at);
    expect(long.fits).toBe(true);
    expect(long.size).toBeLessThan(100);
    expect(fitWords("word ".repeat(400), { width: 900, height: 600 }, sizes, at)).toMatchObject({ size: 40, fits: false });
  });
});

describe("a photo in a story", () => {
  it("fills the screen, or is seen whole", () => {
    expect(placePicture(2000, 1000, true)).toEqual({ x: -1380, y: 0, width: 3840, height: 1920 });
    expect(placePicture(2000, 1000, false)).toEqual({ x: 0, y: 690, width: 1080, height: 540 });
    expect([fillsWell(1080, 1920), fillsWell(3024, 4032), fillsWell(4032, 3024)]).toEqual([true, false, false]);
  });
});
