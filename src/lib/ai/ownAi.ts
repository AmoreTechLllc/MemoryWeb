import { useEffect, useSyncExternalStore } from "react";
import { MemoryApiRequestError } from "../api/client";
import { readApiSession, subscribeToSession } from "../api/session";
import { chatApi } from "../e2ee/api";
import { fromBase64, wipe } from "../e2ee/bytes";
import { deviceRecoveryKey } from "../e2ee/client";
import { makeDeviceKey, openJson, recoveryKeyId, sealJson, vaultKey } from "../e2ee/keys";
import { harmIn, readOwnAi, tryOwnAi, type AiDetails, type AiServiceId, type HarmKind, type OwnAi } from "./service";

/**
 * Where a person's own AI key is kept, so that whoever runs their Pod can't have it (nor Memory, which never gets it):
 *
 *  - On this device, sealed by a key made here that no script can read out (store "paper-ai" in IndexedDB).
 *  - In the account's vault on the Pod, sealed with the settings key from the account's recovery key, like Chat and
 *    keyword filters: the Pod keeps bytes it can't open, and the person's other devices can. A device without the
 *    recovery key keeps the AI key to itself until it has one.
 *
 * The newest change wins, a removal too: it replaces the sealed key.
 */

type Doc = { v: 1; own: OwnAi | null; changedAt: number };
type Kept = { actor: string; key: CryptoKey; sealed: string };

/** The setting that turns the look at posts off (lib/settings.ts); on once there is a service. */
export const CHECK_OFF = "ai-check-off";

const ITEM = "settings:ai";
const LOCAL_AAD = (actor: string) => `own-ai\n${actor}`;
const VAULT_AAD = (keyId: string) => `settings\n${ITEM}\n${keyId}`;
const FRESH_MS = 10 * 60_000;
/** A post waits this long at most. */
const CHECK_MS = 6_000;
const VAULT_MS = 20_000;

// ---- This device's copy ----

const STORE = "own";
async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("paper-ai", 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "actor" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(STORE, mode);
      const request = work(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = transaction.onerror = () => reject(transaction.error ?? request.error);
    });
  } finally {
    database.close();
  }
}

const isDoc = (value: unknown): value is Doc => (value as Doc | null)?.v === 1 && typeof (value as Doc).changedAt === "number";

async function readLocal(actor: string): Promise<Doc | null> {
  try {
    const kept = await run<Kept | undefined>("readonly", (store) => store.get(actor) as IDBRequest<Kept | undefined>);
    const doc = kept && (await openJson<Doc>(kept.key, fromBase64(kept.sealed), LOCAL_AAD(actor)));
    return isDoc(doc) ? doc : null;
  } catch {
    return null;
  }
}

async function writeLocal(actor: string, doc: Doc, check = () => still(actor)): Promise<void> {
  const key = await makeDeviceKey();
  const sealed = await sealJson(key, doc, LOCAL_AAD(actor));
  check();
  await run("readwrite", (store) => store.put({ actor, key, sealed } satisfies Kept));
}

/** Stops what is under way for an account that isn't the one signed in any more, here or in another tab. */
function still(actor: string) {
  if (account() !== actor) throw new Error("SIGNED_OUT");
}

/** On signing out: a shared computer keeps nobody's key. The vault still has it for the person's devices. */
export async function forgetOwnAi(): Promise<void> {
  show(null);
  const forget = () => run("readwrite", (store) => store.clear()).then(() => undefined, () => undefined);
  await forget();
  // Once more after what was under way.
  await inTurn(forget);
}

// ---- The vault on the Pod ----

type Vault = { key: CryptoKey; keyId: string };

async function openVault(actor: string): Promise<Vault | null> {
  const recoveryKey = await deviceRecoveryKey(actor).catch(() => null);
  if (!recoveryKey) return null;
  try {
    return { key: await vaultKey(recoveryKey, "settings"), keyId: await recoveryKeyId(recoveryKey) };
  } finally {
    wipe(recoveryKey);
  }
}

async function readVault({ key, keyId }: Vault): Promise<{ doc: Doc | null; version: number }> {
  try {
    const item = await chatApi.vaultGet(ITEM);
    const doc = item.keyId === keyId ? await openJson<Doc>(key, fromBase64(item.ciphertext), VAULT_AAD(keyId)).catch(() => null) : null;
    return { doc: isDoc(doc) ? doc : null, version: item.version };
  } catch (error) {
    if (error instanceof MemoryApiRequestError && error.status === 404) return { doc: null, version: 0 };
    throw error;
  }
}

