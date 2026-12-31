import { t } from "@lingui/core/macro";
import { useCallback, useEffect, useRef, useState } from "react";
import { apiRequest, MemoryApiRequestError } from "./client";
import { readApiSession, useSignedInUserId } from "./session";
import { shownName } from "../shownName";
import { leavePeople, leavingFor, returnPeople } from "../leaving";

/**
 * The account's blocks and mutes, kept on its Pod and read through the Memory API, so a block or mute made in any
 * app or in the Pod's Settings shows here, and an unblock or unmute here applies everywhere.
 */

export type ModerationAction = "block" | "mute";

export type ModeratedAccount = {
  /** The Pod entry; a new one is made each time the account is blocked or muted again. */
  id: string;
  subjectId: string;
  protocol: "atproto" | "activitypub";
  name: string;
  handle: string;
  avatar?: string;
  /** A block kept in the Pod and applied by Paper only: nothing is published to the fediverse or Bluesky. */
  private?: boolean;
};

type ApiAccount = {
  id?: unknown;
  subjectCanonicalId?: unknown;
  subjectProtocol?: unknown;
  name?: unknown;
  handle?: unknown;
  avatar?: unknown;
  private?: unknown;
};

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

/** A readable stand-in for an address: the host and last path part of a fediverse actor, or a DID as it is. */
function addressLabel(subjectId: string) {
  try {
    const url = new URL(subjectId);
    const last = url.pathname.split("/").filter(Boolean).pop();
    return last && !last.startsWith("did:") ? `@${last.replace(/^@/, "")}@${url.host}` : url.host;
  } catch {
    return subjectId;
  }
}

export function moderatedAccountOf(raw: ApiAccount): ModeratedAccount | null {
  const id = text(raw.id);
  const subjectId = text(raw.subjectCanonicalId);
  if (!id || !subjectId) return null;
  const handle = text(raw.handle) || addressLabel(subjectId);
  const avatar = text(raw.avatar);
  return {
    id,
    subjectId,
    protocol: text(raw.subjectProtocol) === "atproto" || subjectId.startsWith("did:") ? "atproto" : "activitypub",
    name: shownName(text(raw.name)) || handle,
    handle,
    ...(avatar ? { avatar } : {}),
    ...(raw.private === true ? { private: true } : {}),
  };
}

const sameId = (a: string, b: string) => a.replace(/\/$/, "") === b.replace(/\/$/, "");
/** The Pod entries (blocks or mutes) that name this person, on either network. */
export function moderationEntries(list: ModeratedAccount[], person: { uri: string | null; did: string | null }): ModeratedAccount[] {
  return list.filter((entry) => (person.uri && sameId(entry.subjectId, person.uri)) || (person.did && entry.subjectId === person.did));
}

type Lists = { blocks: ModeratedAccount[]; mutes: ModeratedAccount[] };
// One read answers both lists: the blocks and mutes screens loading together share it, but only while the same
// session is signed in, so one account's private lists are never handed to another.
let inFlight: { session: string; request: Promise<Lists> } | null = null;

export function fetchModeratedAccounts(): Promise<Lists> {
  const session = readApiSession()?.token ?? "";
  if (inFlight && inFlight.session === session) return inFlight.request;
  const list = (items: ApiAccount[] | undefined) =>
    (Array.isArray(items) ? items : []).map(moderatedAccountOf).filter((item): item is ModeratedAccount => item !== null);
  const request = apiRequest<{ blocks?: ApiAccount[]; mutes?: ApiAccount[] }>("at/moderation/accounts")
    .then((result) => ({ blocks: list(result.blocks), mutes: list(result.mutes) }))
    .finally(() => { if (inFlight?.request === request) inFlight = null; });
  inFlight = { session, request };
  return request;
}

/** A change was made: a read started before it may answer with the old list, so later reads start afresh. */
function forgetReadInFlight() {
  inFlight = null;
}

