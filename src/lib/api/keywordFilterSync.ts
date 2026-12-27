import { t } from "@lingui/core/macro";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { wipe } from "../e2ee/bytes";
import { deviceRecoveryKey } from "../e2ee/client";
import { applyChange, emptyDoc, FilterVault, mergeDocs, readLocal, writeLocal, type FilterDoc, type StoredFilter } from "../e2ee/filterVault";
import { recoveryMethods } from "../e2ee/recovery";
import { apiRequest, MemoryApiRequestError } from "./client";
import { readApiSession, subscribeToSession, useSignedInUserId } from "./session";

/**
 * Keyword filters, private by default (see "Keyword filters the host can't read" in the "Encrypted Chat in Paper"
 * design). Signed in, they are kept encrypted in the account's chat vault on the Pod, so every device of the account
 * has them and the Pod's host can't read them, and Paper applies them on the device. A device without the
 * account's recovery key yet keeps them on the device until it gets one.
 *
 * "Share keyword filters with other apps" (a setting on the Pod, off unless turned on) keeps a readable copy in the
 * Pod's Settings as well, for Bluesky and Mastodon-style apps; the host can read that copy. While it's on, a change
 * made in another app comes back here. While it's off, readable filters found on the Pod (from another app, the
 * Pod's Settings or an older Paper) are taken into the private copy and taken off the Pod.
 *
 * Signed out, the screen keeps its device-only samples.
 */

export type FilterAction = "drop" | "warn" | "dim" | "blur" | "tag";
export type PaperKeywordFilter = {
  id: string;
  word: string;
  group: string;
  action: FilterAction;
  /** 0 exact wording, 1 related wording, 2 broader meaning. */
  reach: number;
  terms: string[];
  scope: "Text and tags" | "Tags only";
  expires: string;
  paused: boolean;
  whole: boolean;
  contexts: string[];
  createdAt?: number;
  /** When the Pod ends the filter, in ms; set for Pod filters. */
  expiresAt?: number;
  /**
   * The duration and expiry choice the Pod had when the filter was read (Pod filters only). While the choice on
   * screen is unchanged, the Pod's own duration (12h, say, which Paper shows as "1 day") is sent back as it was.
   */
  podDuration?: string;
  podExpires?: string;
};

export const CHANGE_EVENT = "paper-keyword-filters-change";
const STORAGE_KEY = "paper-keyword-filters";

// Paper's places and the Pod's contexts (Mastodon's home, public, thread, account; plus feeds, search, messages).
const CONTEXT_TO_POD: Record<string, string> = {
  "Home feed": "home",
  Discover: "public",
  "Subscribed feeds": "feeds",
  "Replies and threads": "thread",
  Profiles: "account",
  "Search results": "search",
  Messages: "messages",
  Notifications: "notifications",
};
const POD_TO_CONTEXT: Record<string, string> = Object.fromEntries(Object.entries(CONTEXT_TO_POD).map(([paper, pod]) => [pod, paper]));
const ALL_CONTEXTS = Object.keys(CONTEXT_TO_POD);
const EXPIRES_TO_DURATION: Record<string, string> = { Never: "indefinite", "1 day": "1d", "7 days": "1w", "30 days": "1m" };
const EXPIRES_MS: Record<string, number> = { "1 day": 86_400_000, "7 days": 7 * 86_400_000, "30 days": 30 * 86_400_000 };

/** The duration to send, and an end date when the choice changed on a filter the Pod already has. */
function lifetimeOf(filter: PaperKeywordFilter, now = Date.now()): { duration: string; expiresAt?: string | null } {
  if (filter.podDuration && filter.expires === filter.podExpires) return { duration: filter.podDuration };
  const duration = EXPIRES_TO_DURATION[filter.expires] ?? "indefinite";
  if (filter.podExpires === undefined) return { duration };
  // The Pod keeps the stored end date over a new duration, so a changed choice sends its own end date.
  const ms = EXPIRES_MS[filter.expires];
  return { duration, expiresAt: ms ? new Date(now + ms).toISOString() : null };
}
const DURATION_TO_EXPIRES: Record<string, string> = { indefinite: "Never", "12h": "1 day", "1d": "1 day", "1w": "7 days", "1m": "30 days" };
const REACH = ["exact", "related", "broader"] as const;