/** The newer of this device's copy and the vault's, in both places afterwards. */
async function sync(actor: string, vault: Vault, local: Doc | null, turn: { over: boolean }): Promise<Doc | null> {
  // Given up on: what came after it has been changed since, and stays as it is.
  const mine = () => {
    if (turn.over) throw new Error("TIMEOUT");
    still(actor);
  };
  for (let attempt = 0; attempt < 4; attempt++) {
    mine();
    const { doc: remote, version } = await readVault(vault);
    mine();
    if (remote && (!local || remote.changedAt >= local.changedAt)) {
      if (remote.changedAt !== local?.changedAt) await writeLocal(actor, remote, mine);
      return remote;
    }
    if (!local) return null;
    const ciphertext = await sealJson(vault.key, local, VAULT_AAD(vault.keyId));
    mine();
    try {
      await chatApi.vaultPut({ itemKey: ITEM, kind: "settings", ciphertext, keyId: vault.keyId, ifVersion: version });
      return local;
    } catch (error) {
      if (!(error instanceof MemoryApiRequestError) || error.code !== "VAULT_VERSION_CONFLICT") throw error;
    }
  }
  throw new Error("VAULT_BUSY");
}

// ---- What the app shows ----

/** The service in use, without its key. */
export type AiInUse = { service: AiServiceId; url: string | null; model: string | null };
export type AiState = {
  own: AiInUse | null;
  /**
   * Whether the person's other devices have it too: "device" until Chat encryption is on here, "later" when the Pod
   * couldn't be reached, "asking" until it answers.
   */
  kept: "everywhere" | "device" | "later" | "asking";
};

let seen: { actor: string; state: AiState; at: number } | null = null;
let queue: Promise<unknown> = Promise.resolve();
let asking: string | null = null;
const listeners = new Set<() => void>();
const account = () => readApiSession()?.user.webId ?? null;

function show(next: typeof seen) {
  seen = next;
  for (const listener of listeners) listener();
}

const inUse = (doc: Doc | null): AiInUse | null => (doc?.own ? { service: doc.own.service, url: doc.own.url, model: doc.own.model } : null);

/** One at a time, so a change and a read of the vault don't cross. */
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const turn = queue.then(work, work);
  queue = turn.catch(() => undefined);
  return turn;
}

/** Fails when the Pod takes long, so that what follows doesn't wait for good. */
const within = <T>(ms: number, work: Promise<T>) =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("TIMEOUT")), ms);
    work.then(resolve, reject).finally(() => clearTimeout(timer));
  });

async function settle(actor: string): Promise<AiState> {
  let doc = await readLocal(actor);
  const tell = (kept: AiState["kept"]) => {
    const state = { own: inUse(doc), kept };
    if (account() === actor) show({ actor, state, at: Date.now() });
    return state;
  };
  const turn = { over: false };
  // What is on this device counts at once.
  if (seen?.actor !== actor) tell("asking");
  try {
    const vault = await openVault(actor);
    if (!vault) return tell("device");
    doc = await within(VAULT_MS, sync(actor, vault, doc, turn));
    return tell("everywhere");
  } catch {
    // This device's copy is what counts until the vault answers.
    turn.over = true;
    return tell("later");
  }
}

/** Reads the account's own AI service again. */
export async function readOwnAiState(): Promise<AiState | null> {
  const actor = account();
  return actor ? inTurn(() => settle(actor)) : null;
}

/** The account's own AI service; null until it is known, and signed out. */
export function useOwnAi(): AiState | null {
  const actor = useSyncExternalStore(subscribeToSession, account);
  const current = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => seen,
  );
  useEffect(() => {
    if (!actor || asking === actor || (seen?.actor === actor && Date.now() - seen.at < FRESH_MS)) return;
    asking = actor;
    void readOwnAiState().catch(() => undefined).finally(() => { if (asking === actor) asking = null; });
  }, [actor]);
  return current && current.actor === actor ? current.state : null;
}

async function change(actor: string | null, own: OwnAi | null): Promise<AiState> {
  if (!actor) throw new Error("SIGNED_OUT");
  return inTurn(async () => {
    // Newer than what it replaces, also when the clock of the device that made that runs ahead.
    await settle(actor);
    const before = await readLocal(actor);
    await writeLocal(actor, { v: 1, own, changedAt: Math.max(Date.now(), (before?.changedAt ?? 0) + 1) });
    return settle(actor);
  });
}

/** Tries the service from this device, then keeps it. Throws an AiError that says what to put right. */
export async function saveOwnAi(details: AiDetails): Promise<AiState> {
  // For who asked, also when someone else signs in while the service is tried.
  const actor = account();
  return change(actor, await tryOwnAi(readOwnAi(details)));
}

export const removeOwnAi = () => change(account(), null);

/** What a post may come across as, by the person's own service. Nothing when it fails or takes long: it never holds a post up. */
export async function readBeforePosting(text: string): Promise<{ service: AiServiceId; kinds: HarmKind[] } | null> {
  const look = async () => {
    const actor = account();
    const own = actor && (await readLocal(actor))?.own;
    return own ? { service: own.service, kinds: await harmIn(own, text, CHECK_MS) } : null;
  };
  return within(CHECK_MS, look()).catch(() => null);
}
