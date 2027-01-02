import { expect, it } from "vitest";
import { fitted, momentsOf } from "./smallPictures";

it("makes a picture small without bending it, and never larger", () => {
  expect(fitted(4032, 3024, 768)).toEqual({ width: 768, height: 576 });
  expect(fitted(1170, 2532, 768)).toEqual({ width: 355, height: 768 });
  expect(fitted(320, 200, 768)).toEqual({ width: 320, height: 200 });
  expect(fitted(10_000, 2, 768)).toEqual({ width: 768, height: 1 });
});

it("looks at moments spread over a video, and at one of a very short or endless one", () => {
  const moments = momentsOf(100);
  expect(moments).toHaveLength(4);
  expect(moments[0]).toBeGreaterThan(0);
  expect(moments.at(-1)).toBeLessThan(100);
  expect(momentsOf(0.5)).toEqual([0]);
  expect(momentsOf(Infinity)).toEqual([0]);
  expect(momentsOf(NaN)).toEqual([0]);
});
