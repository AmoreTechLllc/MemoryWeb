import { expect, it } from "vitest";
import { linkHost, linkIcon } from "./profileLinks";

const link = (url: string, iconUrl: string | null = null) => ({ title: "x", url, iconUrl, support: false });

it("names a link's site without www", () => {
  expect(linkHost("https://www.ko-fi.com/ada")).toBe("ko-fi.com");
  expect(linkHost("not an address")).toBe("not an address");
});

it("uses the network's icon, then one Paper ships, and never asks the site for one", () => {
  expect(linkIcon(link("https://ko-fi.com/ada", "https://cdn.bsky.app/i.png"))).toBe("https://cdn.bsky.app/i.png");
  expect(linkIcon(link("https://www.ko-fi.com/ada"))).toBe("/assets/favicons/ko-fi.com.png");
  expect(linkIcon(link("https://ada.example/"))).toBeNull();
});
