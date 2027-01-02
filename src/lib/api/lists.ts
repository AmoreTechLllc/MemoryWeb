import { t } from "@lingui/core/macro";
import { useCallback, useEffect, useSyncExternalStore } from "react";
import type { FeedRules } from "../feedRules";
import { isAtList, isListUri } from "../listUri";
import { isHttpUrl } from "../sanitizeHtml";
import { shownName } from "../shownName";
import { apiRequest, MemoryApiRequestError } from "./client";
import { dropKept } from "./kept";
import { fetchOwnFeedPosts } from "./ownFeeds";
import { readApiSession, subscribeToSession, useSignedInUserId } from "./session";

/**
 * Lists of people. Those the account made are kept on its Pod, private or public, and are here in one copy for the
 * whole app. A public one is also on ATProto, where others follow it by its at:// address.
 */
export type ListPerson = { id: string; name: string; handle: string | null; avatarUrl: string | null };
export type OwnList = {
  id: string; uri: string; name: string; description: string | null; isPublic: boolean;
  /** Its address on ATProto; null while private, and for a moment after it was made public. */
  atprotoUri: string | null;
  memberCount: number;
  /** The first few on it. */
  people: ListPerson[];
  /** Whether the account that was asked about is on it. */
  hasMember: boolean;
};
export type ListInput = { name: string; description: string; isPublic: boolean };
export const LIST_NAME_MAX = 64;
export const LIST_DESCRIPTION_MAX = 300;

type Raw = Record<string, unknown>;
const record = (value: unknown): Raw => (value && typeof value === "object" && !Array.isArray(value) ? (value as Raw) : {});
const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);
const array = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const count = (value: unknown) => (typeof value === "number" && value >= 0 ? Math.floor(value) : 0);
const picture = (value: unknown) => (isHttpUrl(value) ? value : null);

function toPerson(value: unknown): ListPerson[] {
  const raw = record(value);
  const id = text(raw.id);
  if (!id) return [];
  const handle = text(raw.handle)?.replace(/^@/, "") ?? null;
  return [{ id, name: shownName(text(raw.name) ?? "") || handle || id, handle, avatarUrl: picture(raw.avatar) }];
}

function toOwnList(value: unknown): OwnList | null {
  const raw = record(value);
  const [id, uri, name] = [text(raw.id), text(raw.uri), text(raw.name)];
  if (!id || !uri || !name) return null;
  const at = text(raw.atprotoUri);
  return { id, uri, name, description: text(raw.description), isPublic: raw.isPublic === true, atprotoUri: at && isAtList(at) ? at : null, memberCount: count(raw.memberCount), people: array(raw.people).flatMap(toPerson), hasMember: raw.hasMember === true };
}

type State = { lists: OwnList[] | null; problem: string | null };
const EMPTY: State = { lists: null, problem: null };
const FRESH_MS = 60_000;

let state = EMPTY;
let account: number | null = null;
let readAt = -Infinity;
let reading = false;
/** Goes up with every save, so that lists read before one never replace the answer to it. */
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

async function readMine(member?: string, signal?: AbortSignal): Promise<OwnList[]> {
  const data = record(record(await apiRequest(`lists/mine${member ? `?${new URLSearchParams({ member })}` : ""}`, { signal })).data);
  if (!Array.isArray(data.lists)) throw new Error("Not lists");
  return data.lists.flatMap((list) => toOwnList(list) ?? []);
}

/** Reads the account's lists unless they were read a moment ago. */
export async function loadOwnLists(): Promise<void> {
  forAccount();
  if (account === null || reading || Date.now() - readAt < FRESH_MS) return;
  const askedFor = account;
  const savesBefore = saves;
  let again = false;
  reading = true;
  try {
    const lists = await readMine();
    if (account !== askedFor) return;
    again = saves !== savesBefore;
    if (again) return;
    readAt = Date.now();
    set({ lists, problem: null });
  } catch (error) {
    // Memory says what to do about a permission that is missing.
    if (account === askedFor) set({ problem: error instanceof MemoryApiRequestError && error.code === "LISTS_ACCESS_REQUIRED" ? error.message : t`Your lists couldn’t be loaded.` });
  } finally {
    if (account === askedFor) {
      reading = false;
      if (again) void loadOwnLists();
    }
  }
}

/** The lists the account made, saying for each whether this person is on it. */
export const listsWith = (member: string, signal?: AbortSignal) => readMine(member, signal);

const turns = new Map<string, Promise<unknown>>();
/** Changes to one list go one after another, so that the last answer is how the list is now. */
function inTurn<T>(id: string, run: () => Promise<T>): Promise<T> {
  const turn = (turns.get(id) ?? Promise.resolve()).then(run, run);
  turns.set(id, turn);
  const done = () => { if (turns.get(id) === turn) turns.delete(id); };
  turn.then(done, done);
  return turn;
}

/** A change is only for the account whose lists are shown. `id`: the list it changes, null for a new one. */
async function save<T>(id: string | null, request: () => Promise<T>): Promise<T> {
  forAccount();
  const askedFor = account;
  saves += 1;
  const answer = await (id === null ? request() : inTurn(id, async () => {
    // Someone else may have signed in while it waited.
    forAccount();
    if (account !== askedFor) throw new Error("Another account signed in");
    return request();
  }));
  if (account !== askedFor) throw new Error("Another account signed in");
  saves += 1;
  return answer;
}

