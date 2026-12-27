import { describe, expect, it } from "vitest";
import { hasBars, pictureFit, titleLines, wholeShape } from "./slidePicture";

const phone = { width: 466, height: 500 };
const fitOf = (width: number, height: number, frame = phone, ratio = 3) => pictureFit({ width, height }, frame, ratio);

it("fills the slide only with a picture that stays sharp", () => {
  expect(fitOf(1080, 1920)).toEqual({ fit: "fill" });
  expect(fitOf(1920, 1080)).toEqual({ fit: "fill" });
  // The usual picture of a news page, and a video's still.
  expect(fitOf(1200, 630)).toEqual({ fit: "band", height: 315 });
  expect(fitOf(1280, 720)).toEqual({ fit: "band", height: 360 });
});

it("shows what would blur even across the slide at about its own size", () => {
  expect(fitOf(480, 270)).toEqual({ fit: "small" });
  expect(fitOf(720, 480)).toEqual({ fit: "small" });
  expect(fitOf(200, 200, { width: 390, height: 500 }, 1)).toEqual({ fit: "small" });
});

it("goes by the screen: the same picture fills one with fewer pixels", () => {
  expect(fitOf(1200, 630, phone, 1)).toEqual({ fit: "fill" });
  // A band always reaches across.
  expect(fitOf(1200, 400, { width: 700, height: 500 }, 3)).toEqual({ fit: "band", height: 253 });
});

it("knows YouTube's stills with bars", () => {
  expect(hasBars("https://i.ytimg.com/vi/abc/hqdefault.jpg")).toBe(true);
  expect(hasBars("https://i.ytimg.com/vi/abc/maxresdefault.jpg")).toBe(false);
});

describe("fitting any shape", () => {
  it("shows a tall picture whole on a wide slide instead of a strip of it", () => {
    expect(pictureFit({ width: 4000, height: 7000 }, { width: 951, height: 500 }, 3)).toEqual({ fit: "small" });
    expect(pictureFit({ width: 1080, height: 1920 }, { width: 466, height: 398 }, 3)).toEqual({ fit: "fill" });
  });
  it("keeps at least two fifths of a very wide picture in sight", () => {
    const fit = pictureFit({ width: 3000, height: 600 }, { width: 402, height: 500 }, 3);
    expect(fit).toEqual({ fit: "band", height: 231 });
  });
  it("cuts a sliver to a shape that can be made out, and leaves others alone", () => {
    expect(wholeShape({ width: 600, height: 3000 })).toBe(9 / 16);
    expect(wholeShape({ width: 3000, height: 600 })).toBe(2.4);
    expect(wholeShape({ width: 1400, height: 1400 })).toBe(1);
  });
  it("gives a long title fewer lines on a low slide", () => {
    expect([320, 334, 370, 440].map(titleLines)).toEqual([2, 2, 3, 4]);
  });
});
