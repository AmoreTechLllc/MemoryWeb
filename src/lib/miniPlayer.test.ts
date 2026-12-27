import { beforeEach, expect, it, vi } from "vitest";

const f7 = vi.hoisted(() => ({ views: { current: { router: { currentRoute: { url: "/" }, navigate: vi.fn() } } }, tab: { show: vi.fn() }, toast: { create: vi.fn(() => ({ open: vi.fn() })) } }));
vi.mock("framework7-react", () => ({ f7 }));

/** Set, a video waits for this before it has something to play, as while hls.js is fetched. */
const hls = vi.hoisted(() => ({ ready: null as (() => void) | null }));
vi.mock("./videoSource", async (original) => {
  const real = await original<typeof import("./videoSource")>();
  return { ...real, attachVideo: (...[element, src, on]: Parameters<typeof real.attachVideo>) => {
    if (!hls.ready) return real.attachVideo(element, src, on);
    hls.ready = on.ready;
    return () => element.pause();
  } };
});

/** As much of a media element as the mini player uses; events are told at once. */
class Media extends EventTarget {
  paused = true;
  loop = false;
  currentTime = 0;
  duration = 100;
  #muted = false;
  #src: string | null = null;
  get muted() { return this.#muted; }
  set muted(value) { this.#muted = value; this.dispatchEvent(new Event("volumechange")); }
  get src() { return this.#src ?? ""; }
  set src(value) { this.#src = value; }
  getAttribute() { return this.#src; }
  removeAttribute() { this.#src = null; }
  canPlayType() { return ""; }
  load() {}
  pause() { if (!this.paused) { this.paused = true; this.dispatchEvent(new Event("pause")); } }
  async play() { if (this.paused) { this.paused = false; this.dispatchEvent(new Event("play")); } }
}
const made: Media[] = [];
vi.stubGlobal("document", { createElement: () => made[made.push(new Media()) - 1] });

const { claimPlayback } = await import("./videoSource");
const player = await import("./miniPlayer");
const { prepareClipTabChange, setShownClip } = await import("./clipPlayback");
const video = { kind: "video" as const, src: "https://a.example/1.mp4", title: "Tide", page: "/post/1/" };
const episode = { kind: "audio" as const, src: "https://a.example/1.mp3", title: "Episode" };
const [picture, sound] = [() => made[0]!, () => made[1]!];

beforeEach(() => {
  player.closeMiniPlayer();
  f7.views.current.router.navigate.mockClear();
  f7.views.current.router.currentRoute.url = "/";
});

it("goes on from where the video was, and one replaces the other", () => {
  player.playInMiniPlayer(video, { at: 12, muted: true });
  picture().dispatchEvent(new Event("loadedmetadata"));
  expect([picture().currentTime, picture().muted, picture().paused]).toEqual([12, true, false]);
  player.toggleAudio(episode);
  expect([picture().paused, picture().src, sound().paused]).toEqual([true, "", false]);
  expect(player.miniPlayer()).toMatchObject({ item: episode, playing: true });
  player.toggleAudio(episode);
  expect(player.miniPlayer().playing).toBe(false);
});

it("pauses for something else that is heard, and not for a silent video in the page", () => {
  player.toggleAudio(episode);
  const inline = new Media();
  inline.muted = true;
  claimPlayback(inline as unknown as HTMLMediaElement);
  expect(player.miniPlayer().playing).toBe(true);
  inline.muted = false;
  claimPlayback(inline as unknown as HTMLMediaElement);
  expect(player.miniPlayer()).toMatchObject({ item: episode, playing: false });
});

it("gives the video back to its post's page, where it goes on", () => {
  player.playInMiniPlayer(video, { at: 5 });
  picture().currentTime = 30;
  picture().dispatchEvent(new Event("timeupdate"));
  player.openFromMiniPlayer();
  expect(f7.views.current.router.navigate).toHaveBeenCalledWith("/post/1/");
  // It plays on until the page has its video, however long that takes to open or uncover.
  expect(player.miniPlayer()).toMatchObject({ item: video, playing: true });
  picture().currentTime = 33;
  picture().dispatchEvent(new Event("timeupdate"));
  // There, but not in sight yet: among several files it may not be the one shown.
  player.offerPlace({ src: video.src, clip: false, shown: () => false, resume: vi.fn() })();
  expect([player.miniPlayer().playing, player.awaitedVideo()]).toEqual([true, video.src]);
  expect(player.arrive("https://a.example/2.mp4")).toBeNull();
  expect(player.arrive(video.src)).toEqual({ src: video.src, time: 33, muted: false, playing: true });
  expect(player.miniPlayer().item).toBeNull();
});

it("gives a paused video back paused", () => {
  player.playInMiniPlayer(video);
  player.toggleMiniPlayer();
  player.openFromMiniPlayer();
  expect(player.arrive(video.src)).toMatchObject({ src: video.src, playing: false });
});

it("leaves alone what was put in while the post opened", () => {
  player.playInMiniPlayer(video);
  player.openFromMiniPlayer();
  player.toggleAudio(episode);
  expect(player.arrive(video.src)).toBeNull();
  expect(player.miniPlayer()).toMatchObject({ item: episode, playing: true });
});

it("opens the post of a video that was looked up, and goes on playing it", async () => {
  const page = "https://tube.example/w/1";
  player.playInMiniPlayer({ ...video, src: page, link: page }, { find: async () => "https://tube.example/1.mp4" });
  await vi.waitFor(() => expect(picture().src).toBe("https://tube.example/1.mp4"));
  player.openFromMiniPlayer();
  expect(f7.views.current.router.navigate).toHaveBeenCalledWith("/post/1/");
  expect(player.miniPlayer()).toMatchObject({ item: { src: page }, playing: true });
});

it("ignores an address that arrives after something else was put in", async () => {
  let found: (src: string) => void = () => {};
  player.playInMiniPlayer(video, { find: () => new Promise((resolve) => { found = resolve; }) });
  player.toggleAudio(episode);
  found("https://late.example/1.mp4");
  await Promise.resolve();
  expect(picture().src).toBe("");
  expect(player.miniPlayer().item).toEqual(episode);
});

it("closes and says so when a video can't be found", async () => {
  player.playInMiniPlayer(video, { find: () => Promise.reject(new Error("gone")) });
  await vi.waitFor(() => expect(player.miniPlayer().item).toBeNull());
  expect(f7.toast.create).toHaveBeenCalled();
});

it("keeps a clip playing when Clips is left, unless the setting is off", () => {
  const element = new Media();
  void element.play();
  const clip = { ...video, clip: true };
  const forget = setShownClip({ element: element as unknown as HTMLVideoElement, item: clip });
  prepareClipTabChange(false, false);
  expect([element.paused, player.miniPlayer().item]).toEqual([true, null]);
  prepareClipTabChange(true, false);
  expect(element.paused).toBe(false);
  prepareClipTabChange(false, true);
  expect([element.paused, player.miniPlayer().item]).toEqual([true, clip]);
  forget();
});

it("asks again for a file our pipeline is still fetching, and gives up on any other", () => {
  vi.useFakeTimers();
  try {
    const slow = { ...video, src: "https://api.example/media/proxy/1.mp4" };
    player.playInMiniPlayer(slow, { at: 8 });
    const load = vi.spyOn(picture(), "load");
    picture().dispatchEvent(new Event("error"));
    expect(player.miniPlayer()).toMatchObject({ item: slow, loading: true });
    vi.advanceTimersByTime(3_000);
    expect(load).toHaveBeenCalledOnce();
    picture().dispatchEvent(new Event("loadedmetadata"));
    picture().dispatchEvent(new Event("playing"));
    expect([picture().src, picture().currentTime, picture().paused]).toEqual([slow.src, 8, false]);
    expect(player.miniPlayer().loading).toBe(false);

    // Paused while it waits, it stays so.
    picture().dispatchEvent(new Event("error"));
    player.toggleMiniPlayer();
    expect(player.miniPlayer().playing).toBe(false);
    vi.advanceTimersByTime(3_000);
    expect([picture().src, picture().paused, player.miniPlayer().loading]).toEqual([slow.src, true, false]);

    // Replaced while it waits: the new one is left alone.
    picture().dispatchEvent(new Event("error"));
    player.toggleAudio(episode);
    vi.advanceTimersByTime(60_000);
    expect(picture().src).toBe("");
    expect(player.miniPlayer().item).toEqual(episode);
    sound().dispatchEvent(new Event("error"));
    expect(player.miniPlayer().item).toBeNull();
  } finally {
    vi.useRealTimers();
  }
});

it("follows a reader who leaves, and comes back with them, unless they chose what is in it", () => {
  expect(player.followReader(video, 7)).toBe(true);
  picture().dispatchEvent(new Event("loadedmetadata"));
  expect(player.miniPlayer()).toMatchObject({ item: video, playing: true });
  expect(player.comeBack("https://a.example/other.mp4")).toBeNull();
  expect(player.comeBack(video.src)).toEqual({ src: video.src, time: 7, muted: false, playing: true });
  expect(player.miniPlayer().item).toBeNull();

  player.playInMiniPlayer(video);
  expect(player.comeBack(video.src)).toBeNull();
  player.toggleAudio(episode);
  player.toggleAudio(episode);
  expect(player.followReader(video, 7)).toBe(false);
  expect(player.miniPlayer().item).toEqual(episode);
});

it("plays an episode at the speed the last one had, and videos at their own", () => {
  const kept = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => kept.set(key, value) });
  player.toggleAudio(episode);
  player.nextRate();
  expect(sound()).toMatchObject({ playbackRate: 1.25, defaultPlaybackRate: 1.25 });
  player.playInMiniPlayer(video);
  expect(player.miniPlayer().rate).toBe(1);
  player.toggleAudio({ ...episode, src: "https://a.example/2.mp3" });
  expect(player.miniPlayer().rate).toBe(1.25);
  vi.unstubAllGlobals();
  vi.stubGlobal("document", { createElement: () => new Media() });
});

it("works YouTube's player, which stops for what is heard elsewhere", () => {
  vi.useFakeTimers();
  const hears = new EventTarget();
  vi.stubGlobal("window", hears);
  try {
    const told: string[] = [];
    const inFrame = { postMessage: (data: string, to: string) => { if (to === "https://www.youtube-nocookie.com") told.push((JSON.parse(data) as { func?: string }).func ?? "hello"); } };
    const says = (info: object, origin = "https://www.youtube-nocookie.com") => hears.dispatchEvent(Object.assign(new Event("message"), { origin, source: inFrame, data: JSON.stringify({ event: "infoDelivery", info }) }));
    const tube = { kind: "youtube" as const, src: "https://youtu.be/aqz-KE-bpKQ", title: "Bunny" };
    player.playInMiniPlayer(tube);
    const letGo = player.youtubeOnPage({ contentWindow: inFrame } as unknown as HTMLIFrameElement);
    vi.advanceTimersByTime(300);
    expect(told).toEqual(["hello"]);
    says({ playerState: 1 }, "https://evil.example");
    expect(player.miniPlayer().playing).toBe(false);
    says({ playerState: 1, currentTime: 3, duration: 60, muted: false });
    expect(player.miniPlayer()).toMatchObject({ playing: true, time: 3, duration: 60 });
    claimPlayback(new Media() as unknown as HTMLMediaElement);
    player.skipMiniPlayer(-15);
    expect(told.slice(1)).toEqual(["pauseVideo", "seekTo"]);
    // Its link's play button again: the same player goes on, and is still listened to.
    player.playInMiniPlayer(tube);
    expect(told.at(-1)).toBe("playVideo");
    says({ playerState: 1, currentTime: 5 });
    expect(player.miniPlayer()).toMatchObject({ playing: true, time: 5, duration: 60 });
    letGo();
    says({ playerState: 2 });
    expect(player.miniPlayer().playing).toBe(true);
  } finally {
    vi.unstubAllGlobals();
    vi.stubGlobal("document", { createElement: () => new Media() });
    vi.useRealTimers();
  }
});

it("stays paused when it was paused while its video was looked up", async () => {
  for (const pause of [player.toggleMiniPlayer, () => claimPlayback(new Media() as unknown as HTMLMediaElement)]) {
    let found: (src: string) => void = () => {};
    player.playInMiniPlayer(video, { find: () => new Promise((resolve) => { found = resolve; }) });
    pause();
    expect(player.miniPlayer().playing).toBe(false);
    found("https://a.example/found.mp4");
    await vi.waitFor(() => expect(picture().src).toBe("https://a.example/found.mp4"));
    expect([picture().paused, player.miniPlayer().playing, player.miniPlayer().loading]).toEqual([true, false, false]);
  }
});

it("stays paused when it was paused while the player for its playlist loaded, and takes its turn when played again", async () => {
  hls.ready = () => {};
  const playlist = { ...video, src: "https://a.example/1.m3u8" };
  const other = new Media();
  for (const pause of [player.toggleMiniPlayer, () => claimPlayback(other as unknown as HTMLMediaElement)]) {
    player.playInMiniPlayer(playlist);
    pause();
    expect(player.miniPlayer().playing).toBe(false);
    hls.ready();
    expect([picture().paused, player.miniPlayer().playing, player.miniPlayer().loading]).toEqual([true, false, false]);
  }
  player.closeMiniPlayer();
  player.playInMiniPlayer(playlist);
  claimPlayback(other as unknown as HTMLMediaElement);
  void other.play();
  player.toggleMiniPlayer();
  expect([other.paused, player.miniPlayer().playing]).toEqual([true, true]);
  hls.ready();
  expect(picture().paused).toBe(false);
  hls.ready = null;
});

it("has the headphones' buttons only while it is what is heard", () => {
  const buttons = new Map<string, unknown>();
  vi.stubGlobal("navigator", { mediaSession: { metadata: null, setActionHandler: (name: string, does: unknown) => buttons.set(name, does) } });
  vi.stubGlobal("MediaMetadata", class {});
  player.toggleAudio(episode);
  expect(buttons.get("pause")).toBeTypeOf("function");
  claimPlayback(new Media() as unknown as HTMLMediaElement);
  expect([player.miniPlayer().playing, buttons.get("pause"), buttons.get("play")]).toEqual([false, null, null]);
  player.toggleAudio(episode);
  expect(buttons.get("pause")).toBeTypeOf("function");
  player.playInMiniPlayer(video, { muted: true });
  expect(buttons.get("pause")).toBeNull();
  player.muteMiniPlayer();
  expect(buttons.get("pause")).toBeTypeOf("function");
  player.muteMiniPlayer();
  expect([player.miniPlayer().playing, buttons.get("pause")]).toEqual([true, null]);
  vi.stubGlobal("navigator", undefined);
});

it("keeps the reader's place when the connection is lost, and goes on once it is back", () => {
  player.toggleAudio(episode);
  sound().currentTime = 40;
  sound().dispatchEvent(new Event("timeupdate"));
  sound().dispatchEvent(new Event("error"));
  expect([player.miniPlayer().item, player.miniPlayer().playing, player.miniPlayer().time, sound().src]).toEqual([episode, false, 40, ""]);
  // Emptied, the element says it is at the start.
  sound().currentTime = 0;
  sound().dispatchEvent(new Event("timeupdate"));
  player.toggleMiniPlayer();
  sound().dispatchEvent(new Event("loadedmetadata"));
  expect([sound().src, sound().currentTime, sound().paused, player.miniPlayer().playing]).toEqual([episode.src, 40, false, true]);
  // Lost again while it is paused: it stays paused.
  sound().dispatchEvent(new Event("timeupdate"));
  player.toggleMiniPlayer();
  sound().dispatchEvent(new Event("error"));
  expect(player.miniPlayer()).toMatchObject({ item: episode, playing: false, time: 40 });
});

it("stops with the account it is from, or its post", () => {
  const theirs = { ...episode, author: "did:plc:a", page: "/thread/?uri=1" };
  player.toggleAudio(theirs);
  player.closeMediaOf({ authors: ["did:plc:b", undefined, null], page: "/thread/?uri=2" });
  expect(player.miniPlayer().item).toEqual(theirs);
  player.closeMediaOf({ authors: ["did:plc:a"] });
  expect(player.miniPlayer().item).toBeNull();
  player.toggleAudio(theirs);
  player.closeMediaOf({ page: "/thread/?uri=1" });
  expect(player.miniPlayer().item).toBeNull();
  // Without an account or a page of its own, it is nobody's.
  player.toggleAudio(episode);
  player.closeMediaOf({ authors: [undefined] });
  expect(player.miniPlayer().item).toEqual(episode);
});

it("goes on where it is when it is asked for again", () => {
  player.playInMiniPlayer(video, { at: 5 });
  picture().currentTime = 30;
  picture().dispatchEvent(new Event("timeupdate"));
  player.toggleMiniPlayer();
  player.playInMiniPlayer(video);
  expect([player.miniPlayer().time, picture().paused]).toEqual([30, false]);
});
