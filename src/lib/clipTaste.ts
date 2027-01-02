import { applyFeedbackEvent } from "../vendor/open-interest-clusters/bandit";
import { fetchTastes } from "./api/taste";
import { readApiSession } from "./api/session";
import type { Post } from "./api/types";
import { inOrder, vectorOf, type Orderable, type PostTaste, type Taste } from "./forYouOrder";
import { isStoredOn, storeSetting } from "./settings";

/**
 * What Clips learns from: what someone likes, reposts and saves there, and how they watch. It is kept on this device
 * alone, under the account, and nothing of it is sent anywhere. Turning it off, or signing out, erases it.
 *
 * A tap says most. Watching most of a clip, or going back to one, says something for it; leaving one soon after it
 * began, a little against it. One that never played, or was flicked past, says nothing: nobody saw it.
 *
 * A clip also comes with the videos that the same people like on Bluesky. Whether what this reader liked is among them is
 * looked up here, so Memory never learns what that was.
 */
export type Tap = "like" | "repost" | "save";
type Watching = "watch" | "skip";
/** `taps`: when each was made, ms. `watched`: the last thing watching said. `seen`: when it was last on screen. */
type Kept = PostTaste & { uri: string; author: string; seen: number; taps: Partial<Record<Tap, number>>; watched?: { said: Watching; at: number } };

export const LEARNING = "paper-clip-learning";
const KEY = "paper-clip-taste:";
const DAY_MS = 86_400_000;
/** What was tapped counts less by the day until it is gone; so does how clips were watched, sooner. */
const TAP_DAYS = 90;
const WATCH_DAYS = 30;
const MOST_KEPT = 200;
/** How much each says of other clips, from 0 to 1. */
const SAYS = { save: 1, like: 0.75, repost: 0.75, watch: 0.35, skip: 0.15 } as const;
const EVENT = { save: "save", like: "like", repost: "like", watch: "watch", skip: "skip" } as const;
/** How much of that is about who made it. */
const PERSON = 0.25;
/** Places count half as much here as on Home, so taste moves a clip twice as far: in Clips a like is meant to be heard. */
const PLACE = 0.5;
/** A clip that was watched on an earlier visit comes this many places later. */
const SEEN_PLACES = 40;

/** Most of it. A long one doesn't have to be watched to its end, or only short ones would ever count. */
const enough = (seconds: number) => 0.8 * Math.min(seconds, 60);
/** Less than this was hardly seen. */
const GLIMPSE = 0.5;
/** Left before this, it wasn't wanted. */
const soon = (seconds: number) => Math.min(3, 0.25 * seconds);

const length = (seconds: number) => (Number.isFinite(seconds) && seconds > 0 ? seconds : null);
/** Whether that much of a clip is most of it. A stream without an end never is. */
export const watchedEnough = (watched: number, seconds: number) => length(seconds) !== null && watched >= enough(seconds);
/** Whether it was left soon after it began, having been seen. */
export const leftSoon = (watched: number, seconds: number) => watched >= GLIMPSE && watched < (length(seconds) === null ? 3 : soon(seconds));

const learns = () => isStoredOn(LEARNING);
const keyOfAccount = () => {
  const id = readApiSession()?.user.id;
  return id === undefined ? null : `${KEY}${id}`;
};

let held: { key: string; clips: Map<string, Kept> } | null = null;
let timer = 0;

const isKept = (value: unknown): value is Kept => {
  const one = value as Partial<Kept> | null;
  return typeof one?.uri === "string" && typeof one.author === "string" && typeof one.seen === "number" && Array.isArray(one.about) && typeof one.taps === "object" && one.taps !== null;
};

function clipsKept(): Map<string, Kept> {
  const key = keyOfAccount();
  if (!key || !learns()) return new Map();
  if (held?.key === key) return held.clips;
  write();
  let list: unknown = null;
  try {
    list = JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    // As if there were none.
  }
  held = { key, clips: new Map((Array.isArray(list) ? list.filter(isKept) : []).map((one) => [one.uri, one])) };
  return held.clips;
}

const lastOf = ({ taps, watched }: Kept) => Math.max(0, ...Object.values(taps).map((at) => at + TAP_DAYS * DAY_MS), watched ? watched.at + WATCH_DAYS * DAY_MS : 0);

