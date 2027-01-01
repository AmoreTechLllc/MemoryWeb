import { applyFeedbackEvent, scoreBanditState, type BanditArmState } from "../vendor/open-interest-clusters/bandit";
import type { TasteEvent, TasteReason } from "./api/taste";

/**
 * Orders For You on this device by what the reader wants more and less like. Nothing of it is sent anywhere.
 *
 * Posts come newest first, and taste moves each up or down from its place there by REACH at most. So a post is never
 * hidden, only later: no more than twice REACH older ones, those moved up as far, can come before it. How much depends on
 *  - how close its meaning is to the closest posts marked "more", against those marked "less";
 *  - what it is about (Wikidata items, hashtags, interests, categories), learned by Open Interest Clusters;
 *  - who wrote it, when a choice was about the person.
 * One choice is a nudge: closeness counts more as there are more of them, and each fades until it is gone.
 */

/** What is known of a post: see Memory's services/postMeanings. */
export type PostTaste = { numbers: string | null; about: string[] };
export type KnownChoice = PostTaste & { post: string; event: TasteEvent; reason: TasteReason | null; at: string; author: string };
export type Orderable = { id: string; /** ms */ at: number; author: string; taste: PostTaste | null; /** Its place in the whole feed, from 0 for the newest, when these are only some of it. */ place?: number };

/** How many places taste can move a post. */
const REACH = 20;
/** The marked posts closest to one that are looked at, as in the trial this comes from. */
const CLOSEST = 3;
/** Posts of one feed are often all about as close to a choice: differences smaller than this say little. */
const LEAST_SPREAD = 0.03;
const MOST_IN_A_ROW = 2;
const NUMBERS = 256;
const DAY_MS = 86_400_000;
const PARTS = { meaning: 0.6, about: 0.4, person: 0.5, maybePerson: 0.2, interest: 0.25 };

const vectors = new Map<string, Float32Array | null>();
/** The numbers at length 1; null for none, or something else. */
function vectorOf(numbers: string | null): Float32Array | null {
  if (!numbers) return null;
  let vector = vectors.get(numbers);
  if (vector !== undefined) return vector;
  vector = null;
  try {
    const bytes = atob(numbers);
    if (bytes.length === NUMBERS) {
      const values = Float32Array.from(bytes, (byte) => (byte.charCodeAt(0) << 24) >> 24);
      const length = Math.hypot(...values);
      if (length > 0) vector = values.map((value) => value / length);
    }
  } catch {
    // Not base64: as if it weren't known.
  }
  if (vectors.size >= 2000) vectors.delete(vectors.keys().next().value!);
  vectors.set(numbers, vector);
  return vector;
}

function closeness(a: Float32Array, b: Float32Array) {
  let sum = 0;
  for (let i = 0; i < NUMBERS; i += 1) sum += a[i] * b[i];
  return sum;
}

type Marked = { vector: Float32Array; weight: number };
export type Taste = {
  more: Marked[];
  less: Marked[];
  about: Map<string, BanditArmState>;
  interests: ReadonlySet<string>;
  people: Map<string, number>;
  days: number;
};

/** What the choices say together. Null when there is nothing to order by. */
export function tasteFrom(choices: readonly KnownChoice[], interests: readonly string[], days: number, now = Date.now()): Taste | null {
  const taste: Taste = { more: [], less: [], about: new Map(), interests: new Set(interests.map((id) => `interest:${id}`)), people: new Map(), days };
  const inOrder = choices.map((choice) => ({ ...choice, when: Date.parse(choice.at) })).filter(({ when }) => Number.isFinite(when)).sort((a, b) => a.when - b.when);
  for (const { event, reason, author, numbers, about, when } of inOrder) {
    const weight = Math.min(1, 1 - (now - when) / (days * DAY_MS));
    // "Just this post" says nothing of others.
    if (weight <= 0 || reason === "post") continue;
    if (reason !== "person") {
      const vector = vectorOf(numbers);
      if (vector) taste[event].push({ vector, weight });
      for (const name of about) taste.about.set(name, applyFeedbackEvent(taste.about.get(name), event === "more" ? "open" : "dismiss", { now: when, halfLifeMs: (days / 2) * DAY_MS }));
    }
    if (reason !== "topic") {
      const change = (event === "more" ? 1 : -1) * weight * (reason === "person" ? PARTS.person : PARTS.maybePerson);
      taste.people.set(author, Math.max(-1, Math.min(1, (taste.people.get(author) ?? 0) + change)));
    }
  }
  return taste.more.length || taste.less.length || taste.about.size || taste.people.size || taste.interests.size ? taste : null;
}