type Raw = Record<string, unknown>;
const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const list = (value: unknown) => (Array.isArray(value) ? value : value == null ? [] : [value]).map(text).filter(Boolean);

/** What the Pod keeps for a Paper filter: dim and tag ride on warn, so apps that can't show them still warn. */
export function toPod(filter: PaperKeywordFilter) {
  const word = filter.word.trim();
  const terms = [word, ...filter.terms.filter((term) => term.trim() && term.trim().toLowerCase() !== word.toLowerCase())];
  return {
    pattern: word,
    terms: filter.reach > 0 ? terms : [word],
    action: filter.action === "drop" ? "hide" : filter.action === "blur" ? "blur" : "warn",
    presentation: filter.action === "dim" || filter.action === "tag" ? filter.action : null,
    matchType: filter.whole ? "word" : "phrase",
    includeHashtagVariants: true,
    ...lifetimeOf(filter),
    enabled: !filter.paused,
    contexts: filter.contexts.map((context) => CONTEXT_TO_POD[context]).filter(Boolean),
    scope: filter.scope === "Tags only" ? "tags" : "text",
    reach: REACH[Math.min(2, Math.max(0, filter.reach))],
    title: filter.group.trim() || null,
  };
}

export function fromPod(raw: Raw): PaperKeywordFilter | null {
  const id = text(raw.id);
  const word = text(raw.pattern) || list(raw.terms)[0];
  if (!id || !word) return null;
  const action = text(raw.action);
  const presentation = text(raw.presentation);
  const contexts = list(raw.contexts).map((context) => POD_TO_CONTEXT[context]).filter(Boolean);
  const reach = REACH.indexOf(text(raw.reach) as (typeof REACH)[number]);
  const expiresAt = Date.parse(text(raw.expiresAt));
  const createdAt = Date.parse(text(raw.createdAt));
  const podDuration = text(raw.duration) || "indefinite";
  const expires = DURATION_TO_EXPIRES[podDuration] ?? "Never";
  return {
    id,
    word,
    group: text(raw.title),
    action: action === "hide" || action === "filter" ? "drop" : action === "blur" ? "blur" : presentation === "dim" || presentation === "tag" ? presentation : "warn",
    reach: reach >= 0 ? reach : list(raw.terms).length > 1 ? 1 : 0,
    terms: list(raw.terms).filter((term) => term.toLowerCase() !== word.toLowerCase()),
    scope: text(raw.scope) === "tags" ? "Tags only" : "Text and tags",
    expires,
    podDuration,
    podExpires: expires,
    paused: raw.enabled === false,
    whole: text(raw.matchType) !== "phrase",
    contexts: contexts.length > 0 ? contexts : ALL_CONTEXTS,
    ...(Number.isFinite(createdAt) ? { createdAt } : {}),
    ...(Number.isFinite(expiresAt) ? { expiresAt } : {}),
  };
}

// ---- Signed in: the private copy, and the readable one while sharing is on ----

/** Where the private copy stands on this device. */
export type FilterPrivacy =
  /** Kept encrypted in the account's vault: every device with the recovery key has them. */
  | "private"
  /** No device has set up encryption yet, so they stay on this device for now. */
  | "new"
  /** Another device set up encryption; this one hasn't been unlocked yet, so it keeps its own for now. */
  | "locked"
  /** The Pod hasn't let Paper use the vault (the Chat permission), so they stay on this device for now. */
  | "access"
  /** The vault couldn't be reached; this device's copy is shown. */
  | "unavailable";