/** Writes what is held. Those that no longer say anything go, and where there are too many, those that say it the least long. */
function write() {
  window.clearTimeout(timer);
  timer = 0;
  if (!held) return;
  const now = Date.now();
  const list = [...held.clips.values()].filter((one) => Math.max(lastOf(one), one.seen + WATCH_DAYS * DAY_MS) > now)
    .sort((a, b) => lastOf(b) - lastOf(a) || b.seen - a.seen).slice(0, MOST_KEPT);
  held.clips = new Map(list.map((one) => [one.uri, one]));
  try {
    if (list.length) localStorage.setItem(held.key, JSON.stringify(list));
    else localStorage.removeItem(held.key);
  } catch {
    // No room: it counts for this visit only.
  }
}
if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => { if (timer) write(); });
  // Another tab changed it, or erased it: what this one holds is old, and mustn't bring back what was erased.
  window.addEventListener("storage", ({ key }) => {
    if (key !== null && key !== held?.key) return;
    window.clearTimeout(timer);
    timer = 0;
    held = null;
  });
}

function change(post: Post, by: (kept: Kept, now: number) => void) {
  const uri = post.live?.uri;
  const author = post.author.id ?? post.author.handle;
  if (!uri || !author || !learns() || !keyOfAccount()) return;
  const clips = clipsKept();
  const now = Date.now();
  const before = clips.get(uri);
  const kept: Kept = before ?? { uri, author, numbers: null, about: [], seen: now, taps: {} };
  const taste = tasteOfClip(post);
  if (taste && (taste.numbers || !kept.numbers)) Object.assign(kept, { numbers: taste.numbers, about: taste.about, near: taste.near ?? kept.near });
  kept.seen = now;
  by(kept, now);
  clips.set(uri, kept);
  timer ||= window.setTimeout(write, 1000);
}

/** The reader liked, reposted or saved a clip, or took that back. */
export function noteTap(post: Post, tap: Tap, on: boolean) {
  change(post, ({ taps }, now) => {
    if (on) taps[tap] = now;
    else delete taps[tap];
  });
}

/** What watching a clip said. Once it was watched, leaving it soon another time says nothing. */
export function noteWatching(post: Post, said: Watching) {
  change(post, (kept, at) => { if (said === "watch" || kept.watched?.said !== "watch") kept.watched = { said, at }; });
}

/** It was on screen and played. */
export const noteSeen = (post: Post) => change(post, () => undefined);

/** The clips that were on screen and played, by address. */
export const clipsSeen = (): ReadonlySet<string> => new Set(clipsKept().keys());

export function eraseClipTaste({ all = false } = {}) {
  window.clearTimeout(timer);
  timer = 0;
  held = null;
  const mine = keyOfAccount();
  try {
    for (const key of Object.keys(localStorage)) if (all ? key.startsWith(KEY) : key === mine) localStorage.removeItem(key);
  } catch {
    // There is nothing kept then.
  }
}

export function setClipLearning(on: boolean) {
  if (!on) eraseClipTaste();
  storeSetting(LEARNING, on ? "on" : "off");
}

/** What a post is about, asked for later where its page came before that was known. */
const learnt = new Map<string, PostTaste>();
const asked = new Map<string, number>();
const MOST_ASKS = 3;
const AT_ONCE = 50;
export const tasteOfClip = (post: Post): PostTaste | null => learnt.get(post.live?.uri ?? "") ?? post.live?.taste ?? null;

/** Asks what these clips mean, for those not known yet. Never throws: without it, hashtags and authors are left. */
export async function learnMeanings(posts: readonly Post[]): Promise<void> {
  const open = posts.flatMap((post) => {
    const uri = post.live?.uri;
    return uri && !tasteOfClip(post)?.numbers && (asked.get(uri) ?? 0) < MOST_ASKS ? [uri] : [];
  }).slice(0, AT_ONCE);
  if (!open.length) return;
  for (const uri of open) asked.set(uri, (asked.get(uri) ?? 0) + 1);
  try {
    const { tastes, complete } = await fetchTastes(open);
    const clips = clipsKept();
    for (const [uri, taste] of tastes) {
      if (!taste.numbers) continue;
      if (learnt.size >= 1000) learnt.delete(learnt.keys().next().value!);
      learnt.set(uri, taste);
      const kept = clips.get(uri);
      if (kept) Object.assign(kept, taste);
    }
    // All were read: those without numbers have none.
    if (complete) for (const uri of open) asked.set(uri, MOST_ASKS);
    if (asked.size > 2000) asked.clear();
  } catch {
    // They are asked for again with the next ones.
  }
}

