import { t } from "@lingui/core/macro";
import { useCallback, useEffect, useSyncExternalStore } from "react";
import { FEED_ORDERS, type FeedEntry, type FeedRules, type SourceEntry } from "../feedRules";
import { isFeedUri } from "../feedUri";
import { isHttpUrl } from "../sanitizeHtml";
import { shownName } from "../shownName";
import { API_BASE_URL, apiRequest, MemoryApiRequestError } from "./client";
import { FEED_PAGE_SIZE, requestPosts, sessionGeneration, toPosts } from "./feed";
import type { FeedPosts } from "./feeds";
import { readApiSession, subscribeToSession, useSignedInUserId } from "./session";
import type { Post } from "./types";

/**
 * The feeds the signed-in account made, kept privately on its Pod. One copy for the whole app, so Home, the Feeds page
 * and a feed's own page always agree. Memory finds their posts, on both networks.
 */
export type OwnFeed = FeedRules & { id: string; name: string; description: string | null; onHome: boolean; avatarUrl: string | null; bannerUrl: string | null; /** Its at:// address once everyone can see it; null while only its maker can. */ publishedAs: string | null };
export type FeedPerson = { name: string; handle: string | null; avatarUrl: string | null };
export type OwnFeedInput = FeedRules & { name: string; description: string; onHome: boolean; /** Their addresses on the Pod, from `sendFeedPicture`; null takes one away. */ avatar?: string | null; banner?: string | null };

const FRESH_MS = 60_000;

type State = {
  /** Null until they are known. */
  feeds: OwnFeed[] | null;
  /** The accounts in their rules, by address. */
  people: ReadonlyMap<string, FeedPerson>;
  /** Why they couldn't be read, when they couldn't. */
  problem: string | null;
};
const EMPTY: State = { feeds: null, people: new Map(), problem: null };

let state = EMPTY;
let account: number | null = null;
let readAt = -Infinity;
let reading = false;
/** Goes up with every save, so a list read before one never replaces the answer to it. */
let saves = 0;
const listeners = new Set<() => void>();

function set(next: Partial<State>) {
  state = { ...state, ...next };
  for (const listener of listeners) listener();
}

function forAccount() {
  const now = readApiSession()?.user.id ?? null;
  if (now === account) return;
  account = now;
  readAt = -Infinity;
  reading = false;
  saves += 1;
  set(EMPTY);
}
if (typeof window !== "undefined") subscribeToSession(forAccount);

type Raw = Record<string, unknown>;
const record = (value: unknown): Raw => (value && typeof value === "object" && !Array.isArray(value) ? (value as Raw) : {});
const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);

function entriesOf(value: unknown): FeedEntry[] {
  return (Array.isArray(value) ? value : []).flatMap((entry): FeedEntry[] => {
    const { type, value: its, handle, name, about } = record(entry);
    const said = text(its);
    if (!said) return [];
    if (type === "word") {
      const [item, called] = [text(record(about).id), text(record(about).name)];
      return [{ type, value: said, ...(item && called ? { about: { id: item, name: called } } : {}) }];
    }
    if (type === "list" || type === "pack" || type === "community") {
      const called = text(name);
      return [{ type, value: said, ...(called ? { name: called } : {}) }];
    }
    const at = text(handle);
    return type === "account" ? [{ type, value: said, ...(at ? { handle: at } : {}) }] : [];
  });
}

/** Memory shows a feed's own pictures, which are private on the Pod, at an address of its own. */
const pictureUrl = (value: unknown) => (typeof value === "string" && value.startsWith("/feeds/pictures/") ? `${API_BASE_URL}/v1${value}` : null);

function toOwnFeed(value: unknown): OwnFeed | null {
  const raw = record(value);
  const [id, name] = [text(raw.id), text(raw.name)];
  return id && name ? { id, name, description: text(raw.description), onHome: raw.onHome === true, avatarUrl: pictureUrl(raw.avatar), bannerUrl: pictureUrl(raw.banner), publishedAs: typeof raw.publishedAs === "string" && isFeedUri(raw.publishedAs) ? raw.publishedAs : null, include: entriesOf(raw.include), exclude: entriesOf(raw.exclude), together: raw.together === true, order: FEED_ORDERS.find((order) => order === raw.order) ?? "newest" } : null;
}