type Store = {
  actor: string;
  session: string;
  doc: FilterDoc;
  /** The list to show and apply, from the doc (kept so a snapshot is the same object until something changes). */
  filters: StoredFilter[];
  status: "loading" | "ready";
  /** There are filters to apply: this device's copy, or the account's once read. */
  known: boolean;
  privacy: FilterPrivacy | null;
  /** The Pod's "Share keyword filters with other apps"; null until read (or when Paper may not read it). */
  sharing: boolean | null;
  /** Whether Paper may read and change the readable filters and the setting (the Pod's moderation permission). */
  moderation: boolean;
  /** Readable filters still on the Pod while sharing is off and the private copy isn't available yet. */
  readableLeft: number;
  saving: boolean;
  error: string | null;
};

let store: Store | null = null;
let vault: FilterVault | null = null;
let queue: Promise<unknown> = Promise.resolve();
const storeListeners = new Set<() => void>();

function sessionToken() {
  return readApiSession()?.token ?? null;
}

function publish() {
  window.dispatchEvent(new Event(CHANGE_EVENT));
  for (const listener of storeListeners) listener();
}

function set(change: Partial<Store>, mine: Store) {
  if (store !== mine) return;
  const next = { ...mine, ...change };
  if (change.doc) next.filters = change.doc.filters;
  store = next;
  publish();
}

/** Runs one change at a time for the account, and only while it is still the one signed in. */
function exclusive<T>(mine: Store, task: (current: () => Store) => Promise<T>): Promise<T | undefined> {
  const current = () => (store && store.actor === mine.actor && store.session === mine.session ? store : mine);
  const run = queue.catch(() => undefined).then(() => (store?.session === mine.session ? task(current) : undefined));
  queue = run.catch(() => undefined);
  return run;
}

const isCode = (error: unknown, code: string) => error instanceof MemoryApiRequestError && error.code === code;
const isStatus = (error: unknown, status: number) => error instanceof MemoryApiRequestError && error.status === status;

/** The readable filters on the Pod, or null when Paper may not read them. */
async function readReadable(): Promise<PaperKeywordFilter[] | null> {
  try {
    const result = await apiRequest<{ filters?: Raw[] }>("at/moderation/filters");
    return (Array.isArray(result.filters) ? result.filters : []).map(fromPod).filter((item): item is PaperKeywordFilter => item !== null);
  } catch (error) {
    if (isStatus(error, 403)) return null;
    throw error;
  }
}

/**
 * What a filter says in the Pod's terms, the same however it was read: passed through the Pod's shape and back, so a
 * filter made here and its readable copy read from the Pod compare equal.
 */
function readableShape(filter: PaperKeywordFilter): string {
  const pod = toPod(fromPod({ ...toPod(filter), id: "shape" }) ?? filter);
  return JSON.stringify({ ...pod, contexts: [...pod.contexts].sort(), terms: [...pod.terms].sort() });
}

/**
 * Takes in the readable filters: one not seen before becomes a private filter (linked to it), and while sharing is
 * on a change made to a linked one in another app comes back. Returns the doc and the readable copies that no
 * filter here stands for any more (a filter removed here while it was shared, or not shared any more).
 */
function takeInReadable(doc: FilterDoc, readable: PaperKeywordFilter[], sharing: boolean, now = Date.now()): { doc: FilterDoc; orphans: string[] } {
  const byPod = new Map(doc.filters.filter((f) => f.podId).map((f) => [f.podId!, f]));
  const seen = new Set(doc.seenPod);
  const orphans: string[] = [];
  let filters = [...doc.filters];
  const removed = { ...doc.removed };
  const seenPod = [...doc.seenPod];
  for (const copy of readable) {
    const linked = byPod.get(copy.id);
    if (linked) {
      // A shared filter changed in another app: that change is the newest one.
      if (sharing && linked.exportedShape && readableShape(copy) !== linked.exportedShape) {
        filters = filters.map((f) => (f.id === linked.id ? { ...copy, id: linked.id, podId: copy.id, exportedShape: readableShape(copy), changedAt: now } : f));
      }
      continue;
    }
    if (seen.has(copy.id) || removed[copy.id] !== undefined) {
      orphans.push(copy.id);
      continue;
    }
    filters.push({ ...copy, podId: copy.id, exportedShape: readableShape(copy), changedAt: now });
    seenPod.push(copy.id);
  }
  if (sharing) {
    // A shared filter whose readable copy is gone was removed in another app.
    const present = new Set(readable.map((copy) => copy.id));
    filters = filters.filter((f) => {
      if (!f.podId || present.has(f.podId) || !seen.has(f.podId)) return true;
      removed[f.id] = now;
      return false;
    });
  }
  return { doc: { ...doc, filters, removed, seenPod }, orphans };
}

