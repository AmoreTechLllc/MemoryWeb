import { describe, expect, it } from "vitest";
import { sideRailOf } from "./sideRail";

const closed = { left: 0, right: 84, width: 466, height: 678, screen: [466, 678] as [number, number], standalone: true };

describe("sideRailOf", () => {
  it("finds the strip on iPhone Duo, closed and open in landscape", () => {
    expect(sideRailOf(closed)).toEqual({ side: "right", width: 84 });
    expect(sideRailOf({ ...closed, width: 951, height: 669, screen: [669, 951] })).toEqual({ side: "right", width: 84 });
  });
  it("follows the strip to the left, as in the left half of Split View", () => {
    expect(sideRailOf({ ...closed, left: 84, right: 0, width: 471, height: 669, screen: [669, 951] })).toEqual({ side: "left", width: 84 });
  });
  it("knows iPhone Duo's strip when iOS reports no insets to a Home Screen app", () => {
    expect(sideRailOf({ ...closed, right: 0 })).toEqual({ side: "right", width: 84 });
    expect(sideRailOf({ ...closed, right: 0, width: 951, height: 669, screen: [951, 669] })).toEqual({ side: "right", width: 84 });
  });
  it("goes by the window when the display's reported size or the insets make no sense", () => {
    for (const screen of [[669, 951], [402, 874], [0, 0]] as [number, number][])
      expect(sideRailOf({ ...closed, right: 0, screen })).toEqual({ side: "right", width: 84 });
    expect(sideRailOf({ ...closed, right: 20, height: 644 })).toEqual({ side: "right", width: 84 });
    expect(sideRailOf({ ...closed, left: 84 })).toEqual({ side: "right", width: 84 });
  });
  it("leaves an iPad window of the same size alone", () => {
    expect(sideRailOf({ ...closed, right: 0, screen: [834, 1194] })).toBeNull();
  });
  it("leaves a window alone that iOS already keeps beside the strip", () => {
    expect(sideRailOf({ ...closed, right: 0, width: 382 })).toBeNull();
    expect(sideRailOf({ ...closed, right: 0, width: 867, height: 669, screen: [669, 951] })).toBeNull();
    expect(sideRailOf({ ...closed, right: 0, standalone: false })).toBeNull();
  });
  it("changes nothing open in portrait, or on other iPhones and iPads", () => {
    expect(sideRailOf({ ...closed, right: 0, width: 669, height: 951, screen: [669, 951] })).toBeNull();
    expect(sideRailOf({ left: 0, right: 0, width: 402, height: 874, screen: [402, 874], standalone: true })).toBeNull();
    expect(sideRailOf({ left: 62, right: 62, width: 874, height: 402, screen: [402, 874], standalone: true })).toBeNull();
    expect(sideRailOf({ left: 0, right: 0, width: 834, height: 1194, screen: [834, 1194], standalone: true })).toBeNull();
  });
});
