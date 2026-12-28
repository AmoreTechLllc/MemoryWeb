import { t } from "@lingui/core/macro";
import { useCallback, useEffect, useRef, useState } from "react";
import { apiRequest } from "./client";
import { readApiSession, useSignedInUserId } from "./session";
import { shownName } from "../shownName";

/**
 * Moderation lists on the account's Pod, through the Memory API: the lists the account keeps (public on both
 * protocols, so anyone can use them) and the lists it mutes or blocks, its own or anyone else's, from the fediverse
 * or Bluesky. Muting or blocking a list hides everyone on it, in every app the account has approved.
 */

export type ListUse = "mute" | "block";

export type OwnList = {
  id: string;
  uri: string;
  name: string;
  description: string;
  memberCount: number;
  atprotoUri?: string;
};

export type ListMember = { id: string; protocol: "atproto" | "activitypub"; name: string; handle: string; avatar?: string };

export type ListDetail = OwnList & { members: ListMember[] };

export type ListSubscription = { list: string; as: ListUse; name: string; protocol: "atproto-list" | "activitypub-list"; private?: boolean };

export type ListDraft = { name: string; description: string; use: ListUse; members: string[]; private?: boolean };

type Raw = Record<string, unknown>;
const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const objects = (value: unknown): Raw[] => (Array.isArray(value) ? value.filter((item): item is Raw => !!item && typeof item === "object") : []);

export function ownListOf(raw: Raw): OwnList | null {
  const id = text(raw.id);
  const uri = text(raw.uri);
  const name = text(raw.name);
  if (!id || !uri || !name) return null;
  const atprotoUri = text(raw.atprotoUri);
  return {
    id,
    uri,
    name,
    description: text(raw.description),
    memberCount: typeof raw.memberCount === "number" ? raw.memberCount : 0,
    ...(atprotoUri ? { atprotoUri } : {}),
  };
}

export function listMemberOf(raw: Raw): ListMember | null {
  const id = text(raw.subjectCanonicalId);
  if (!id) return null;
  const handle = text(raw.handle) || id;
  const avatar = text(raw.avatar);
  return {
    id,
    protocol: text(raw.subjectProtocol) === "atproto" || id.startsWith("did:") ? "atproto" : "activitypub",
    name: shownName(text(raw.name)) || handle,
    handle,
    ...(avatar ? { avatar } : {}),
  };
}

export function subscriptionOf(raw: Raw): ListSubscription | null {
  const list = text(raw.list);
  const as = text(raw.as);
  const protocol = text(raw.protocol);
  if (!list || (as !== "mute" && as !== "block")) return null;
  if (protocol !== "atproto-list" && protocol !== "activitypub-list") return null;
  return { list, as, protocol, name: text(raw.name) || list, ...(as === "block" && text(raw.enforcement) === "private" ? { private: true } : {}) };
}

/** Members to add and to take off, comparing what's on the list with the draft (handles or addresses). */
export function memberChanges(current: ListMember[], wanted: string[]) {
  const norm = (value: string) => value.trim().toLowerCase();
  const wantedSet = new Set(wanted.map(norm).filter(Boolean));
  const known = new Set<string>();
  for (const member of current) {
    known.add(norm(member.id));
    known.add(norm(member.handle));
  }
  const remove = current.filter((member) => !wantedSet.has(norm(member.id)) && !wantedSet.has(norm(member.handle))).map((member) => member.id);
  const add = [...new Set(wanted.map((value) => value.trim()).filter((value) => value && !known.has(norm(value))))];
  return { add, remove };
}

const chunks = <T,>(items: T[], size: number) => Array.from({ length: Math.ceil(items.length / size) }, (_, index) => items.slice(index * size, index * size + size));

async function readAll(): Promise<{ mine: OwnList[]; subscriptions: ListSubscription[] }> {
  const [own, subs] = await Promise.all([
    apiRequest<{ data?: unknown }>("at/moderation/lists"),
    apiRequest<{ data?: unknown }>("at/moderation/lists/subscriptions"),
  ]);
  return {
    mine: objects(own.data).map(ownListOf).filter((item): item is OwnList => item !== null),
    subscriptions: objects(subs.data).map(subscriptionOf).filter((item): item is ListSubscription => item !== null),
  };
}

