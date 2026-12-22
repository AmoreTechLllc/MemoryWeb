import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { apiRequest } from "./client";
import { readApiSession, subscribeToSession, useSignedInUserId } from "./session";

/**
 * Keyword filters live on the account's Pod, read and changed through the Memory API, so a filter made here
 * applies in every approved app and a filter made in another app or the Pod's Settings shows here. Signed out,
 * the screen keeps its device-only samples.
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

// The signed-in account's Pod filters, for the feed's matcher, and the session they were read for (podFilters is
// only ever handed to that session); podFiltersSession is the session a read was started for.
let podFilters: PaperKeywordFilter[] | null = null;
let podFiltersOwner: string | null = null;
let podFiltersSession: string | null = null;
// After a failed read that session's feed tries again, but not before this time, so a Pod that is down isn't asked
// on every render. Another session isn't held up by it.
let podFiltersRetry: { session: string; at: number } | null = null;
const RETRY_AFTER_MS = 30_000;
// A copy read this long ago is read again in the background (filters change in other apps and the Pod's Settings).
let podFiltersReadAt = 0;
const REFRESH_AFTER_MS = 2 * 60_000;
let podFiltersRefreshing = false;

function sessionToken() {
  return readApiSession()?.token ?? null;
}

function publish() {
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

// Each read is numbered: only the newest one started may replace the shared list, so an older answer that comes
// back late can't undo a change the screen already shows.
let readSequence = 0;

export async function fetchPodFilters(): Promise<PaperKeywordFilter[]> {
  const session = sessionToken();
  const mine = ++readSequence;
  const result = await apiRequest<{ filters?: Raw[] }>("at/moderation/filters");
  const filters = (Array.isArray(result.filters) ? result.filters : []).map(fromPod).filter((item): item is PaperKeywordFilter => item !== null);
  if (session && session === sessionToken() && mine === readSequence) {
    podFilters = filters;
    podFiltersOwner = session;
    podFiltersSession = session;
    podFiltersReadAt = Date.now();
    publish();
  }
  return filters;
}

function readDeviceFilters(): PaperKeywordFilter[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(stored) ? (stored as PaperKeywordFilter[]) : [];
  } catch {
    return [];
  }
}

/** The filters the feed applies: the Pod's when signed in (none until they are read), the device's otherwise. */
export function readKeywordFilters(): PaperKeywordFilter[] {
  const session = sessionToken();
  if (!session) return readDeviceFilters();
  // One account's filters are never handed to another, whatever is waiting.
  if (podFiltersOwner !== session) {
    podFilters = null;
    podFiltersOwner = null;
  }
  const waiting = () => podFiltersRetry !== null && podFiltersRetry.session === session && Date.now() < podFiltersRetry.at;
  const failed = () => { podFiltersRetry = { session, at: Date.now() + RETRY_AFTER_MS }; };
  if (podFiltersSession !== session && !waiting()) {
    podFiltersSession = session;
    void fetchPodFilters().catch(() => {
      // The feed shows posts unfiltered here for now (the server still hides); a later render tries again.
      if (podFiltersSession === session && podFiltersOwner !== session) {
        podFiltersSession = null;
        failed();
      }
    });
  } else if (podFiltersOwner === session && !podFiltersRefreshing && Date.now() - podFiltersReadAt > REFRESH_AFTER_MS && !waiting()) {
    // The copy in use stays until the new read answers (and publishes, so feeds filter again).
    podFiltersRefreshing = true;
    void fetchPodFilters()
      .catch(failed)
      .finally(() => { podFiltersRefreshing = false; });
  }
  return podFiltersOwner === session ? podFilters ?? [] : [];
}

const createFilter = (filter: PaperKeywordFilter) =>
  apiRequest<unknown>("at/moderation/filters", { method: "POST", body: JSON.stringify(toPod(filter)) });
const updateFilter = (filter: PaperKeywordFilter) =>
  apiRequest<unknown>(`at/moderation/filters?${new URLSearchParams({ id: filter.id })}`, { method: "PUT", body: JSON.stringify(toPod(filter)) });
const deleteFilter = (id: string) =>
  apiRequest<unknown>(`at/moderation/filters?${new URLSearchParams({ id })}`, { method: "DELETE" });

