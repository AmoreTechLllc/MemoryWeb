import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { toPost } from "../lib/api/feed";
import { coveredKind, mediaTag } from "../lib/warningCover";
import { hasPictures, picturesOf } from "../lib/shownMedia";
import { AltList } from "./AltText";
import MediaSlides from "./MediaSlides";

const item = (media: unknown[]) => ({ objectUri: "https://a.example/1", content: "Hi", sourceProtocol: "activitypub", authorName: "Ada", authorWebId: "https://a.example/ada", createdAt: "2026-12-27T00:00:00Z", media });
const picture = { type: "image", url: "https://a.example/1.png", alt: "A cat" };
const video = (n: number, more = {}) => ({ type: "video", url: `https://a.example/${n}.mp4`, alt: `Clip ${n}`, poster: `https://a.example/${n}.jpg`, ...more });
const sound = (n: number) => ({ type: "audio", url: `https://a.example/${n}.mp3` });

describe("a post with several files, a video among them", () => {
  it("keeps every file in its author's order, and all sounds", () => {
    const post = toPost(item([picture, video(1), video(2, { presentation: "gif" }), sound(1), sound(2)]))!;
    expect(post.slides?.map((slide) => slide.video?.src ?? slide.image?.src)).toEqual(["https://a.example/1.png", "https://a.example/1.mp4", "https://a.example/2.mp4"]);
    expect(post.slides?.[2].video?.loop).toBe(true);
    expect([post.audio?.src, post.moreAudio?.map((audio) => audio.src)]).toEqual(["https://a.example/1.mp3", ["https://a.example/2.mp3"]]);
    expect([coveredKind(post), mediaTag("files", post), hasPictures(post), picturesOf(post)]).toEqual(["files", "3 files", true, { pictures: [], videoAlone: false }]);
  });

  it("leaves a single video and a set of pictures as they were", () => {
    const one = toPost(item([video(1)]))!;
    expect([one.slides, one.kind, one.video?.src]).toEqual([undefined, "video", "https://a.example/1.mp4"]);
    const set = toPost(item([picture, { ...picture, url: "https://a.example/2.png" }]))!;
    expect([set.slides, set.kind]).toEqual([undefined, "carousel"]);
  });

  it("puts only the file on screen and the next one on the page, and lists each description", () => {
    const { slides } = toPost(item([picture, video(1), video(2)]))!;
    const html = renderToStaticMarkup(<MediaSlides slides={slides!} className="relative" />);
    expect(html).toContain("1 / 3");
    expect(html).toContain("https://a.example/1.png");
    expect(html).not.toContain("https://a.example/2.");
    expect(renderToStaticMarkup(<AltList slides={slides} />).match(/Alt \d|A cat|Clip \d/g)).toEqual(["Alt 1", "A cat", "Alt 2", "Clip 1", "Alt 3", "Clip 2"]);
  });
});