export function removeModeration(action: ModerationAction, id: string) {
  const query = new URLSearchParams({ action, id });
  forgetReadInFlight();
  return apiRequest<unknown>(`at/moderation/author?${query.toString()}`, { method: "DELETE" });
}

/** Shown when the Pod can't keep a block private; the block is then not made at all, never made in public instead. */
export const PRIVATE_BLOCK_UNSUPPORTED = t`Your Pod can’t keep a block private yet. Nothing was blocked.`;

export const isPrivateBlockUnsupported = (error: unknown) =>
  error instanceof MemoryApiRequestError && error.status === 409;

type Subject = Pick<ModeratedAccount, "subjectId" | "protocol" | "private">;

function askModeration(action: ModerationAction, account: Subject) {
  forgetReadInFlight();
  return apiRequest<unknown>("at/moderation/author", {
    method: "POST",
    body: JSON.stringify({
      action,
      source: account.protocol === "atproto" ? "atproto" : "activitypods",
      authorWebId: account.subjectId,
      ...(action === "block" && account.private ? { private: true } : {}),
    }),
  });
}

/** Who is known, from a block, to be one person on both networks: the Pod blocks and unblocks both sides together. */
const sides = new Map<string, string[]>();
/** Everyone a block or mute of this entry is about. A mute is kept for each side by itself. */
export const sidesOf = (action: ModerationAction, id: string) => (action === "block" ? sides.get(id) : undefined) ?? [id];

/**
 * Blocks or mutes a person, under each of `accounts` in turn. Their posts, under any of `ids`, leave the lists at once,
 * before the Pod answers; those it then doesn't block or mute come back, and the error is passed on.
 */
export async function moderatePerson(action: ModerationAction, accounts: Subject[], ids = accounts.flatMap(({ subjectId }) => sidesOf(action, subjectId))) {
  if (action === "block" && ids.length > 1) for (const id of ids) sides.set(id, ids);
  const by = leavingFor();
  const went = leavePeople(action, ids, by);
  const done: string[] = [];
  try {
    for (const account of accounts) {
      // Another account signed in meanwhile: the rest was not asked for in its name.
      if (leavingFor() !== by) return;
      await askModeration(action, account);
      done.push(account.subjectId);
    }
  } catch (error) {
    returnPeople(action, went.filter((id) => !done.includes(id)), by);
    throw error;
  }
}

export const addModeration = (action: ModerationAction, account: Subject) => moderatePerson(action, [account]);

// stale: put back on the Pod, but its new entry not read yet (an Unmute or Unblock needs that entry).
type Row = ModeratedAccount & { on: boolean; stale?: boolean };

/**
 * One list (blocks or mutes) for the signed-in account. An account unblocked or unmuted here stays on the list,
 * switched off, until the screen is left, so it can be put back with one tap.
 */