/** How close a post is to the closest of these, those that faded counting less. */
function near(vector: Float32Array, marked: readonly Marked[]): number {
  if (!marked.length) return 0;
  const top = marked.map((one) => ({ weight: one.weight, close: closeness(vector, one.vector) })).sort((a, b) => b.close * b.weight - a.close * a.weight).slice(0, CLOSEST);
  return top.reduce((sum, { close, weight }) => sum + close * weight, 0) / top.length;
}

const clamp = (value: number) => Math.max(-1, Math.min(1, value));

/** From -1, much less like this, to 1, much more, for each of the posts. */
export function scores(posts: readonly Orderable[], taste: Taste, now = Date.now()): number[] {
  const close = posts.map(({ taste: known }) => {
    const vector = vectorOf(known?.numbers ?? null);
    return vector && near(vector, taste.more) - near(vector, taste.less);
  });
  const told = close.filter((value) => value !== null);
  const middle = told.reduce((sum, value) => sum + value, 0) / Math.max(1, told.length);
  const spread = Math.max(LEAST_SPREAD, Math.sqrt(told.reduce((sum, value) => sum + (value - middle) ** 2, 0) / Math.max(1, told.length)));
  const marks = [...taste.more, ...taste.less].reduce((sum, { weight }) => sum + weight, 0);
  const sure = marks / (marks + 2);
  const learned = (name: string) => {
    const state = taste.about.get(name);
    return (state ? 2 * scoreBanditState(state, 1, 0, { now, halfLifeMs: (taste.days / 2) * DAY_MS }) - 1 : 0) + (taste.interests.has(name) ? PARTS.interest : 0);
  };
  return posts.map(({ author, taste: known }, index) => {
    const value = close[index];
    const meaning = value === null ? 0 : clamp((value - middle) / (2 * spread)) * sure;
    const about = (known?.about ?? []).map(learned);
    return clamp(PARTS.meaning * meaning + PARTS.about * clamp(Math.max(0, ...about) + Math.min(0, ...about)) + (taste.people.get(author) ?? 0));
  });
}

/** Whether these are all about one thing: the same item, hashtag, interest or category. */
const sameTopic = ([first, ...others]: readonly Orderable[]) => Boolean(first.taste?.about.some((name) => others.every(({ taste }) => taste?.about.includes(name))));

/** The posts in the order to read them, after those in `before`, of which the last decide how many of a kind can follow. */
export function inOrder<T extends Orderable>(posts: readonly T[], taste: Taste | null, before: readonly Orderable[] = [], now = Date.now()): T[] {
  const newest = [...posts].sort((a, b) => b.at - a.at);
  if (!taste) return newest;
  const score = scores(newest, taste, now);
  const left = newest.map((post, index) => ({ post, place: (post.place ?? index) - score[index] * REACH })).sort((a, b) => a.place - b.place).map(({ post }) => post);
  const out: T[] = [];
  const last: Orderable[] = before.slice(-MOST_IN_A_ROW);
  while (left.length) {
    const tooMany = (post: Orderable) => last.length === MOST_IN_A_ROW
      && (last.every(({ author }) => author === post.author) || sameTopic([post, ...last]));
    const next = left.splice(Math.max(0, left.findIndex((post) => !tooMany(post))), 1)[0];
    out.push(next);
    last.push(next);
    if (last.length > MOST_IN_A_ROW) last.shift();
  }
  return out;
}

/** Newer posts put into a list being read, whose own order stays: on top, or further down the less they are wanted. */
export function withNewer<T extends Orderable>(rows: readonly T[], newer: readonly T[], taste: Taste | null, now = Date.now()): T[] {
  const listed = new Set(rows.map(({ id }) => id));
  const fresh = newer.filter(({ id }) => !listed.has(id)).sort((a, b) => b.at - a.at);
  const score = taste ? scores([...fresh, ...rows], taste, now) : [];
  const placed = fresh.map((post, index) => ({ post, before: Math.min(rows.length, Math.max(0, Math.round(-(score[index] ?? 0) * REACH))), score: score[index] ?? 0 }))
    .sort((a, b) => b.score - a.score || b.post.at - a.post.at);
  return [...rows, null].flatMap((row, index) => [...placed.filter(({ before }) => before === index).map(({ post }) => post), ...(row ? [row] : [])]);
}
