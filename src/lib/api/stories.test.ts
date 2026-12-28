import { describe, expect, it } from "vitest";
import { API_BASE_URL } from "./client";
import { mergeStories, storyFrame, type PostedStory } from "./stories";
import type { Mate } from "./types";

const story = (over: Partial<PostedStory> = {}): PostedStory => ({
  id: "3mbf2vtakc22a", type: "image", url: "https://media.example/a.jpg", alt: "Waves", text: "", warning: null, seconds: 5, width: 1080, height: 1920,
  createdAt: "2026-12-28T01:00:00Z", expiresAt: "2026-12-29T01:00:00Z", ...over,
});
const mate = (id: string, times: string[], over: Partial<Mate> = {}): Mate => ({
  id, name: id, handle: "", fresh: false, frames: times.map((at) => ({ kind: "text", when: "", text: at, at })), ...over,
});

describe("stories people post", () => {
  it("shows a file that only the Pod has through Memory", () => {
    expect(storyFrame(story()).image).toBe("https://media.example/a.jpg");
    const video = storyFrame(story({ type: "video", url: "/stories/media/x.y", warning: "nudity" }), true);
    expect(video).toMatchObject({ kind: "video", video: `${API_BASE_URL}/v1/stories/media/x.y`, story: { own: true, warning: "nudity", alt: "Waves" } });
    expect(video.image).toBeUndefined();
  });

  it("gives someone with stories and posts from the bell one ring, in the order things came", () => {
    const rows = mergeStories(
      [mate("ada", ["2026-12-28T03:00:00Z"], { author: "ada", fresh: true })],
      [mate("bo", ["2026-12-28T04:00:00Z"], { subject: "bo" }), mate("ada", ["2026-12-28T01:00:00Z", "2026-12-28T05:00:00Z"], { subject: "ada" })],
    );
    expect(rows.map((row) => row.id)).toEqual(["ada", "bo"]);
    expect(rows[0]).toMatchObject({ author: "ada", subject: "ada", fresh: true });
    expect(rows[0].frames.map((frame) => frame.at?.slice(11, 13))).toEqual(["01", "03", "05"]);
  });
});
