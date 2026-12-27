import { describe, expect, it } from "vitest";
import { attachmentKind, attachmentProblem, blueskyLeavesOut, isGif, pickerTypes, takeFiles } from "./attachments";

const MB = 1024 * 1024;

describe("composer attachments", () => {
  it("knows pictures, videos and audio, by ending where the browser gives no type", () => {
    expect(attachmentKind({ name: "a.jpg", type: "image/jpeg" })).toBe("picture");
    expect(attachmentKind({ name: "IMG_1.HEIC", type: "" })).toBe("picture");
    expect(attachmentKind({ name: "IMG_1.MOV", type: "video/quicktime" })).toBe("video");
    expect(attachmentKind({ name: "memo.m4a", type: "audio/x-m4a" })).toBe("audio");
    expect(attachmentKind({ name: "memo.weba", type: "audio/webm;codecs=opus" })).toBe("audio");
    expect(attachmentKind({ name: "page.mp4", type: "text/html" })).toBeNull();
    expect(attachmentKind({ name: "vector.svg", type: "image/svg+xml" })).toBeNull();
  });

  it("holds each kind to the server's size", () => {
    expect(attachmentProblem({ name: "a.mp4", type: "video/mp4", size: 99 * MB })).toBeNull();
    expect(attachmentProblem({ name: "a.mp4", type: "video/mp4", size: 99 * MB + 1 })).toBe("Videos can be up to 99 MB");
    expect(attachmentProblem({ name: "a.png", type: "image/png", size: 50 * MB + 1 })).toBe("Pictures can be up to 50 MB");
    expect(attachmentProblem({ name: "a.pdf", type: "application/pdf", size: 1 })).toMatch(/can’t be added/);
  });

  it("takes any mix of kinds, ten files in all", () => {
    const file = (name: string, type: string) => ({ name, type, size: 1 });
    const video = file("a.mp4", "video/mp4");
    const song = file("a.mp3", "audio/mpeg");
    const picture = file("a.png", "image/png");
    const kinds = (result: ReturnType<typeof takeFiles>) => result.taken.map((item) => item.kind);
    const mixed = takeFiles([video, picture, video, song, song], []);
    expect([kinds(mixed), mixed.problem]).toEqual([["video", "picture", "video", "audio", "audio"], null]);
    const many = takeFiles([picture, video, song], Array(8).fill("picture"));
    expect([kinds(many), many.problem]).toEqual([["picture", "video"], "A post can carry up to 10 files"]);
  });

  it("says what Bluesky leaves out", () => {
    const [picture, video, audio] = (["picture", "video", "audio"] as const).map((kind) => ({ kind }));
    const gif = { ...picture, gif: true };
    expect(blueskyLeavesOut(Array(10).fill(picture))).toBeNull();
    expect(blueskyLeavesOut([video])).toBeNull();
    expect(blueskyLeavesOut([gif])).toBeNull();
    expect(blueskyLeavesOut([video, picture])).toBe("Bluesky shows only the video");
    expect(blueskyLeavesOut([video, gif, video])).toBe("Bluesky shows only the first video");
    expect(blueskyLeavesOut([picture, gif])).toBe("Bluesky shows only the GIF");
    expect(blueskyLeavesOut([gif, gif])).toBe("Bluesky shows only the first GIF");
    expect(blueskyLeavesOut([audio, picture])).toBe("Bluesky leaves out audio");
    expect(["a.gif", "a.png"].map((name) => isGif({ name, type: "" }))).toEqual([true, false]);
  });

  it("asks an iPhone for JPEG rather than HEIC", () => {
    expect(pickerTypes("Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)")).not.toContain("heic");
    expect(pickerTypes("Mozilla/5.0 (Windows NT 10.0)")).toContain(".heic");
  });
});
