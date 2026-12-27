import { t } from "@lingui/core/macro";
import { useSyncExternalStore } from "react";
import { f7 } from "framework7-react";
import { retryDelay } from "./mediaRetry";
import { go } from "./nav";
import { toast } from "./toast";
import type { MediaCaptions } from "./api/types";
import { attachVideo, claimPlayback, releasePlayback, type Heard } from "./videoSource";
import { connectYouTube, type YouTubeRemote } from "./youtube";

// The mini player (design: Paper v3.dc.html, "Picture in picture"): what plays in it goes on whatever page or tab is
// opened. A video moves into it from its post or from Clips; episodes and posts' audio always play in it. There is one
// element for each kind, kept for as long as the app runs: iOS lets an element that a tap has started once play again.
// A video on YouTube plays there too, in YouTube's own player, which the component puts on the page.

export type MediaItem = {
  kind: "video" | "audio" | "youtube";
  /** The file or stream; for a video that has to be looked up, or is on YouTube, its page. */
  src: string;
  title: string;
  by?: string;
  /** The account whose post it is in: muting or blocking that account closes it. */
  author?: string;
  /** A video's still, or an episode's artwork. */
  image?: string;
  loop?: boolean;
  /** Those that came with its post; a stream brings its own. */
  captions?: MediaCaptions[];
  /** Where "Back to post" leads in the app... */
  page?: string;
  /** ...or on the web. */
  link?: string;
  /** From Clips, which "Back to post" returns to. */
  clip?: boolean;
};

export type MiniPlayer = { item: MediaItem | null; playing: boolean; loading: boolean; muted: boolean; time: number; duration: number; rate: number };
type Place = { src: string; time: number; muted: boolean; /** Paused in the mini player, it stays so. */ playing: boolean };

const NOTHING: MiniPlayer = { item: null, playing: false, loading: false, muted: false, time: 0, duration: 0, rate: 1 };
let state = NOTHING;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
function set(change: Partial<MiniPlayer>) {
  state = { ...state, ...change };
  listeners.forEach((listener) => listener());
}

export const miniPlayer = () => state;
export const useMiniPlayer = () => useSyncExternalStore(subscribe, miniPlayer, miniPlayer);
/** Whether this file is in the mini player now. */
export const useInMiniPlayer = (src: string) => {
  const here = () => state.item?.src === src;
  return useSyncExternalStore(subscribe, here, here);
};

let elements: { video: HTMLVideoElement; audio: HTMLAudioElement } | null = null;
let release: (() => void) | undefined;
/** Counts what was put in: an answer for something since replaced is left alone. */
let turn = 0;

function players() {
  if (elements) return elements;
  const video = document.createElement("video");
  video.playsInline = true;
  video.className = "pointer-events-none absolute inset-0 h-full w-full object-cover";
  const audio = document.createElement("audio");
  heard = { video: heardAs(video), audio: heardAs(audio) };
  for (const element of [video, audio]) {
    const mine = () => state.item !== null && current() === element;
    const on = (names: string[], listener: () => void) => names.forEach((name) => element.addEventListener(name, () => { if (mine()) listener(); }));
    // Muted, it leaves the lock screen and headphones to what is heard, also when it had them.
    const claim = () => {
      claimPlayback(heard[element === video ? "video" : "audio"], { apart: true });
      describe(element.muted ? null : state.item);
    };
    on(["play"], () => {
      set({ playing: true });
      claim();
    });
    on(["pause", "ended"], () => set({ playing: waiting?.goOn ?? false }));
    on(["playing", "canplay"], () => {
      failures = 0;
      set({ loading: false });
    });
    on(["waiting"], () => set({ loading: true }));
    on(["play", "seeked", "durationchange", "ratechange"], () => showPosition(element));
    // Emptied while the connection is lost, it says 0; the reader's place is kept.
    on(["timeupdate", "durationchange", "seeked"], () => !again && set({ time: element.currentTime, duration: Number.isFinite(element.duration) ? element.duration : 0 }));
    on(["volumechange"], () => {
      set({ muted: element.muted });
      if (!element.paused) claim();
    });
    // Taking the file away again is an error event too, on an element without one.
    on(["error"], () => { if (element.getAttribute("src")) failed(); });
  }
  return (elements = { video, audio });
}

/** How each takes its turn at being heard. What stops it for something else gets the lock screen and headphones too. */
let heard: Record<"video" | "audio", Heard>;
const heardAs = (element: HTMLMediaElement): Heard => ({
  get muted() { return element.muted; },
  pause: () => {
    if (element !== current()) return element.pause();
    play(false);
    describe(null);
  },
});

