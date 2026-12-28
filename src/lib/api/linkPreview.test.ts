import { describe, expect, it } from "vitest";
import { previewCardOf } from "./linkPreview";

const URL_ = "https://vm.tiktok.com/ZM1/";

describe("previewCardOf", () => {
  it("keeps where a short address leads", () => {
    expect(previewCardOf(URL_, { url: "https://www.tiktok.com/@a/video/67183353", title: "T" })).toMatchObject({ url: URL_, page: "https://www.tiktok.com/@a/video/67183353" });
    expect(previewCardOf(URL_, { url: URL_, title: "T" })?.page).toBeUndefined();
  });
  it("takes only a secure frame of a program it knows", () => {
    const player = (value: unknown) => previewCardOf(URL_, { title: "T", player: value })?.player;
    expect(player({ site: "loops", url: "https://loops.example/embed/a", height: "x" })).toEqual({ site: "loops", url: "https://loops.example/embed/a", width: undefined, height: undefined });
    for (const bad of [{ site: "other", url: "https://a.example/" }, { site: "loops", url: "http://a.example/" }, { site: "loops", url: "javascript:alert(1)" }, "x"]) expect(player(bad)).toBeUndefined();
  });
});
