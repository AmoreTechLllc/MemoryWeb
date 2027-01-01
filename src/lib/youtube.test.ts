import { expect, it } from "vitest";
import { youtubeNews, youtubePlayerUrl, youtubeVideo } from "./youtube";

const id = "aqz-KE-bpKQ";

it("knows every kind of link to a video", () => {
  for (const link of [`https://www.youtube.com/watch?v=${id}`, `https://m.youtube.com/watch?app=desktop&v=${id}`, `https://music.youtube.com/watch?v=${id}&list=x`, `https://youtu.be/${id}?si=abc`, `https://www.youtube.com/live/${id}`, `https://www.youtube-nocookie.com/embed/${id}`]) {
    expect(youtubeVideo(link)).toEqual({ id, start: 0, tall: false });
  }
  expect(youtubeVideo(`https://youtube.com/shorts/${id}`)).toEqual({ id, start: 0, tall: true });
});

it("starts where the link says", () => {
  expect(youtubeVideo(`https://youtu.be/${id}?t=90`)?.start).toBe(90);
  expect(youtubeVideo(`https://youtu.be/${id}?t=90s`)?.start).toBe(90);
  expect(youtubeVideo(`https://www.youtube.com/watch?v=${id}&t=1h2m3s`)?.start).toBe(3723);
  expect(youtubePlayerUrl({ id, start: 90, tall: false }, "https://paper.example")).toBe(`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0&enablejsapi=1&origin=https%3A%2F%2Fpaper.example&start=90`);
  expect(youtubePlayerUrl({ id, start: 0, tall: false }, "https://paper.example", "pt-BR")).toMatch(/&cc_load_policy=1&cc_lang_pref=pt$/);
});

it("leaves everything else alone", () => {
  for (const link of ["https://www.youtube.com/@channel", "https://www.youtube.com/playlist?list=PL1", "https://www.youtube.com/watch?v=short", `https://youtube.com.evil.example/watch?v=${id}`, `https://evil.example/watch?v=${id}`, `javascript:youtu.be/${id}`, "not a link"]) expect(youtubeVideo(link)).toBeNull();
});

it("reads the player's messages, and nothing else's", () => {
  const say = (info: unknown, event = "infoDelivery") => youtubeNews(JSON.stringify({ event, info }));
  expect(say({ playerState: 1, currentTime: 4.5, duration: 60, muted: false })).toEqual({ playing: true, loading: false, time: 4.5, duration: 60, muted: false });
  expect(say({ playerState: 2 })).toEqual({ playing: false, loading: false });
  expect(say(150, "onError")).toBe("failed");
  expect(say({ videoLoadedFraction: 0.5 })).toBeNull();
  for (const other of ["not json", "null", "3", { event: "infoDelivery" }]) expect(youtubeNews(other)).toBeNull();
});
