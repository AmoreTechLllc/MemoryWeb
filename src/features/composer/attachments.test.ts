import { describe, expect, it } from "vitest";
import { attachmentKind, attachmentProblem, blueskyLeavesOut, pickerTypes } from "./attachments";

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

  it("says what Bluesky leaves out", () => {
    expect(blueskyLeavesOut(["picture", "picture"])).toBeNull();
    expect(blueskyLeavesOut(["video"])).toBeNull();
    expect(blueskyLeavesOut(["video", "picture"])).toBe("Bluesky shows only the video");
    expect(blueskyLeavesOut(["video", "video"])).toBe("Bluesky shows the first video");
    expect(blueskyLeavesOut(["audio", "picture"])).toBe("Bluesky leaves out audio");
  });

  it("asks an iPhone for JPEG rather than HEIC", () => {
    expect(pickerTypes("Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)")).not.toContain("heic");
    expect(pickerTypes("Mozilla/5.0 (Windows NT 10.0)")).toContain(".heic");
  });
});