const current = (): HTMLMediaElement | null => (state.item && state.item.kind !== "youtube" ? players()[state.item.kind] : null);
/** YouTube's player, while it is on the page. */
let youtube: YouTubeRemote | null = null;
/** The reader left the video that is in it, rather than moving it here: it goes back when they do. */
let movedItself = false;
/** What to do when what is in it can't be played: ask again, or give up. */
let failed: () => void = fail;
let failures = 0;
/** MediaError.MEDIA_ERR_DECODE */
const DECODING = 3;
/** Set until it has something to play (its address is looked up, its player loads, its file is asked for again): whether it plays then. */
let waiting: { goOn: boolean } | null = null;
/** Set while the connection is lost: loads it again from where it was. */
let again: (() => void) | null = null;
if (typeof window !== "undefined") window.addEventListener("online", () => { if (againItself) again?.(); });
/** It was playing when the connection went, so it goes on by itself once that is back. */
let againItself = false;
const offline = () => typeof navigator !== "undefined" && navigator.onLine === false;
/** The picture, for the mini player to show. */
export const miniPlayerVideo = () => players().video;

/** A start the browser refuses waits for a tap on Play; one that is given up because the address came is no news. */
const start = (element: HTMLMediaElement) => void element.play().catch((error: unknown) => {
  if (error instanceof DOMException && error.name === "NotAllowedError" && element === current()) set({ playing: false, loading: false });
});

function fail() {
  const item = state.item;
  closeMiniPlayer();
  if (item && offline()) toast(t`You’re offline. Try again once you’re connected.`);
  else if (item) toast(cannotPlay(item));
}

function empty() {
  turn += 1;
  movedItself = false;
  waiting = null;
  again = null;
  release?.();
  release = undefined;
  if (state.item && state.item.kind !== "youtube" && elements) releasePlayback(heard[state.item.kind]);
}

function cannotPlay({ kind, link }: MediaItem) {
  if (kind !== "audio") return link ? t`This video can’t be played here. Open its page instead.` : t`This video can’t be played here.`;
  return link ? t`This episode can’t be played here. Open its page instead.` : t`This audio can’t be played here.`;
}

/**
 * Puts something in the mini player and plays it; what was in it stops. Call it from a tap, which browsers ask for.
 * `find` looks up where the video is.
 */
export function playInMiniPlayer(item: MediaItem, { at = 0, muted = false, find }: { at?: number; muted?: boolean; find?: () => Promise<string> } = {}) {
  // It is in there already: it goes on where it is.
  if (state.item?.src === item.src && state.item.kind === item.kind && state.item.clip === item.clip) return play(true);
  empty();
  const mine = turn;
  describe(null);
  set({ ...NOTHING, item, muted, time: at, loading: true });
  // It starts by itself once it is on the page, or, where the browser wants a tap on it, when it is tapped.
  if (item.kind === "youtube") return;
  const element = players()[item.kind];
  const rate = item.kind === "audio" ? audioRate() : 1;
  element.defaultPlaybackRate = rate;
  element.playbackRate = rate;
  set({ rate });
  element.muted = muted;
  element.loop = item.loop === true;
  // Starts once it has something to play. Asked for now, while the tap still counts, also when the address comes later.
  start(element);
  failures = 0;
  failed = fail;
  const load = (src: string, from = at, wanted = true) => {
    // Paused in the meantime, by the reader or for something else that is heard, it stays so.
    const wait = waiting = { goOn: wanted };
    const begin = () => {
      if (mine !== turn) return;
      waiting = null;
      if (wait.goOn) return start(element);
      element.pause();
      set({ loading: false, playing: false });
    };
    failed = () => {
      // Our media pipeline may still be fetching it from its server: then it is asked for again.
      const delay = retryDelay(src, ++failures);
      const time = state.time || from;
      if (delay === null) {
        // What has played is there and can be played, unless its data is broken: then it is the connection. The reader
        // keeps their place, and it goes on when they tap Play, or by itself once the device is connected again.
        if (element.error?.code === DECODING || !(time > 0 || offline())) return fail();
        againItself = waiting?.goOn ?? state.playing;
        waiting = null;
        element.pause();
        release?.();
        release = undefined;
        again = () => {
          again = null;
          set({ loading: true, playing: true });
          load(src, time);
        };
        set({ playing: false, loading: false, time });
        toast(t`The connection was lost. Tap Play to go on.`);
        return;
      }
      const wait = waiting = { goOn: waiting?.goOn ?? !element.paused };
      set({ loading: true, playing: wait.goOn });
      setTimeout(() => {
        if (mine !== turn) return;
        release?.();
        load(src, time, wait.goOn);
      }, delay);
    };
    if (from > 0) element.addEventListener("loadedmetadata", () => { if (mine === turn) element.currentTime = from; }, { once: true });
    if (item.kind === "video") {
      release = attachVideo(element as HTMLVideoElement, src, { ready: begin, failed: () => { if (mine === turn) failed(); } });
    } else {
      element.src = src;
      begin();
      release = () => {
        element.pause();
        element.removeAttribute("src");
        element.load();
      };
    }
  };
  if (!find) return load(item.src);
  const wait = waiting = { goOn: true };
  find().then((src) => {
    if (mine !== turn) return;
    load(src, at, wait.goOn);
  }, () => { if (mine === turn) fail(); });
}

