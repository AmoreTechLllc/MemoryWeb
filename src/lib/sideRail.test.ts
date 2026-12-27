// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { sideRailOf } from "./sideRail";

const SRC = join(import.meta.dirname, "..");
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
  it("keeps the strip while the keyboard takes part of the window", () => {
    for (const height of [540, 380, 300]) expect(sideRailOf({ ...closed, right: 0, height })).toEqual({ side: "right", width: 84 });
    expect(sideRailOf({ ...closed, right: 0, width: 951, height: 320, screen: [669, 951] })).toEqual({ side: "right", width: 84 });
  });
  it("knows the strip closed and held sideways, at the camera's end", () => {
    const sideways = { ...closed, right: 0, width: 678, height: 466 };
    expect(sideRailOf({ ...sideways, turned: -90 })).toEqual({ side: "right", width: 84 });
    expect(sideRailOf({ ...sideways, turned: 90 })).toEqual({ side: "left", width: 84 });
    expect(sideRailOf(sideways)).toEqual({ side: "right", width: 84 });
    // Reported insets always win over what the size suggests.
    expect(sideRailOf({ ...sideways, left: 84, turned: -90 })).toEqual({ side: "left", width: 84 });
  });
  it("finds no strip on any other iPhone, upright, sideways or typing", () => {
    const phones = [[320, 568], [375, 667], [375, 812], [390, 844], [393, 852], [402, 874], [414, 896], [420, 912], [428, 926], [430, 932], [440, 956]];
    for (const [short, long] of phones) for (const typing of [0, 336]) {
      const phone = { left: 0, right: 0, screen: [short, long] as [number, number], standalone: true };
      expect(sideRailOf({ ...phone, width: short, height: long - typing })).toBeNull();
      expect(sideRailOf({ ...phone, width: long, height: short })).toBeNull();
    }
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

/**
 * With the strip up, the page body ends beside it and holds everything fixed in it, so a new screen is clear of the
 * camera, clock and battery without doing anything. These are the ways a screen could still get out of the body.
 */
describe("every screen stays beside the strip", () => {
  const files = readdirSync(SRC, { recursive: true, encoding: "utf8" }).filter((file) => /\.(tsx?|css)$/.test(file) && !/\.test\.tsx?$/.test(file));
  const sources = files.map((file) => ({ file, code: readFileSync(join(SRC, file), "utf8").replace(/\/\*[\s\S]*?\*\//g, "") }));
  const using = (pattern: RegExp) => sources.filter(({ code }) => pattern.test(code)).map(({ file }) => file);

  it("reads the app's sources", () => expect(files.length).toBeGreaterThan(50));
  it("nothing is as wide as the window: use 100%", () =>
    expect(using(/\b100[dsl]?v(w|i)\b|\bw-(screen|dvw|svw|lvw)\b/)).toEqual([]));
  it("nothing opens in the browser's top layer, which lies over the strip", () =>
    expect(using(/\.showModal\(|\.showPopover\(|\bpopover=|\bpopoverTarget=|<dialog\b|\.requestFullscreen\(/)).toEqual([]));
  it("what opens over a page is put in the body", () => {
    for (const { file, code } of sources) {
      const portals = code.match(/createPortal\(/g)?.length ?? 0;
      const inBody = code.match(/,\s*document\.body,?\s*\)/g)?.length ?? 0;
      expect({ file, outside: portals - inBody }).toEqual({ file, outside: 0 });
    }
  });
  it("the body ends beside the strip and holds what is fixed", () => {
    const css = readFileSync(join(SRC, "index.css"), "utf8");
    const body = /html\[data-rail\] body \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(body).toMatch(/width:\s*calc\(100% - var\(--rail-width\)\)/);
    expect(body).toMatch(/transform:\s*translateZ\(0\)/);
    expect(/html\[data-rail="left"\] body \{([^}]*)\}/.exec(css)?.[1]).toMatch(/margin-left:\s*var\(--rail-width\)/);
  });
});
