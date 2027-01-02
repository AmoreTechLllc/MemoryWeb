import { accountShownHere, readApiSession, saveApiSession, subscribeToSession } from "./api/session";
import type { MemoryApiSession } from "./api/types";

/**
 * The accounts signed in to Paper on this device. Each has a sign-in of its own, made at its Pod, and one is shown at
 * a time: its session is the one in lib/api/session.ts, and the others wait here. Nothing tells Memory or a Pod that
 * the same person has them: every request carries the session of the account shown and no other.
 */
export type Face = { name: string; handle: string; avatar?: string };
export type DeviceAccount = Face & { id: number; /** Its sign-in has run out: the person signs in at its Pod again. */ ended: boolean };
type Kept = { session: MemoryApiSession; face: Face };

const KEPT_KEY = "paper-accounts";
const FACE_KEY = "paper-account-face";
/** Whose drafts, lists and choices are in place on this device. */
const OWNER_KEY = "paper-local-owner";
const putAwayKey = (id: number) => `paper-account-data:${id}`;
const CHANGE_EVENT = "paper:accounts-change";

/**
 * What Paper keeps on the device for one account. It is put away while another account is shown, so a draft, a muted
 * person or who may reply never carries over. How Paper looks and plays (theme, text size, captions, language) is the
 * device's. Keys that end in an account's id, and the databases, tell accounts apart themselves.
 */
export const ACCOUNT_KEYS = [
  "paper:composer-drafts",
  "paper:klipy-reader",
  "paper-alert-accounts",
  "paper-alert-audience",
  "paper-blocked-accounts",
  "paper-clip-learning",
  "paper-follow-request-states",
  "paper-followed-feeds",
  "paper-keyword-filters",
  "paper-known-to-feeds",
  "paper-lists",
  "paper-livepulse-hidden-sources",
  "paper-livepulse-history",
  "paper-livepulse-sources",
  "paper-moderation-lists",
  "paper-muted-accounts",
  "paper-pinned-feeds",
  "paper-post-language",
  "paper-profile-private-note",
  "paper-push",
  "paper-push-account",
  "paper-reader-source-subs",
  "paper-quote-default",
  "paper-reply-default",
  "paper-saved-posts",
  "paper-story-people",
  "paper-trusted-verification-sources",
] as const;

function readJson<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") as T | null;
  } catch {
    return null;
  }
}

const isLive = (session: MemoryApiSession) => Date.parse(session.expiresAt) > Date.now();

function readKept(): Kept[] {
  const list = readJson<Kept[]>(KEPT_KEY);
  return Array.isArray(list) ? list.filter((one) => one?.session?.token && typeof one.session.user?.id === "number") : [];
}