export function usePodModeration(action: ModerationAction) {
  const userId = useSignedInUserId();
  const [rows, setRows] = useState<Row[]>([]);
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "error">("loading");
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const generation = useRef(0);
  // A change in progress, and whether the list was opened meanwhile: that read waits for the change to answer,
  // so it can't capture the list from before the change and answer after it.
  const changing = useRef(false);
  const openAfterChange = useRef(false);

  // The account these rows belong to: a sign-out or switch hides them until the new account's list arrives.
  const [owner, setOwner] = useState<number | null>(null);

  // Reads the list for one account; `keep` holds rows switched off on screen, which stay until it is left.
  // A read in flight: rows can't be changed meanwhile, or its older answer could undo the change on screen.
  const [reading, setReading] = useState(false);
  const read = useCallback((forUser: number, keep: Row[]) => {
    const mine = ++generation.current;
    setReading(true);
    return fetchModeratedAccounts().then(
      (lists) => {
        if (mine !== generation.current) return;
        setReading(false);
        const live = (action === "block" ? lists.blocks : lists.mutes).map((account) => ({ ...account, on: true }));
        const offKept = keep.filter((row) => !row.on && !live.some((item) => item.subjectId === row.subjectId));
        setOwner(forUser);
        setRows([...live, ...offKept]);
        setStatus("ready");
        return true;
      },
      () => {
        if (mine !== generation.current) return false;
        setReading(false);
        setStatus("error");
        return false;
      },
    );
  }, [action]);
  const load = useCallback(async (forUser: number | null, keep: Row[] = []) => {
    if (forUser === null) return false;
    const done = await read(forUser, keep);
    if (done) setError(null);
    return done === true;
  }, [read]);

  useEffect(() => {
    if (userId === null) {
      generation.current += 1;
      return;
    }
    // Started from a timer, not the effect itself, so the read's own state changes happen outside the render.
    const timer = setTimeout(() => { void read(userId, []); }, 0);
    return () => clearTimeout(timer);
  }, [userId, read]);

  const toggle = useCallback(async (row: Row) => {
    if (pending || reading || userId === null || owner !== userId) return;
    if (row.stale) {
      // Read the new entry first; Unmute or Unblock then works on it.
      setPending(row.subjectId);
      const done = await load(userId, rows);
      setPending(null);
      if (!done) setError(t`Your Pod's list didn't load. Try again.`);
      return;
    }
    // The session this change was made in: if another account signs in meanwhile, its answer changes nothing here.
    const session = readApiSession()?.token;
    const stillSame = () => readApiSession()?.token === session;
    setPending(row.subjectId);
    changing.current = true;
    setError(null);
    // Any read still answering predates this change: drop its answer and don't share it with the next read.
    generation.current += 1;
    forgetReadInFlight();
    try {
      if (row.on) {
        await removeModeration(action, row.id);
        if (!stillSame()) return;
        returnPeople(action, sidesOf(action, row.subjectId));
        forgetReadInFlight();
        setRows((current) => current.map((item) => (item.subjectId === row.subjectId ? { ...item, on: false } : item)));
      } else {
        await addModeration(action, row);
        if (!stillSame()) return;
        // The other list's screen may have started a shared read while this change was on its way, and that
        // read can predate it: the refresh below must not reuse it.
        forgetReadInFlight();
        const back = rows.map((item) => (item.subjectId === row.subjectId ? { ...item, on: true, stale: true } : item));
        setRows(back);
        const done = await load(userId, back);
        if (!done && stillSame()) {
          setError(action === "block"
            ? t`Blocked on your Pod, but the list didn't refresh. Try again.`
            : t`Muted on your Pod, but the list didn't refresh. Try again.`);
        }
      }
    } catch (cause) {
      if (!stillSame()) return;
      setError(!row.on && isPrivateBlockUnsupported(cause) ? PRIVATE_BLOCK_UNSUPPORTED : action === "block"
        ? (row.on ? t`Your Pod did not unblock this account. Try again.` : t`Your Pod did not block this account. Try again.`)
        : (row.on ? t`Your Pod did not unmute this account. Try again.` : t`Your Pod did not mute this account. Try again.`));
    } finally {
      setPending(null);
      changing.current = false;
      if (openAfterChange.current) {
        openAfterChange.current = false;
        if (stillSame() && userId !== null) void read(userId, []);
      }
    }
  }, [action, load, owner, pending, read, reading, rows, userId]);

  const shown = userId !== null && owner === userId ? rows : [];
  return {
    signedIn: userId !== null,
    rows: shown,
    count: shown.filter((row) => row.on).length,
    status: userId === null ? "idle" : owner === userId ? status : status === "error" ? "error" : "loading",
    pending,
    /** True while a read is answering, when rows can't be changed. */
    busy: pending !== null || reading,
    error,
    toggle,
    /** A fresh read on opening the screen: accounts switched off on an earlier visit are gone. */
    open: () => {
      if (changing.current) {
        openAfterChange.current = true;
        return Promise.resolve(true);
      }
      return load(userId);
    },
    /** Read again within this visit, keeping the accounts switched off on screen. */
    reload: () => load(userId, owner === userId ? rows : []),
  };
}