export async function readListDetail(id: string): Promise<ListDetail | null> {
  const result = await apiRequest<{ data?: unknown }>(`at/moderation/lists?${new URLSearchParams({ id })}`);
  const raw = result.data && typeof result.data === "object" ? (result.data as Raw) : null;
  const list = raw ? ownListOf(raw) : null;
  if (!raw || !list) return null;
  return { ...list, members: objects(raw.members).map(listMemberOf).filter((item): item is ListMember => item !== null) };
}

function subscribe(list: string, as: ListUse, { remove = false, isPrivate = false } = {}) {
  return apiRequest<unknown>("at/moderation/lists/subscriptions", { method: "POST", body: JSON.stringify({ list, as, ...(remove ? { remove: true } : as === "block" && isPrivate ? { private: true } : {}) }) });
}

// A subscription switched off on screen stays, switched off, until the screen is left, so it can be put back.
type SubscriptionRow = ListSubscription & { on: boolean };

export function usePodModerationLists() {
  const userId = useSignedInUserId();
  const [mine, setMine] = useState<OwnList[]>([]);
  const [rows, setRows] = useState<SubscriptionRow[]>([]);
  const [owner, setOwner] = useState<number | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  // One change or read at a time: an older read answering after a change could undo it on screen.
  const [busy, setBusy] = useState(false);
  const generation = useRef(0);

  const read = useCallback(async (forUser: number, keepOff: SubscriptionRow[]) => {
    const mineGen = ++generation.current;
    const session = readApiSession()?.token;
    try {
      const lists = await readAll();
      if (mineGen !== generation.current || readApiSession()?.token !== session) return false;
      const live = lists.subscriptions.map((item) => ({ ...item, on: true }));
      // A subscription is the list and its use together: the same list can be both muted and blocked.
      const off = keepOff.filter((row) => !row.on && !live.some((item) => item.list === row.list && item.as === row.as));
      setOwner(forUser);
      setMine(lists.mine);
      setRows([...live, ...off]);
      setStatus("ready");
      return true;
    } catch {
      if (mineGen !== generation.current) return false;
      setStatus("error");
      return false;
    }
  }, []);

  useEffect(() => {
    if (userId === null) {
      generation.current += 1;
      return;
    }
    const timer = setTimeout(() => { void read(userId, []); }, 0);
    return () => clearTimeout(timer);
  }, [userId, read]);

  /**
   * Runs one change, then reads the lists again; false if the change didn't go through. `work` gets a check to
   * call before each request of its own: if another account signed in meanwhile, the rest is not sent as that
   * account.
   */
  const change = useCallback(async (work: (sameSession: () => void) => Promise<void>, failure: string, keepOff: SubscriptionRow[]) => {
    if (busy || userId === null || owner !== userId) return false;
    const session = readApiSession()?.token;
    const sameSession = () => {
      if (readApiSession()?.token !== session) throw new Error("");
    };
    setBusy(true);
    setError(null);
    generation.current += 1;
    try {
      await work(sameSession);
      if (readApiSession()?.token !== session) return false;
      const done = await read(userId, keepOff);
      if (!done) setError(t`Saved on your Pod, but the lists didn't refresh. Try again.`);
      return true;
    } catch (cause) {
      if (readApiSession()?.token !== session) return false;
      const message = cause instanceof Error && cause.message ? cause.message : "";
      setError(message && message.length < 200 ? `${failure} ${message}` : failure);
      // What the Pod has now, since part of a change may have gone through.
      void read(userId, keepOff);
      return false;
    } finally {
      setBusy(false);
    }
  }, [busy, owner, read, userId]);

  const toggle = useCallback((row: SubscriptionRow) => change(
    () => subscribe(row.list, row.as, { remove: row.on, isPrivate: row.private }).then(() => undefined),
    row.on ? t`Your Pod did not stop using ${row.name}.` : t`Your Pod did not apply ${row.name}.`,
    rows.map((item) => (item.list === row.list && item.as === row.as ? { ...item, on: !row.on } : item)),
  ), [change, rows]);

  /** Mutes or blocks anyone's list by its link (a Bluesky list link or a fediverse list address). */
  const addByLink = useCallback((link: string, as: ListUse, isPrivate = false) => change(
    () => subscribe(link.trim(), as, { isPrivate }).then(() => undefined),
    t`Your Pod could not use that list.`,
    rows,
  ), [change, rows]);

  /**
   * Makes or saves one of the account's lists, then applies it as the draft says ("saving switches it on"). A new
   * list that was made before a later step failed is handed to `onCreated`, so trying again finishes that list
   * rather than making a second one.
   */
  const save = useCallback((draft: ListDraft, existing: ListDetail | null, onCreated?: (list: ListDetail) => void) => change(async (sameSession) => {
    let uri = existing?.uri ?? "";
    const send = <T,>(path: string, init: RequestInit) => {
      sameSession();
      return apiRequest<T>(path, init);
    };
    const apply = (list: string, as: ListUse, { remove = false, isPrivate = false } = {}) => {
      sameSession();
      return subscribe(list, as, { remove, isPrivate });
    };
    if (!existing) {
      const made = await send<{ data?: unknown }>("at/moderation/lists", {
        method: "POST",
        body: JSON.stringify({
          name: draft.name.trim(),
          ...(draft.description.trim() ? { description: draft.description.trim() } : {}),
          ...(draft.members.length ? { members: draft.members.slice(0, 100) } : {}),
        }),
      });
      const madeRaw = made.data && typeof made.data === "object" ? (made.data as Raw) : null;
      const list = madeRaw ? ownListOf(madeRaw) : null;
      if (!list || !madeRaw) throw new Error("");
      uri = list.uri;
      onCreated?.({ ...list, members: objects(madeRaw.members).map(listMemberOf).filter((item): item is ListMember => item !== null) });
      for (const part of chunks(draft.members.slice(100), 100)) {
        await send<unknown>(`at/moderation/lists/members?${new URLSearchParams({ id: list.id })}`, { method: "POST", body: JSON.stringify({ members: part }) });
      }
    } else {
      const name = draft.name.trim();
      const description = draft.description.trim();
      if (name !== existing.name || description !== existing.description) {
        await send<unknown>(`at/moderation/lists?${new URLSearchParams({ id: existing.id })}`, {
          method: "PATCH",
          body: JSON.stringify({ name, description: description || null }),
        });
      }
      const { add, remove } = memberChanges(existing.members, draft.members);
      for (const part of chunks(remove, 100)) {
        await send<unknown>(`at/moderation/lists/members?${new URLSearchParams({ id: existing.id })}`, { method: "POST", body: JSON.stringify({ members: part, remove: true }) });
      }
      for (const part of chunks(add, 100)) {
        await send<unknown>(`at/moderation/lists/members?${new URLSearchParams({ id: existing.id })}`, { method: "POST", body: JSON.stringify({ members: part }) });
      }
    }
    // One use at a time for the account's own list: the other is taken off.
    const other: ListUse = draft.use === "mute" ? "block" : "mute";
    if (rows.some((row) => row.on && row.list === uri && row.as === other)) await apply(uri, other, { remove: true });
    const applied = rows.find((row) => row.on && row.list === uri && row.as === draft.use);
    const isPrivate = draft.use === "block" && draft.private === true;
    if (!applied) await apply(uri, draft.use, { isPrivate });
    else if (draft.use === "block" && (applied.private === true) !== isPrivate) {
      // The Pod keeps one block per list, so its old reach goes first; if the new one fails, the old one is put back.
      await apply(uri, "block", { remove: true });
      try {
        await apply(uri, "block", { isPrivate });
      } catch (cause) {
        await apply(uri, "block", { isPrivate: applied.private === true });
        throw cause;
      }
    }
  }, existing ? t`Your Pod did not save all of the list.` : t`Your Pod did not make the list.`, rows), [change, rows]);

  const remove = useCallback((list: OwnList) => change(
    () => apiRequest<unknown>(`at/moderation/lists?${new URLSearchParams({ id: list.id })}`, { method: "DELETE" }).then(() => undefined),
    t`Your Pod did not delete ${list.name}.`,
    rows.filter((row) => row.list !== list.uri),
  ), [change, rows]);

  const signedIn = userId !== null;
  const shown = signedIn && owner === userId;
  return {
    signedIn,
    status,
    error,
    busy: busy || !shown,
    mine: shown ? mine : [],
    subscriptions: shown ? rows : [],
    /** Whether the account blocks this list of its own in Paper only. */
    isPrivate: (uri: string) => shown && rows.some((row) => row.on && row.list === uri && row.as === "block" && row.private === true),
    /** How the account uses one of its own lists, if at all. */
    useOf: (uri: string): ListUse | null => (shown ? rows.find((row) => row.on && row.list === uri)?.as ?? null : null),
    reload: () => (userId === null ? Promise.resolve(false) : read(userId, rows)),
    toggle,
    addByLink,
    save,
    remove,
  };
}