function writeKept(list: Kept[]) {
  if (list.length) localStorage.setItem(KEPT_KEY, JSON.stringify(list));
  else localStorage.removeItem(KEPT_KEY);
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

const plainFace = ({ user }: MemoryApiSession): Face => ({ name: user.name, handle: user.atprotoHandle ? `@${user.atprotoHandle}` : "" });

/** How the account shown looks, for the list once another one is shown. */
export function rememberFace(id: number, face: Face) {
  try {
    localStorage.setItem(FACE_KEY, JSON.stringify({ id, face }));
  } catch {
    // The list shows its name from sign-in.
  }
}

function faceOf(session: MemoryApiSession): Face {
  const seen = readJson<{ id: number; face: Face }>(FACE_KEY);
  return seen?.id === session.user.id && seen.face ? seen.face : plainFace(session);
}

/** The other accounts signed in on this device, in the order they were added. */
export function otherAccounts(): DeviceAccount[] {
  const shown = readApiSession()?.user.id;
  return readKept()
    .filter(({ session }) => session.user.id !== shown)
    .map(({ session, face }) => ({ ...plainFace(session), ...face, id: session.user.id, ended: !isLive(session) }));
}

export function subscribeToAccounts(onChange: () => void) {
  const onStorage = (event: StorageEvent) => { if (event.key === KEPT_KEY) onChange(); };
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  const stop = subscribeToSession(onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
    stop();
  };
}

/** Runs a change of these entries whole or not at all: when the device has no room they are put back as they were. */
function whole(keys: string[], change: () => void) {
  const before = keys.map((key) => [key, localStorage.getItem(key)] as const);
  try {
    change();
  } catch (error) {
    // All gone first: what was there fits again.
    for (const key of keys) localStorage.removeItem(key);
    for (const [key, value] of before) if (value !== null) localStorage.setItem(key, value);
    throw error;
  }
}

const ownerNow = () => Number(localStorage.getItem(OWNER_KEY)) || null;
const handedOver = (to: number) => {
  const owner = ownerNow();
  return [...ACCOUNT_KEYS, OWNER_KEY, putAwayKey(to), ...(owner === null ? [] : [putAwayKey(owner)])];
};

/** What is kept on the device changes hands. Called within `whole`. */
function handOver(to: number) {
  const owner = ownerNow();
  if (owner === to) return;
  // Without an owner, what is there is from before Paper kept several accounts: it stays with who signs in, as it did.
  if (owner !== null) {
    const held = ACCOUNT_KEYS.flatMap((key) => {
      const value = localStorage.getItem(key);
      return value === null ? [] : [[key, value] as const];
    });
    if (held.length) localStorage.setItem(putAwayKey(owner), JSON.stringify(Object.fromEntries(held)));
    else localStorage.removeItem(putAwayKey(owner));
    for (const key of ACCOUNT_KEYS) localStorage.removeItem(key);
  }
  const back = readJson<Record<string, unknown>>(putAwayKey(to));
  // Gone first, so there is room for it in its own place.
  localStorage.removeItem(putAwayKey(to));
  for (const key of ACCOUNT_KEYS) {
    const value = back?.[key];
    if (typeof value === "string") localStorage.setItem(key, value);
  }
  localStorage.setItem(OWNER_KEY, String(to));
}

/** Whose entries this tab works with, to say later for whom something was being saved. */
export const savingFor = () => accountShownHere() ?? ownerNow();

/**
 * Changes one of ACCOUNT_KEYS for the account that asked for it, also when another tab has put that account's away by
 * the time there is something to save.
 */
export function changeEntry(account: number | null, key: (typeof ACCOUNT_KEYS)[number], change: (before: string | null) => string) {
  const owner = ownerNow();
  if (account === null || owner === null || owner === account) {
    localStorage.setItem(key, change(localStorage.getItem(key)));
    return;
  }
  const away = readJson<Record<string, string>>(putAwayKey(account)) ?? {};
  localStorage.setItem(putAwayKey(account), JSON.stringify({ ...away, [key]: change(away[key] ?? null) }));
}

/** Once at start: what is on the device belongs to the account that is signed in. */
export function claimDevice() {
  const id = readApiSession()?.user.id;
  try {
    if (id !== undefined) whole(handedOver(id), () => handOver(id));
  } catch {
    // Storage is full or closed: nothing moved.
  }
}

/**
 * Shows this account; the one shown until now waits with the others. Says whether another one's place was taken.
 * Throws, with everything as it was, when the device has no room.
 */
export function showAccount(session: MemoryApiSession): boolean {
  const before = readApiSession();
  const id = session.user.id;
  const owner = ownerNow();
  const kept = readKept();
  const rest = kept.filter((one) => one.session.user.id !== id);
  if (before && before.user.id !== id) {
    const waiting = { session: before, face: faceOf(before) };
    const at = rest.findIndex((one) => one.session.user.id === before.user.id);
    if (at >= 0) rest[at] = waiting;
    else rest.push(waiting);
  }
  const face = kept.find((one) => one.session.user.id === id)?.face;
  whole([...handedOver(id), KEPT_KEY, FACE_KEY], () => {
    writeKept(rest);
    handOver(id);
    if (face) rememberFace(id, face);
    saveApiSession(session);
  });
  return (before !== null && before.user.id !== id) || (owner !== null && owner !== id);
}

/** The sign-in of a waiting account, while it lasts. */
export function waitingSession(id: number): MemoryApiSession | null {
  const session = readKept().find((one) => one.session.user.id === id)?.session;
  return session && isLive(session) ? session : null;
}

/** The waiting account to show once the one shown signs out. */
export function nextAccount(): MemoryApiSession | null {
  const shown = readApiSession()?.user.id;
  return readKept().find(({ session }) => session.user.id !== shown && isLive(session))?.session ?? null;
}

/** Takes every waiting account off this device and gives the sign-ins to end. */
export function dropWaiting(): MemoryApiSession[] {
  localStorage.removeItem(FACE_KEY);
  const sessions = readKept().map(({ session }) => session).filter(isLive);
  writeKept([]);
  return sessions;
}
