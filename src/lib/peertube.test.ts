import { afterEach, expect, it, vi } from "vitest";
import { findPeertubeVideo, peertubeApi, peertubeSource } from "./peertube";

afterEach(() => vi.unstubAllGlobals());

it("knows a PeerTube page on any domain, and nothing else", () => {
  const id = "da5463ca-fbc7-4311-948a-356594d5c70a";
  expect(peertubeApi(`https://spectra.video/videos/watch/${id}`)).toBe(`https://spectra.video/api/v1/videos/${id}`);
  expect(peertubeApi("https://framatube.org/w/kkGMgK9ZtnKfYAgnEtQxbv?start=3s")).toBe("https://framatube.org/api/v1/videos/kkGMgK9ZtnKfYAgnEtQxbv");
  for (const page of ["https://www.youtube.com/watch?v=dQw4w9WgXcQ", "https://example.org/w/about", `http://spectra.video/w/${id}`, "not a page"]) expect(peertubeApi(page)).toBeNull();
});

it("plays the stream, else the tallest file up to 720p, else the smallest", () => {
  const file = (height: number) => ({ resolution: { id: height }, fileUrl: `https://tube.example/${height}.mp4` });
  expect(peertubeSource({ streamingPlaylists: [{ playlistUrl: "https://tube.example/master.m3u8" }], files: [file(480)] })).toBe("https://tube.example/master.m3u8");
  expect(peertubeSource({ streamingPlaylists: [], files: [file(1080), file(720), file(240)] })).toBe("https://tube.example/720.mp4");
  expect(peertubeSource({ files: [file(2160), file(1080)] })).toBe("https://tube.example/1080.mp4");
});

it("plays nothing its server marks sensitive, and no address that isn't secure", () => {
  expect(peertubeSource({ nsfw: true, streamingPlaylists: [{ playlistUrl: "https://tube.example/master.m3u8" }] })).toBeNull();
  expect(peertubeSource({ streamingPlaylists: [{ playlistUrl: "javascript:alert(1)" }], files: [{ fileUrl: "http://tube.example/a.mp4" }] })).toBeNull();
  expect(peertubeSource(null)).toBeNull();
});

it("says so when the server has no such video", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 404 })));
  await expect(findPeertubeVideo("https://framatube.org/w/kkGMgK9ZtnKfYAgnEtQxbv")).rejects.toThrow();
});