/** What was kept of a list's page and posts no longer holds. */
function forget({ uri, atprotoUri }: Pick<OwnList, "uri" | "atprotoUri">) {
  for (const address of [uri, ...(atprotoUri ? [atprotoUri] : [])]) {
    dropKept(listView(address).key);
    dropKept(listPosts(address).key);
  }
}

async function change(id: string | null, path: string, method: "POST" | "PATCH", body: object): Promise<OwnList> {
  const list = await save(id, async () => {
    const answer = toOwnList(record(await apiRequest(path, { method, body: JSON.stringify(body) })).data);
    if (!answer) throw new Error("Not a list");
    return answer;
  });
  if (state.lists) set({ lists: [list, ...state.lists.filter(({ id }) => id !== list.id)] });
  else readAt = -Infinity;
  forget(list);
  return list;
}

const mine = (id: string) => `lists/mine/${encodeURIComponent(id)}`;
export const createList = (input: ListInput) => change(null, "lists/mine", "POST", input);
export const updateList = (id: string, input: Partial<ListInput>) => change(id, mine(id), "PATCH", input);
type Member = Pick<ListPerson, "id" | "handle">;
const asMember = ({ id, handle }: Member) => ({ value: id, ...(handle ? { handle } : {}) });
export const changeListPeople = (id: string, { add = [], remove = [] }: { add?: Member[]; remove?: Member[] }) =>
  change(id, `${mine(id)}/people`, "POST", { ...(add.length ? { add: add.map(asMember) } : {}), ...(remove.length ? { remove: remove.map(asMember) } : {}) });

export async function deleteList(list: Pick<OwnList, "id" | "uri" | "atprotoUri">): Promise<void> {
  try {
    await save(list.id, () => apiRequest(mine(list.id), { method: "DELETE" }));
  } catch (error) {
    // Deleted on another device already.
    if (!(error instanceof MemoryApiRequestError && error.status === 404)) throw error;
  }
  set({ lists: state.lists?.filter(({ id }) => id !== list.id) ?? null });
  forget(list);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
/** The lists the account made, the last changed first: null while they are being read, `problem` when that didn't work. */
export function useOwnLists() {
  const { lists, problem } = useSyncExternalStore(subscribe, () => state);
  const accountId = useSignedInUserId();
  useEffect(() => { void loadOwnLists(); }, [accountId]);
  const reload = useCallback(() => {
    readAt = -Infinity;
    void loadOwnLists();
  }, []);
  return { lists, problem: lists ? null : problem, reload };
}

/** A list as its page shows it. `id`: only on one the reader made in Paper. */
export type ListView = {
  uri: string; atprotoUri: string | null; id: string | null; name: string; description: string | null; isPublic: boolean; isMine: boolean;
  creator: ListPerson; avatarUrl: string | null; members: number; people: ListPerson[]; next: number | null;
};

export async function fetchList(uri: string, from = 0): Promise<ListView | null> {
  try {
    const answer = record(await apiRequest(`lists/view?${new URLSearchParams({ uri, ...(from ? { from: String(from) } : {}) })}`));
    const raw = record(answer.data);
    const [its, name, [creator]] = [text(raw.uri), text(raw.name), toPerson(raw.creator)];
    if (!its || !name || !creator) throw new Error("Not a list");
    const at = text(raw.atprotoUri);
    return { uri: its, atprotoUri: at && isAtList(at) ? at : null, id: text(raw.id), name, description: text(raw.description), isPublic: raw.isPublic === true, isMine: raw.isMine === true, creator, avatarUrl: picture(raw.avatar), members: count(raw.members), people: array(raw.people).flatMap(toPerson), next: typeof answer.next === "number" ? answer.next : null };
  } catch (error) {
    // Deleted, or no longer for everyone.
    if (error instanceof MemoryApiRequestError && error.status === 404) return null;
    throw error;
  }
}
/** `list` is null when there is none, or none for this reader. */
export const listView = (uri: string) => ({ key: `list:${uri}`, load: async () => ({ list: await fetchList(uri) }) });

const rulesOf = (uri: string): FeedRules => ({ include: [{ type: "list", value: uri }], exclude: [], together: false, order: "newest" });
export const fetchListPosts = (uri: string, cursor?: string) => fetchOwnFeedPosts(rulesOf(uri), cursor);
/** What the people on a list post, on both networks, newest first. */
export const listPosts = (uri: string) => ({ key: `list-posts:${uri}`, load: () => fetchListPosts(uri) });

export type FoundList = { uri: string; name: string; description: string | null; by: string | null; avatarUrl: string | null; members: number | null };
/** Public lists by the words in their name or description. */
export async function searchLists(q: string, signal?: AbortSignal): Promise<FoundList[]> {
  return array(record(await apiRequest(`lists/search?${new URLSearchParams({ q })}`, { signal })).data).flatMap((found): FoundList[] => {
    const raw = record(found);
    const [uri, name] = [text(raw.uri), text(raw.name)];
    return uri && name && isListUri(uri) ? [{ uri, name, description: text(raw.description), by: text(raw.by), avatarUrl: picture(raw.avatar), members: typeof raw.members === "number" ? count(raw.members) : null }] : [];
  });
}