/** Makes the readable copy match the private one: each filter created or changed there, orphans removed. */
async function shareAll(doc: FilterDoc, orphans: string[]): Promise<{ doc: FilterDoc; failed: boolean }> {
  let failed = false;
  const filters: StoredFilter[] = [];
  const seenPod = [...doc.seenPod];
  for (const filter of doc.filters) {
    const wanted = readableShape(filter);
    try {
      if (!filter.podId) {
        const created = await apiRequest<{ filter?: Raw | null }>("at/moderation/filters", { method: "POST", body: JSON.stringify(toPod(filter)) });
        const podId = typeof created.filter?.id === "string" ? created.filter.id : undefined;
        if (podId) seenPod.push(podId);
        filters.push({ ...filter, ...(podId ? { podId, exportedShape: wanted } : {}) });
      } else if (filter.exportedShape !== wanted) {
        await apiRequest<unknown>(`at/moderation/filters?${new URLSearchParams({ id: filter.podId })}`, { method: "PUT", body: JSON.stringify(toPod(filter)) });
        filters.push({ ...filter, exportedShape: wanted });
      } else {
        filters.push(filter);
      }
    } catch {
      failed = true;
      filters.push(filter);
    }
  }
  for (const id of orphans) {
    try {
      await apiRequest<unknown>(`at/moderation/filters?${new URLSearchParams({ id })}`, { method: "DELETE" });
    } catch (error) {
      if (!isStatus(error, 404)) failed = true;
    }
  }
  return { doc: { ...doc, filters, seenPod }, failed };
}

/** Takes every readable copy off the Pod (sharing off); the private copy already holds what they said. */
async function unshareAll(doc: FilterDoc, readable: PaperKeywordFilter[]): Promise<{ doc: FilterDoc; failed: boolean }> {
  let failed = false;
  const left = new Set<string>();
  for (const copy of readable) {
    try {
      await apiRequest<unknown>(`at/moderation/filters?${new URLSearchParams({ id: copy.id })}`, { method: "DELETE" });
    } catch (error) {
      if (!isStatus(error, 404)) {
        failed = true;
        left.add(copy.id);
      }
    }
  }
  const filters = doc.filters.map((f) => {
    if (!f.podId || left.has(f.podId)) return f;
    const { podId: _pod, exportedShape: _shape, ...rest } = f;
    void _pod;
    void _shape;
    return rest;
  });
  return { doc: { ...doc, filters }, failed };
}

/** Whether the last persist reached the vault (or there was no vault to reach). */
let lastSaved = true;

/** Stores the doc on this device and, when this device has the recovery key, in the vault. */
async function persist(current: () => Store, doc: FilterDoc): Promise<FilterDoc> {
  const mine = current();
  const isPrivate = mine.privacy === "private" && vault !== null;
  let stored = doc;
  let pending = !isPrivate;
  lastSaved = !isPrivate;
  if (isPrivate) {
    try {
      stored = await vault!.write(doc);
      pending = false;
      lastSaved = true;
    } catch {
      pending = true;
      set({ error: t`Your filters are saved on this device. Paper couldn't save them to your Pod yet and tries again later.` }, mine);
    }
  }
  await writeLocal(mine.actor, stored, pending).catch(() => undefined);
  return stored;
}

