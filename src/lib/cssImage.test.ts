import { beforeAll, expect, it, vi } from "vitest";
import { cssImage } from "./cssImage";

beforeAll(() => vi.stubGlobal("window", { location: { origin: "https://paper.example" } }));

it("keeps the escapes an address already has", () => {
  expect(cssImage("https://social.example/my%20banner.jpg?x=1")).toBe('url("https://social.example/my%20banner.jpg?x=1")');
  expect(cssImage("https://social.example/my banner.jpg")).toBe('url("https://social.example/my%20banner.jpg")');
  expect(cssImage("/assets/banners/paper-studio.avif")).toBe('url("https://paper.example/assets/banners/paper-studio.avif")');
});

it("lets nothing end the url(), and takes only web addresses", () => {
  expect(cssImage('https://social.example/a#"); color: red')).not.toMatch(/url\(".*".*"\)/);
  expect([cssImage("javascript:alert(1)"), cssImage(""), cssImage(null), cssImage("https://")]).toEqual([undefined, undefined, undefined, undefined]);
});