const bareHandle = (handle: string | null) => handle?.replace(/^@/, "") ?? null;

function peopleOf(value: unknown): [string, FeedPerson][] {
  return Object.entries(record(value)).map(([id, person]) => {
    const raw = record(person);
    const handle = bareHandle(text(raw.handle));
    return [id, { name: shownName(text(raw.name) ?? "") || handle || id, handle, avatarUrl: isHttpUrl(raw.avatar) ? raw.avatar : null }];
  });
}

/** Reads the account's feeds unless they were read a moment ago. */
export async function loadOwnFeeds(): Promise<void> {
  forAccount();
  if (account === null || reading || Date.now() - readAt < FRESH_MS) return;
  const askedFor = account;
  const savesBefore = saves;
  let again = false;
  reading = true;
  try {
    const data = record(record(await apiRequest("feeds/mine")).data);
    if (!Array.isArray(data.feeds)) throw new Error("Not a list of feeds");
    if (account !== askedFor) return;
    // One was saved meanwhile, so this list may lack it.
    again = saves !== savesBefore;
    if (again) return;
    readAt = Date.now();
    set({ feeds: data.feeds.map(toOwnFeed).filter((feed): feed is OwnFeed => feed !== null), people: new Map([...state.people, ...peopleOf(data.accounts)]), problem: null });
  } catch (error) {
    // Memory says what to do about a permission that is missing.
    if (account === askedFor) set({ problem: error instanceof MemoryApiRequestError && error.code === "FEEDS_ACCESS_REQUIRED" ? error.message : t`The feeds you made couldn’t be loaded.` });
  } finally {
    if (account === askedFor) {
      reading = false;
      if (again) void loadOwnFeeds();
    }
  }
}

/** Each request goes out as whoever is signed in by then: a change is only for the account whose feeds are shown. */
async function save<T>(request: () => Promise<T>, take: (answer: T) => void): Promise<T> {
  forAccount();
  const askedFor = account;
  saves += 1;
  const answer = await request();
  if (account !== askedFor) throw new Error("Another account signed in");
  saves += 1;
  take(answer);
  return answer;
}

const feedFrom = async (path: string, method: "POST" | "PATCH" | "DELETE", body?: object) => {
  const data = record(record(await apiRequest(path, { method, ...(body ? { body: JSON.stringify(body) } : {}) })).data);
  const feed = toOwnFeed(data.feed);
  if (!feed) throw new Error("Not a feed");
  return { feed, people: peopleOf(data.accounts) };
};

const takeFeed = ({ feed, people }: { feed: OwnFeed; people: [string, FeedPerson][] }) => {
  // Without the list, one feed isn't all of them: the next screen that shows them reads it.
  if (!state.feeds) readAt = -Infinity;
  const known = state.feeds?.some(({ id }) => id === feed.id);
  set({
    ...(state.feeds ? { feeds: known ? state.feeds.map((other) => (other.id === feed.id ? feed : other)) : [...state.feeds, feed] } : {}),
    people: new Map([...state.people, ...people]),
  });
};

/** Puts a picture for a feed into the account's Pod; the answer is its address there. */
export async function sendFeedPicture(file: File): Promise<string> {
  const form = new FormData();
  form.set("file", file, file.name || "picture");
  return (await apiRequest<{ url: string }>("feeds/mine/pictures", { method: "POST", body: form })).url;
}

export const createOwnFeed = async (input: OwnFeedInput): Promise<OwnFeed> => (await save(() => feedFrom("feeds/mine", "POST", input), takeFeed)).feed;

export const updateOwnFeed = async (id: string, change: Partial<OwnFeedInput>): Promise<OwnFeed> =>
  (await save(() => feedFrom(`feeds/mine/${encodeURIComponent(id)}`, "PATCH", change), takeFeed)).feed;

/** Lets everyone find and follow a feed the account made, or takes it back to only its maker. */
export const publishOwnFeed = async (id: string, everyone: boolean): Promise<OwnFeed> =>
  (await save(() => feedFrom(`feeds/mine/${encodeURIComponent(id)}/publish`, everyone ? "POST" : "DELETE"), takeFeed)).feed;