const clamp = (value: number) => Math.max(-1, Math.min(1, value));

/** What a clip says of others now, and how much; null when nothing. */
function saidOf(one: Kept, now: number): { said: Tap | Watching; at: number; weight: number } | null {
  const tap = (["save", "like", "repost"] as const).find((name) => one.taps[name] !== undefined);
  const said = tap ?? one.watched?.said;
  const at = tap ? one.taps[tap]! : one.watched?.at;
  if (!said || at === undefined) return null;
  const weight = Math.min(1, 1 - (now - at) / ((tap ? TAP_DAYS : WATCH_DAYS) * DAY_MS)) * SAYS[said];
  return weight > 0 ? { said, at, weight } : null;
}

/** The reader's taste in Clips: what they asked for more and less of anywhere, with what they did here. Null when there is nothing. */
export function clipTaste(chosen: Taste | null, now = Date.now()): Taste | null {
  const kept = [...clipsKept().values()].flatMap((one) => {
    const said = saidOf(one, now);
    return said ? [{ ...one, ...said }] : [];
  }).sort((a, b) => a.at - b.at);
  if (!kept.length) return chosen;
  const taste: Taste = chosen
    ? { ...chosen, more: [...chosen.more], less: [...chosen.less], about: new Map(chosen.about), people: new Map(chosen.people) }
    : { more: [], less: [], about: new Map(), interests: new Set(), people: new Map(), days: TAP_DAYS };
  for (const { said, at, weight, numbers, about, author } of kept) {
    const against = said === "skip";
    const vector = vectorOf(numbers);
    if (vector) taste[against ? "less" : "more"].push({ vector, weight });
    for (const name of about) taste.about.set(name, applyFeedbackEvent(taste.about.get(name), EVENT[said], { now: at, halfLifeMs: (taste.days / 2) * DAY_MS }));
    taste.people.set(author, clamp((taste.people.get(author) ?? 0) + (against ? -1 : 1) * weight * PERSON));
  }
  return taste;
}

/**
 * So close to what the reader likes that it couldn't count for more. Measured on 24 Bluesky videos on Jan 2 2027: about
 * 0.12 between two on one subject, 0.01 between others.
 */
const CLOSE = 0.15;
/** For each clip, from 0 to 1, how much the people who like what the reader likes here like it too. */
function sharedWith(posts: readonly Post[], now = Date.now()): number[] {
  const liked = [...clipsKept().values()].flatMap((one) => { const said = saidOf(one, now); return said && said.said !== "skip" ? [{ ...one, weight: said.weight }] : []; });
  return posts.map((post) => {
    const uri = post.live?.uri;
    const near = new Map(tasteOfClip(post)?.near);
    const close = liked.reduce((sum, one) => sum + (one.uri === uri ? 0 : one.weight * Math.max(near.get(one.uri) ?? 0, one.near?.find(([other]) => other === uri)?.[1] ?? 0)), 0);
    return Math.min(1, close / CLOSE);
  });
}

const orderable = (post: Post, index: number, seen: ReadonlySet<string>, shared = 0): Orderable & { post: Post } => ({
  id: post.id, at: -index, place: PLACE * (index + (seen.has(post.live?.uri ?? "") ? SEEN_PLACES : 0)), author: post.author.id ?? post.author.handle, taste: tasteOfClip(post), shared, post,
});

/** The next clips to show, of all there are (newest first), after those `listed`. */
export function nextClips(posts: readonly Post[], listed: readonly string[], count: number, taste: Taste | null, seen: ReadonlySet<string>): Post[] {
  const shared = sharedWith(posts);
  const rows = new Map(posts.map((post, index) => [post.id, orderable(post, index, seen, shared[index])]));
  const taken = new Set(listed);
  const open = [...rows.values()].filter(({ id }) => !taken.has(id));
  const nothing: Taste = { more: [], less: [], about: new Map(), interests: new Set(), people: new Map(), days: TAP_DAYS };
  // Without anything learnt the order is still by place, so those seen before come later.
  return inOrder(open, taste ?? nothing, listed.slice(-2).flatMap((id) => rows.get(id) ?? [])).slice(0, count).map(({ post }) => post);
}