/** The component has put YouTube's player on the page. Returns what lets go of it. */
export function youtubeOnPage(frame: HTMLIFrameElement): () => void {
  const mine = turn;
  const remote = connectYouTube(frame, {
    news: (news) => {
      if (mine !== turn) return;
      const was = state;
      set(news);
      sound.muted = state.muted;
      if (state.playing && (!was.playing || was.muted !== state.muted)) claimPlayback(sound, { apart: true });
    },
    failed: () => { if (mine === turn) fail(); },
  });
  /** It takes its turn at being heard like any other. */
  const sound = { muted: false, pause: remote.pause };
  youtube = remote;
  // The player shows for itself that it loads, and that it waits for a tap.
  set({ loading: false });
  return () => {
    remote.disconnect();
    releasePlayback(sound);
    if (youtube === remote) youtube = null;
  };
}

/**
 * For a video that is left while it is heard: moves it here, unless the reader put something else in themselves, whose
 * place would be lost. Says whether it did.
 */
export function followReader(item: MediaItem, at: number): boolean {
  if (state.item && !movedItself) return false;
  playInMiniPlayer(item, { at });
  movedItself = true;
  return true;
}

/** The reader is back at a video that followed them: takes it out while it plays, to go on in its place. */
export function comeBack(src: string): Place | null {
  return movedItself && state.playing && state.item?.src === src ? takeOut() : null;
}

/** Whether the browser may start the picture without a tap; see `readyToFollow`. */
let ready = false;
/** Call from a tap on a video: iOS then lets the mini player go on with it, when it is left later without one. */
export function readyToFollow() {
  if (ready || state.item) return;
  ready = true;
  const { video } = players();
  void video.play().catch(() => undefined);
  video.pause();
}

export function closeMiniPlayer() {
  if (!state.item) return;
  empty();
  set(NOTHING);
  describe(null);
}

/** Closes what came from a post of one of these accounts, or from the post at this address in the app. */
export function closeMediaOf({ authors = [], page }: { authors?: Array<string | null | undefined>; page?: string }) {
  const { item } = state;
  if (item && ((item.author && authors.includes(item.author)) || (page && item.page === page))) closeMiniPlayer();
}

/** Closes it if one of these is in it. */
export function closeMedia(...sources: Array<string | undefined>) {
  if (state.item && sources.includes(state.item.src)) closeMiniPlayer();
}

export function toggleMiniPlayer() {
  if (state.item?.kind === "youtube") return play(!state.playing);
  const element = current();
  if (element) play(waiting ? !waiting.goOn : element.paused);
}

function play(on: boolean) {
  if (again) {
    againItself = on;
    if (on) again();
    return;
  }
  if (youtube) return on ? youtube.play() : youtube.pause();
  const element = current();
  if (waiting) {
    waiting.goOn = on;
    set({ playing: on });
  }
  if (on && element) start(element);
  else element?.pause();
}

/** Plays it, or pauses it if it is what plays. */
export function toggleAudio(item: MediaItem) {
  if (state.item?.src === item.src) toggleMiniPlayer();
  else playInMiniPlayer(item);
}

export function muteMiniPlayer() {
  youtube?.mute(!state.muted);
  const element = current();
  if (element) element.muted = !element.muted;
}

export function seekMiniPlayer(time: number) {
  const element = current();
  if (youtube && state.duration) youtube.seek(Math.max(0, Math.min(state.duration, time)));
  if (!element || !Number.isFinite(element.duration)) return;
  const to = Math.max(0, Math.min(element.duration, time));
  element.currentTime = to;
  // Said at once: over a slow connection it takes a while to get there, and that is where to go on if it is lost.
  set({ time: to });
}

export const skipMiniPlayer = (seconds: number) => seekMiniPlayer((current()?.currentTime ?? state.time) + seconds);

/** As podcast apps have it: a little back to hear a sentence again, further on past what isn't wanted. */
export const BACK = -15;
export const forwardFor = (kind: MediaItem["kind"]) => (kind === "audio" ? 30 : 15);

const RATES = [1, 1.25, 1.5, 1.75, 2, 0.75];
const RATE_KEY = "paper-playback-rate";

/** Episodes start at the speed the last one was listened to. */
function audioRate(): number {
  try {
    const kept = Number(localStorage.getItem(RATE_KEY));
    return RATES.includes(kept) ? kept : 1;
  } catch {
    return 1;
  }
}

