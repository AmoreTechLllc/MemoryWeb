import { describe, expect, it } from "vitest";
import { embedOf, heightSaid, tiktokSound } from "./embeds";

const src = (url: string) => embedOf({ url })?.src ?? null;

describe("embedOf", () => {
  it.each([
    ["https://open.spotify.com/intl-de/track/4uLU6hMCjMI75M1A2tKUQC?si=x", "https://open.spotify.com/embed/track/4uLU6hMCjMI75M1A2tKUQC"],
    ["https://open.spotify.com/user/ada/playlist/6N9PS4QXF1D0OWPk0Sxtb4", "https://open.spotify.com/embed/playlist/6N9PS4QXF1D0OWPk0Sxtb4"],
    ["https://music.apple.com/us/album/never-gonna-give-you-up/1559523357?i=1559523359&uo=4", "https://embed.music.apple.com/us/album/never-gonna-give-you-up/1559523357?i=1559523359"],
    ["https://music.apple.com/us/playlist/hits/pl.f4d106fed2bd41149aaacabb233eb5eb", "https://embed.music.apple.com/us/playlist/hits/pl.f4d106fed2bd41149aaacabb233eb5eb"],
    ["https://podcasts.apple.com/us/podcast/the-daily/id1200361736", "https://embed.podcasts.apple.com/us/podcast/the-daily/id1200361736"],
    ["https://vimeo.com/76979871", "https://player.vimeo.com/video/76979871?autoplay=1&dnt=1"],
    ["https://vimeo.com/76979871/8272103f6e", "https://player.vimeo.com/video/76979871?h=8272103f6e&autoplay=1&dnt=1"],
    ["https://vimeo.com/channels/staffpicks/76979871", "https://player.vimeo.com/video/76979871?autoplay=1&dnt=1"],
    ["https://www.tiktok.com/@scout2015/video/6718335390845095173?lang=en", "https://www.tiktok.com/player/v1/6718335390845095173?autoplay=1&rel=0&music_info=1&description=1"],
    ["https://soundcloud.com/forss/flickermood?in=x", "https://w.soundcloud.com/player/?url=https%3A%2F%2Fsoundcloud.com%2Fforss%2Fflickermood&auto_play=true&visual=false&hide_related=true"],
    ["https://www.deezer.com/us/track/3135556", "https://widget.deezer.com/widget/auto/track/3135556"],
    ["https://tidal.com/browse/track/77646168", "https://embed.tidal.com/tracks/77646168"],
    ["https://www.mixcloud.com/spartacus/party-time/", "https://player-widget.mixcloud.com/widget/iframe/?hide_cover=1&feed=%2Fspartacus%2Fparty-time%2F"],
    ["https://www.ted.com/talks/jill_bolte_taylor_my_stroke_of_insight?subtitle=en", "https://embed.ted.com/talks/jill_bolte_taylor_my_stroke_of_insight"],
    ["https://streamable.com/moo", "https://streamable.com/e/moo?autoplay=1"],
    ["https://www.instagram.com/ada/reel/fA9uwTtkSN/?igsh=x", "https://www.instagram.com/reel/fA9uwTtkSN/embed/"],
    ["https://x.com/jack/status/20?s=46", "https://platform.twitter.com/embed/Tweet.html?id=20&dnt=true"],
  ])("plays %s", (page, player) => expect(src(page)).toBe(player));

  it("has a Bandcamp player for an artist's own address", () => {
    expect(src("https://tycho.bandcamp.com/album/dive")).toContain("EmbeddedPlayer/url=https%3A%2F%2Ftycho.bandcamp.com%2Falbum%2Fdive/");
    expect(src("https://bandcamp.com/album/dive")).toBeNull();
  });

  it.each([
    "https://www.netflix.com/title/80057281", "https://www.hulu.com/series/the-bear", "https://www.youtube.com/watch?v=dQw4w9WgXcQ", "https://www.twitch.tv/twitch",
    "https://open.spotify.com/", "https://music.apple.com/us/artist/rick-astley/669771", "https://soundcloud.com/forss", "https://soundcloud.com/forss/likes",
    "https://soundcloud.com/discover/sets/new", "https://soundcloud.com/forss/sets", "https://vimeo.com/features", "https://www.instagram.com/ada/", "https://x.com/jack",
    "https://evil.example/open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC", "https://notvimeo.com/76979871", "https://vimeo.com.evil.example/76979871", "javascript:alert(1)", "not a url",
  ])("leaves %s to the link", (page) => expect(src(page)).toBeNull());

  it("uses where a short address leads", () => {
    expect(embedOf({ url: "https://vm.tiktok.com/ZM1/" })).toBeNull();
    expect(embedOf({ url: "https://vm.tiktok.com/ZM1/", page: "https://www.tiktok.com/@a/video/6718335390845095173" })?.site).toBe("TikTok");
  });

  it("uses the frame Memory found for a fediverse page", () => {
    const url = "https://pix.example/p/ada/1";
    expect(embedOf({ url, player: { site: "pixelfed", url: `${url}/embed`, width: 400, height: 600 } })).toEqual({ site: "Pixelfed", kind: "post", src: `${url}/embed?caption=1&layout=full`, height: 525 });
    expect(embedOf({ url, player: { site: "loops", url: "https://loops.example/embed/abc" } })).toMatchObject({ site: "Loops", kind: "video", src: "https://loops.example/embed/abc" });
  });
});

it("offers no player for Dailymotion, whose own refuses an address without a player id", () => {
  expect(src("https://www.dailymotion.com/video/x2jvvep")).toBeNull();
});

describe("heightSaid", () => {
  it("reads each site's own message", () => {
    expect(heightSaid({ type: "pixelfed:embed", height: 249 })).toBe(249);
    expect(heightSaid({ context: "loops-embed", event: "resize", height: 700.2 })).toBe(701);
    expect(heightSaid('{"details":{"height":561},"type":"MEASURE"}')).toBe(561);
    expect(heightSaid({ "twttr.embed": { method: "twttr.private.resize", params: [{ height: 320 }] } })).toBe(320);
  });
  it("ignores anything else", () => {
    for (const data of [null, 5, "x", "{bad", { height: 500 }, { type: "pixelfed:embed", height: 99_999 }, { type: "pixelfed:embed", height: "500" }, { context: "loops-embed", event: "play" }]) expect(heightSaid(data)).toBeNull();
  });
});

describe("tiktokSound", () => {
  const TIKTOK = "https://www.tiktok.com";
  const setUp = () => {
    const told: string[] = [];
    const clock = { now: 0 };
    const hear = tiktokSound((message) => told.push((message as { type: string }).type), () => clock.now);
    return { told, clock, state: (value: number, origin = TIKTOK) => hear(origin, { type: "onStateChange", value }) };
  };
  it("turns the sound on once the video runs", () => {
    const { told, state } = setUp();
    state(3);
    expect(told).toEqual([]);
    state(1);
    state(3);
    state(1);
    expect(told).toEqual(["unMute"]);
  });
  it("goes on without sound when the browser stops it", () => {
    const { told, state } = setUp();
    state(1);
    state(2);
    state(1);
    state(2);
    expect(told).toEqual(["unMute", "mute", "play"]);
  });
  it("leaves a reader's own pause alone, and other sites' messages", () => {
    const { told, clock, state } = setUp();
    state(1, "https://evil.example");
    expect(told).toEqual([]);
    state(1);
    clock.now = 5000;
    state(2);
    expect(told).toEqual(["unMute"]);
  });
});
