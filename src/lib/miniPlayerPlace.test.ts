import { expect, it } from "vitest";
import { settle } from "./miniPlayerPlace";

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