export function nextRate() {
  const element = current();
  if (!element || !state.item) return;
  const rate = RATES[(RATES.indexOf(state.rate) + 1) % RATES.length]!;
  // The default is what a file loaded again starts with.
  element.defaultPlaybackRate = rate;
  element.playbackRate = rate;
  set({ rate });
  if (state.item.kind !== "audio") return;
  try {
    localStorage.setItem(RATE_KEY, String(rate));
  } catch {
    // It holds for this episode.
  }
}

/** Takes a video out, to go on where it was in its own place. */
export function takeOut(): Place | null {
  if (state.item?.kind !== "video") return null;
  const place = { src: state.item.src, time: state.time, muted: state.muted, playing: state.playing };
  closeMiniPlayer();
  return place;
}

/** A video in a page that can take over from the mini player. */
type InPage = { src: string; clip: boolean; shown: () => boolean; resume: (place: Place) => void };
const inPage = new Set<InPage>();
/** For the page "Back to post" is opening: until its video is there and in sight, the mini player plays on. */
let expected: { src: string; until: number } | null = null;
const OPENING_MS = 15_000;

export function offerPlace(place: InPage): () => void {
  inPage.add(place);
  return () => void inPage.delete(place);
}

/** The video "Back to post" is opening the post of: among several files, that one is shown first. */
export const awaitedVideo = () => (expected && Date.now() < expected.until && state.item?.src === expected.src ? expected.src : null);

/** Call when a post's video comes into sight: takes it out if "Back to post" was tapped for it, to go on in its place. */
export function arrive(src: string): Place | null {
  if (awaitedVideo() !== src) return null;
  expected = null;
  return takeOut();
}

/** Back in Clips: the clip that was moved out goes on in its place, if it is still the one there. */
export function returnClip(): boolean {
  if (!state.item?.clip) return false;
  const place = [...inPage].find(({ clip, src }) => clip && src === state.item?.src);
  const from = place && takeOut();
  if (from) place.resume(from);
  return Boolean(from);
}

/** "Back to post": opens where it came from. A video goes on there; audio stays in the mini player. */
export function openFromMiniPlayer() {
  const { item } = state;
  if (!item) return;
  if (item.clip && returnClip()) return void f7.tab.show("#view-clips");
  if (!item.page) {
    if (item.link) window.open(item.link, "_blank", "noopener,noreferrer");
    return;
  }
  const already = f7.views.current.router.currentRoute.url === item.page;
  // One that was looked up has only a link in its post, no place to go on in: it stays in the mini player.
  if (item.kind === "video" && item.src !== item.link) {
    const place = already ? [...inPage].find(({ src, clip, shown }) => !clip && src === item.src && shown()) : undefined;
    // On its page with the video out of sight, or under a cover: it stays where it can be seen.
    if (already && !place) return;
    const from = place && takeOut();
    if (from) place.resume(from);
    else expected = { src: item.src, until: Date.now() + OPENING_MS };
  }
  if (!already) go(item.page);
}

/** What the lock screen and headphones show and control. */
function describe(item: MediaItem | null) {
  if (typeof navigator === "undefined" || !("mediaSession" in navigator) || typeof MediaMetadata === "undefined") return;
  const session = navigator.mediaSession;
  session.metadata = item && new MediaMetadata({ title: item.title, artist: item.by ?? "", artwork: item.image ? [{ src: item.image }] : [] });
  const actions: Array<[MediaSessionAction, MediaSessionActionHandler]> = [
    ["play", () => play(true)],
    ["pause", () => play(false)],
    ["stop", closeMiniPlayer],
    ["seekbackward", () => skipMiniPlayer(BACK)],
    ["seekforward", () => skipMiniPlayer(forwardFor(item?.kind ?? "audio"))],
    ["seekto", ({ seekTime }) => { if (seekTime !== undefined) seekMiniPlayer(seekTime); }],
  ];
  for (const [action, handler] of actions) {
    try {
      session.setActionHandler(action, item && handler);
    } catch {
      // Not one this browser knows.
    }
  }
}

/** Where it is, for the line on the lock screen, which moves on by itself from there. */
function showPosition(element: HTMLMediaElement) {
  if (typeof navigator === "undefined" || !navigator.mediaSession?.metadata || !(element.duration > 0)) return;
  try {
    if (Number.isFinite(element.duration)) navigator.mediaSession.setPositionState({ duration: element.duration, playbackRate: element.playbackRate, position: Math.min(element.currentTime, element.duration) });
  } catch {
    // Not one this browser knows; the buttons work without it.
  }
}

/** 0:42, 41:18, 1:05:09. */
export function clock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  const two = (value: number) => String(value).padStart(2, "0");
  return whole < 3600 ? `${Math.floor(whole / 60)}:${two(whole % 60)}` : `${Math.floor(whole / 3600)}:${two(Math.floor(whole / 60) % 60)}:${two(whole % 60)}`;
}
