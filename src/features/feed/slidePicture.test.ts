import { expect, it } from "vitest";
import { hasBars, pictureFit } from "./slidePicture";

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