/** Brings the readable copy in line with the private one, and the setting with the Pod's. */
async function syncReadable(current: () => Store, doc: FilterDoc): Promise<FilterDoc> {
  const mine = current();
  let sharing: boolean;
  try {
    sharing = (await apiRequest<{ sharing: boolean }>("at/moderation/filter-sharing")).sharing === true;
  } catch (error) {
    set({ moderation: !isStatus(error, 403), sharing: null }, mine);
    return doc;
  }
  const readable = await readReadable();
  if (readable === null) {
    set({ moderation: false, sharing }, mine);
    return doc;
  }
  const taken = takeInReadable(doc, readable, sharing);
  let next = taken.doc;
  let failed = false;
  let readableLeft = 0;
  if (sharing) {
    ({ doc: next, failed } = await shareAll(next, taken.orphans));
  } else if (current().privacy === "private") {
    // Private by default: once the private copy has them, the readable ones come off the Pod.
    if (readable.length > 0) {
      next = await persist(current, next);
      // Only once the vault holds them: a readable copy is never the last copy of a filter.
      if (lastSaved) ({ doc: next, failed } = await unshareAll(next, readable));
      else readableLeft = readable.length;
    }
  } else {
    readableLeft = readable.length;
  }
  set({ moderation: true, sharing, readableLeft, ...(failed ? { error: t`Your Pod didn't take every change to the readable copy. Paper tries again later.` } : {}) }, current());
  return next;
}

/** Reads the account's filters. With `again` they are in use already: they stay in use, and one changed meanwhile keeps its change. */
async function load(mine: Store, again = false) {
  await exclusive(mine, async (current) => {
    const local = await readLocal(mine.actor);
    let doc = again ? current().doc : local?.doc ?? emptyDoc();
    if (local && !again) set({ doc, known: true }, current());
    let shown = current().doc;
    const show = (next: FilterDoc, rest: Partial<Store> = {}) => {
      const now = current().doc;
      shown = now === shown ? next : mergeDocs(next, now);
      set({ ...rest, doc: shown }, current());
    };
    let privacy: FilterPrivacy;
    if (!again) vault = null;
    try {
      const recoveryKey = await deviceRecoveryKey(mine.actor).catch(() => null);
      if (recoveryKey) {
        const next = new FilterVault();
        try {
          await next.init(recoveryKey);
        } finally {
          wipe(recoveryKey);
        }
        const remote = await next.read();
        const merged = mergeDocs(remote, doc);
        vault = next;
        privacy = "private";
        set({ privacy }, current());
        doc = merged;
        if (local?.pending || JSON.stringify(merged) !== JSON.stringify(remote)) doc = await next.write(merged);
      } else {
        vault = null;
        privacy = (await recoveryMethods()).keyIds.length === 0 ? "new" : "locked";
      }
    } catch (error) {
      privacy = isCode(error, "CHAT_ACCESS_REQUIRED") ? "access" : "unavailable";
      // Out of reach for a moment: what was in use goes on.
      if (again && privacy === "unavailable") return show(doc);
      vault = null;
    }
    show(doc, { privacy });
    const before = JSON.stringify(doc);
    try {
      doc = await syncReadable(current, doc);
    } catch {
      /* The readable copy is checked again on the next change or visit. */
    }
    // The vault already has the doc unless the readable copy changed it.
    if (JSON.stringify(doc) !== before || privacy !== "private") doc = await persist(current, doc);
    else await writeLocal(mine.actor, doc, false).catch(() => undefined);
    show(doc, { status: "ready", known: true });
  });
}

/** Starts (or keeps) the store for whoever is signed in; null signed out. */
function ensureStore(): Store | null {
  const session = readApiSession();
  if (!session?.token || !session.user?.webId) {
    if (store) {
      store = null;
      vault = null;
    }
    return null;
  }
  if (store && store.session === session.token && store.actor === session.user.webId) return store;
  const doc = emptyDoc();
  const fresh: Store = { actor: session.user.webId, session: session.token, doc, filters: doc.filters, status: "loading", known: false, privacy: null, sharing: null, moderation: true, readableLeft: 0, saving: false, error: null };
  store = fresh;
  vault = null;
  void load(fresh);
  return fresh;
}

type Updater = PaperKeywordFilter[] | ((current: PaperKeywordFilter[]) => PaperKeywordFilter[]);