function same(a: PaperKeywordFilter, b: PaperKeywordFilter) {
  return JSON.stringify(toPod(a)) === JSON.stringify(toPod(b));
}

type Updater = PaperKeywordFilter[] | ((current: PaperKeywordFilter[]) => PaperKeywordFilter[]);

/**
 * The Keyword filters screen's list. Signed in, each change is shown at once and sent to the Pod (a new filter
 * created, a changed one updated, a removed one deleted), then the list is read again from the Pod.
 */
export function useKeywordFilterList(deviceInitial: () => PaperKeywordFilter[]) {
  const userId = useSignedInUserId();
  const session = useSyncExternalStore(subscribeToSession, sessionToken);
  const [device, setDevice] = useState(deviceInitial);
  const [pod, setPod] = useState<{ session: string; filters: PaperKeywordFilter[] } | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const generation = useRef(0);

  // The list on screen hasn't been confirmed by a read since a save: its entries may not be on the Pod (a create
  // that failed keeps an id the Pod never had), so no change is taken until a read succeeds.
  const [unconfirmed, setUnconfirmed] = useState(false);
  const reload = useCallback((forSession: string): Promise<boolean> => {
    const mine = ++generation.current;
    return fetchPodFilters().then(
      (filters) => {
        if (mine !== generation.current || sessionToken() !== forSession) return false;
        setPod({ session: forSession, filters });
        setUnconfirmed(false);
        setStatus("ready");
        return true;
      },
      () => {
        if (mine !== generation.current) return false;
        setStatus("error");
        return false;
      },
    );
  }, []);

  useEffect(() => {
    if (!session) return;
    const timer = setTimeout(() => { void reload(session); }, 0);
    return () => clearTimeout(timer);
  }, [session, reload]);

  // Signed out, the device list is kept on the device as before.
  useEffect(() => {
    if (session) return;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(device)); } catch { /* Kept for this visit only. */ }
    publish();
  }, [device, session]);

  const signedIn = userId !== null && session !== null;
  const shown = signedIn ? (pod && pod.session === session ? pod.filters : []) : device;

  /** Applies a change; false when it can't be taken now (a save or the first read is still under way). */
  const setFilters = useCallback((update: Updater): boolean => {
    if (!signedIn || !session) {
      setDevice((current) => (typeof update === "function" ? update(current) : update));
      return true;
    }
    if (saving || unconfirmed || !pod || pod.session !== session) return false;
    const before = pod.filters;
    const after = typeof update === "function" ? update(before) : update;
    setPod({ session, filters: after });
    setSaving(true);
    setError(null);
    // Any read in flight predates this change.
    generation.current += 1;
    const byId = new Map(before.map((filter) => [filter.id, filter]));
    const keep = new Set(after.map((filter) => filter.id));
    const writes = [
      ...after.filter((filter) => !byId.has(filter.id)).map((filter) => () => createFilter(filter)),
      ...after.filter((filter) => byId.has(filter.id) && !same(filter, byId.get(filter.id)!)).map((filter) => () => updateFilter(filter)),
      ...before.filter((filter) => !keep.has(filter.id)).map((filter) => () => deleteFilter(filter.id)),
    ];
    void (async () => {
      try {
        let failed = false;
        for (const write of writes) {
          if (sessionToken() !== session) return;
          try { await write(); } catch { failed = true; }
        }
        if (sessionToken() !== session) return;
        if (failed) setError("Your Pod didn't save every change. The list shows what it has now.");
        if (!(await reload(session)) && sessionToken() === session) {
          setUnconfirmed(true);
          setError("Your Pod didn't confirm the change. Try again to see what it has.");
        }
      } finally {
        setSaving(false);
      }
    })();
    return true;
  }, [pod, reload, saving, session, signedIn, unconfirmed]);

  return {
    filters: shown,
    setFilters,
    signedIn,
    status: signedIn ? status : "ready",
    error,
    saving,
    /** Changes can't be taken while a save or the first read is under way. */
    busy: signedIn && (saving || unconfirmed || !pod || pod.session !== session),
    retry: () => { if (session) void reload(session).then((done) => { if (done) setError(null); }); },
  };
}
