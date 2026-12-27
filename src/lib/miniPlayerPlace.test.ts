import { expect, it } from "vitest";
import { boxFor, resized, settle } from "./miniPlayerPlace";

const area = { left: 0, top: 0, width: 466, height: 678 };
const at = (left: number, top: number) => ({ left, top, width: 200, height: 112 });

it("goes to the nearest corner", () => {
  expect(settle(at(20, 80), area)).toBe("tl");
  expect(settle(at(240, 90), area)).toBe("tr");
  expect(settle(at(30, 500), area)).toBe("bl");
  expect(settle(at(250, 480), area)).toBe("br");
});

it("closes when pushed or flicked off a side, but not when flicked across", () => {
  expect(settle(at(360, 480), area)).toBe("close");
  expect(settle(at(-100, 480), area)).toBe("close");
  expect(settle(at(290, 480), area, 1.5)).toBe("close");
  expect(settle(at(100, 480), area, -1.5)).toBe("bl");
});

it("gives a video its own shape, and never more than the screen has", () => {
  const phone = { width: 382, height: 678 };
  expect(boxFor(200, 16 / 9, phone)).toEqual({ width: 200, height: 113 });
  const tall = boxFor(200, 9 / 16, phone);
  expect(tall).toEqual({ width: 180, height: 320 });
  const most = boxFor(960, 16 / 9, phone);
  expect(most.width).toBe(354);
  expect(boxFor(960, 9 / 16, phone).height).toBeLessThanOrEqual(421);
});

it("keeps YouTube's player at the size its rules ask for", () => {
  for (const width of [320, 382, 1280]) for (const height of [430, 678, 900]) for (const size of [180, 320, 960]) for (const ratio of [16 / 9, 9 / 16]) {
    const box = boxFor(size, ratio, { width, height }, true, 44);
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(200);
    expect(box.width).toBeLessThanOrEqual(width - 28);
  }
});

it("grows when dragged away from its corner", () => {
  expect(resized(200, "br", -40, 0, 16 / 9)).toBe(240);
  expect(resized(200, "tl", 40, 0, 16 / 9)).toBe(240);
  expect(resized(300, "bl", -40, 0, 16 / 9)).toBe(260);
  expect(resized(200, "br", 0, -45, 16 / 9)).toBe(280);
});