/** A change to the signed-in account's filters: shown at once, then kept on the device, the vault and (shared) the Pod. */
export function changeKeywordFilters(update: Updater): boolean {
  return changeFilters(update);
}

function changeFilters(update: Updater): boolean {
  const mine = ensureStore();
  if (!mine || mine.status !== "ready") return false;
  const next = typeof update === "function" ? update(mine.filters) : update;
  const doc = applyChange(mine.doc, next);
  // Nothing changed (the same list again): nothing to save.
  if (doc.filters.length === mine.doc.filters.length && doc.filters.every((f, i) => f === mine.doc.filters[i]) && JSON.stringify(doc.removed) === JSON.stringify(mine.doc.removed)) return true;
  set({ doc, saving: true, error: null }, mine);
  void exclusive(mine, async (current) => {
    try {
      // The change is in the store's doc already; what an earlier change in the queue stored is in it too.
      let stored = await persist(current, current().doc);
      if (current().sharing) {
        stored = await syncReadable(current, stored);
        stored = await persist(current, stored);
      }
      set({ doc: stored }, current());
    } finally {
      set({ saving: false }, current());
    }
  });
  return true;
}

/** Turns "Share keyword filters with other apps" on or off, then brings the readable copy in line. */
export function setKeywordFilterSharing(on: boolean): boolean {
  return changeSharing(on);
}

function changeSharing(on: boolean): boolean {
  const mine = ensureStore();
  if (!mine || mine.status !== "ready" || !mine.moderation) return false;
  set({ saving: true, error: null }, mine);
  void exclusive(mine, async (current) => {
    try {
      await apiRequest<{ sharing: boolean }>("at/moderation/filter-sharing", { method: "PUT", body: JSON.stringify({ sharing: on }) });
      set({ sharing: on }, current());
      let doc = await syncReadable(current, current().doc);
      if (!on && current().privacy !== "private") {
        // Turned off by hand before this device has the private copy: the readable copies still come off, and the
        // filters stay on this device until it does.
        const readable = (await readReadable()) ?? [];
        ({ doc } = await unshareAll(doc, readable));
        set({ readableLeft: 0 }, current());
      }
      set({ doc: await persist(current, doc) }, current());
    } catch {
      set({ error: t`Your Pod didn't take the change. Try again.` }, current());
    } finally {
      set({ saving: false }, current());
    }
  });
  return true;
}

function readDeviceFilters(): PaperKeywordFilter[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(stored) ? (stored as PaperKeywordFilter[]) : [];
  } catch {
    return [];
  }
}

/** The filters Paper applies: the account's when signed in (none until read), the device's otherwise. */
export function readKeywordFilters(): PaperKeywordFilter[] {
  if (!sessionToken()) return readDeviceFilters();
  return ensureStore()?.filters ?? [];
}

/**
 * Filters chosen while signing up, kept privately like any other (never in the Pod's readable Settings). They are
 * the account's filters for these words; one taken off the list during sign-up is taken off here too.
 */
export function setSignUpKeywordFilters(words: string[]): Promise<void> {
  const mine = ensureStore();
  if (!mine) return Promise.resolve();
  const wanted = new Map(words.map((word) => [`signup:${word.trim().toLocaleLowerCase()}`, word.trim()]));
  return new Promise((resolve) => {
    let tries = 0;
    const apply = () => {
      const current = ensureStore();
      // Signed out meanwhile, or the account's filters never came: nothing is changed.
      if (!current || tries++ > 150) return resolve();
      if (current.status !== "ready") return void window.setTimeout(apply, 200);
      changeFilters((filters) => {
        const kept = filters.filter((filter) => !filter.id.startsWith("signup:") || wanted.has(filter.id));
        const have = new Set(kept.map((filter) => filter.id));
        const added: PaperKeywordFilter[] = [...wanted]
          .filter(([id]) => !have.has(id))
          .map(([id, word]) => ({
            id,
            word,
            group: "",
            action: "warn",
            reach: 0,
            terms: [],
            scope: "Text and tags",
            expires: "Never",
            paused: false,
            whole: !/\s/.test(word),
            contexts: ALL_CONTEXTS,
            createdAt: Date.now(),
          }));
        return [...added, ...kept];
      });
      resolve();
    };
    apply();
  });
}