export async function deleteOwnFeed(id: string): Promise<void> {
  const forget = () => set({ feeds: state.feeds?.filter((feed) => feed.id !== id) ?? null });
  try {
    await save(() => apiRequest(`feeds/mine/${encodeURIComponent(id)}`, { method: "DELETE" }), forget);
  } catch (error) {
    // Deleted on another device already.
    if (!(error instanceof MemoryApiRequestError && error.status === 404)) throw error;
    forget();
  }
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

/** The feeds the account made: null while they are being read, `problem` when that didn't work. */
export function useOwnFeeds() {
  const { feeds, people, problem } = useSyncExternalStore(subscribe, () => state);
  const accountId = useSignedInUserId();
  useEffect(() => { void loadOwnFeeds(); }, [accountId]);
  const reload = useCallback(() => {
    readAt = -Infinity;
    void loadOwnFeeds();
  }, []);
  return { feeds, people, problem: feeds ? null : problem, reload };
}

/** Where a feed the account made opens, and where it is changed. */
export const ownFeedPath = (id: string) => `/feeds/mine/?${new URLSearchParams({ id })}`;
export const editFeedPath = (id: string) => `/feeds/edit/?${new URLSearchParams({ id })}`;
/** Where its name, pictures and who can see it are, with "Everyone" chosen: nothing is public before that is saved. */
export const publishFeedPath = (id: string) => `/feeds/edit/?${new URLSearchParams({ id, publish: "1" })}`;
/** A new feed that starts with what is in one that someone published. */
export const buildOnPath = (uri: string) => `/feeds/new/?${new URLSearchParams({ from: uri })}`;
/** A new feed that starts with one account in it. */
export const newFeedWithPath = ({ id, name, handle }: { id: string; name: string; handle: string | null }) => `/feeds/new/?${new URLSearchParams({ person: id, name, ...(handle ? { handle } : {}) })}`;
/** A new feed that starts with everyone on a list. */
export const newFeedWithListPath = ({ uri, name }: { uri: string; name: string }) => `/feeds/new/?${new URLSearchParams({ list: uri, name })}`;
export const newFeedPath = (about?: string) => `/feeds/new/${about ? `?${new URLSearchParams({ about })}` : ""}`;

export type OwnFeedPosts = FeedPosts & { /** Posts that fit but are kept out, on the way to these. */ leftOut: number; /** Lists and packs whose people are missing, as they can't be read now. */ unread: string[] };

/** One page of the posts that rules let in, in the feed's order. `why` shows with each post what it is there for. */
export async function fetchOwnFeedPosts({ include, exclude, together, order }: FeedRules, cursor?: string, why = false): Promise<OwnFeedPosts> {
  const askedIn = sessionGeneration();
  const answer = record(await requestPosts("feeds/mine/posts", { method: "POST", body: JSON.stringify({ include, exclude, together, order, limit: FEED_PAGE_SIZE, ...(cursor ? { cursor } : {}) }) }));
  const items = Array.isArray(answer.items) ? answer.items : [];
  const posts = toPosts(items, askedIn).flatMap((post, index): Post[] => {
    if (!post) return [];
    const [hereFor] = entriesOf([record(items[index]).because]);
    if (!hereFor) return [post];
    return [{ ...post, hereFor, ...(why ? { because: hereFor.type === "account" ? post.author.name : hereFor.type === "word" ? hereFor.value : hereFor.name } : {}) }];
  });
  return {
    status: "ok",
    posts,
    nextCursor: answer.hasMore === true ? text(answer.nextCursor) : null,
    arriving: answer.arriving === true ? 1 : 0,
    leftOut: typeof answer.leftOut === "number" && answer.leftOut > 0 ? Math.floor(answer.leftOut) : 0,
    unread: Array.isArray(answer.unread) ? answer.unread.filter((address): address is string => typeof address === "string") : [],
  };
}

/** What is kept of a feed's posts. Changed rules have other posts, so they are part of the key. */
export const ownFeedPosts = ({ id, include, exclude, together, order }: OwnFeed) => ({
  key: `own-feed:${id}:${JSON.stringify([include, exclude, together, order])}`,
  load: () => fetchOwnFeedPosts({ include, exclude, together, order }),
});

export type LeftOut = { posts: { post: Post; /** What keeps it out. */ by: FeedEntry }[]; nextCursor: string | null };

/** What fits the feed and stays out of it, newest first. */
export async function fetchLeftOut({ include, exclude, together }: FeedRules, cursor?: string): Promise<LeftOut> {
  const askedIn = sessionGeneration();
  const answer = record(await requestPosts("feeds/mine/posts", { method: "POST", body: JSON.stringify({ include, exclude, together, leftOut: true, limit: FEED_PAGE_SIZE, ...(cursor ? { cursor } : {}) }) }));
  const items = Array.isArray(answer.items) ? answer.items : [];
  const posts = toPosts(items, askedIn).flatMap((post, index) => {
    const [by] = entriesOf([record(items[index]).out]);
    return post && by ? [{ post, by }] : [];
  });
  return { posts, nextCursor: answer.hasMore === true ? text(answer.nextCursor) : null };
}

/** `linked`: it goes with another word of the feed. */
export type Meaning = { id: string; name: string; description: string | null; linked: boolean };

/** What a word can mean, best first, with the feed's other words to tell by. */
export async function findMeanings(word: string, beside: string[], signal?: AbortSignal): Promise<Meaning[]> {
  const { data } = record(await apiRequest(`feeds/meanings?${new URLSearchParams([["word", word], ...beside.map((other) => ["beside", other])])}`, { signal }));
  return (Array.isArray(data) ? data : []).flatMap((found): Meaning[] => {
    const raw = record(found);
    const [id, name] = [text(raw.id), text(raw.name)];
    return id && name ? [{ id, name, description: text(raw.description), linked: raw.linked === true }] : [];
  });
}

/** What its maker's app says of a published feed beyond its record. No `rules`: it was made elsewhere. What stays out of it isn't told. */
export type PublishedFeed = { rules: FeedRules | null; people: ReadonlyMap<string, FeedPerson>; bannerUrl: string | null };

async function fetchPublishedFeed(uri: string): Promise<PublishedFeed> {
  try {
    const data = record(record(await apiRequest(`feeds/published?${new URLSearchParams({ uri })}`)).data);
    return {
      rules: { include: entriesOf(data.include), exclude: [], together: data.together === true, order: FEED_ORDERS.find((order) => order === data.order) ?? "newest" },
      people: new Map(peopleOf(data.accounts)),
      bannerUrl: isHttpUrl(data.banner) ? data.banner : null,
    };
  } catch (error) {
    if (error instanceof MemoryApiRequestError && error.status === 404) return { rules: null, people: new Map(), bannerUrl: null };
    throw error;
  }
}
export const publishedFeed = (uri: string) => ({ key: `published-feed:${uri}`, load: () => fetchPublishedFeed(uri) });

/** A list, starter pack or community that can go into a feed. `by`: whose it is, null for the account's own. */
export type FoundSource = { type: SourceEntry["type"]; value: string; name: string; by: string | null; avatar: string | null; members: number | null };

/** Lists, packs or communities to add: the account's own, or the communities it follows, when nothing is typed, else what a link, an @account or a name finds. */
export async function findSources(type: SourceEntry["type"], typed: string, signal?: AbortSignal): Promise<FoundSource[]> {
  const { data } = record(await apiRequest(`feeds/sources?${new URLSearchParams({ type, ...(typed ? { q: typed } : {}) })}`, { signal }));
  return (Array.isArray(data) ? data : []).flatMap((found): FoundSource[] => {
    const raw = record(found);
    const [value, name] = [text(raw.value), text(raw.name)];
    if (!value || !name || (raw.type !== "list" && raw.type !== "pack" && raw.type !== "community")) return [];
    return [{ type: raw.type, value, name, by: text(raw.by), avatar: isHttpUrl(raw.avatar) ? raw.avatar : null, members: typeof raw.members === "number" && raw.members >= 0 ? raw.members : null }];
  });
}