/** Posts are held for the filters this long at most, so a Pod that doesn't answer never keeps a feed empty. */
const WAIT_FOR_FILTERS_MS = 3000;

/**
 * Resolves once the account's filters can be applied, so a post one hides isn't shown for the moment before they
 * arrive. At once signed out, and where this device already has its copy.
 */
export function keywordFiltersKnown(): Promise<void> {
  const settled = () => ensureStore()?.known !== false;
  if (settled()) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      window.clearTimeout(timer);
      storeListeners.delete(check);
      resolve();
    };
    const check = () => { if (settled()) done(); };
    const timer = window.setTimeout(done, WAIT_FOR_FILTERS_MS);
    storeListeners.add(check);
  });
}

/** Reads the signed-in account's filters again from the start (the vault, the setting and the readable copy). */
export function reloadKeywordFilters() {
  store = null;
  vault = null;
  ensureStore();
  publish();
}

/** Takes in what another device changed; the filters here stay in place until then. */
export function refreshKeywordFilters() {
  if (store?.status === "ready") void load(store, true);
}

/** Where the signed-in account's filters stand, or null signed out. */
export function keywordFilterState(): Readonly<Store> | null {
  return ensureStore();
}

function subscribeToStore(onChange: () => void) {
  storeListeners.add(onChange);
  const unsubscribe = subscribeToSession(onChange);
  return () => {
    storeListeners.delete(onChange);
    unsubscribe();
  };
}

/**
 * The Keyword filters screen's list and its privacy. Signed in, each change is shown at once and kept as the
 * module comment says; signed out, the device list is kept on the device as before.
 */
export function useKeywordFilterList(deviceInitial: () => PaperKeywordFilter[]) {
  const userId = useSignedInUserId();
  const session = useSyncExternalStore(subscribeToSession, sessionToken);
  const snapshot = useSyncExternalStore(subscribeToStore, () => (session ? ensureStore() : null));
  const [device, setDevice] = useState(deviceInitial);

  // Signed out, the device list is kept on the device as before.
  useEffect(() => {
    if (session) return;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(device)); } catch { /* Kept for this visit only. */ }
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, [device, session]);

  const signedIn = userId !== null && session !== null && snapshot !== null;

  /** Applies a change; false when it can't be taken now (the account's filters are still being read). */
  const setFilters = useCallback((update: Updater): boolean => {
    if (!signedIn) {
      setDevice((current) => (typeof update === "function" ? update(current) : update));
      return true;
    }
    return changeFilters(update);
  }, [signedIn]);

  return {
    filters: signedIn ? snapshot.filters : device,
    setFilters,
    signedIn,
    status: signedIn ? (snapshot.status === "ready" ? "ready" as const : "loading" as const) : "ready" as const,
    error: signedIn ? snapshot.error : null,
    saving: signedIn ? snapshot.saving : false,
    /** Changes can't be taken until the account's filters are read. */
    busy: signedIn && snapshot.status !== "ready",
    privacy: signedIn ? snapshot.privacy : null,
    sharing: signedIn ? snapshot.sharing : null,
    canShare: signedIn ? snapshot.moderation && snapshot.status === "ready" : false,
    readableLeft: signedIn ? snapshot.readableLeft : 0,
    setSharing: changeSharing,
    retry: () => { if (signedIn) reloadKeywordFilters(); },
  };
}

function subscribeToChanges(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => window.removeEventListener(CHANGE_EVENT, onChange);
}

let version = 0;
if (typeof window !== "undefined") window.addEventListener(CHANGE_EVENT, () => { version += 1; });

/** Re-renders the caller whenever the filters change, for screens that apply them while drawing. */
export function useKeywordFiltersVersion(): number {
  return useSyncExternalStore(subscribeToChanges, () => version);
}
