import { useEffect, useSyncExternalStore } from "react";
import { MemoryApiRequestError } from "./api/client";
import { readApiSession, subscribeToSession } from "./api/session";
import { chatApi } from "./e2ee/api";
import { fromBase64, wipe } from "./e2ee/bytes";
import { deviceRecoveryKey } from "./e2ee/client";
import { makeDeviceKey, openJson, recoveryKeyId, sealJson, vaultKey } from "./e2ee/keys";

/**
 * Where a person's own key for a service is kept, so that whoever runs their Pod can't have it (nor Memory, which never
 * gets it):
 *
 *  - On this device, sealed by a key made here that no script can read out (IndexedDB, one database for each kind).
 *  - In the account's vault on the Pod, sealed with the settings key from the account's recovery key, like Chat and
 *    keyword filters: the Pod keeps bytes it can't open, and the person's other devices can. A device without the
 *    recovery key keeps the key to itself until it has one.
 *
 * The newest change wins, a removal too: it replaces the sealed key.
 */

export type KeyState<Shown> = {
  /** What is in use, without its key. */
  own: Shown | null;
  /**
   * Whether the person's other devices have it too: "device" until Chat encryption is on here, "later" when the Pod
   * couldn't be reached, "asking" until it answers, and "sealed" when the Pod has a copy that this device can't open.
   */
  kept: "everywhere" | "device" | "later" | "asking" | "sealed";
};

/** Nothing here, and it isn't known whether another device of theirs has set something. */
export const undecided = <Shown>({ own, kept }: KeyState<Shown>) => !own && (kept === "later" || kept === "asking" || kept === "sealed");

const FRESH_MS = 10 * 60_000;
/** Asked again sooner while it isn't known. */
const UNDECIDED_MS = 60_000;
const VAULT_MS = 20_000;

const account = () => readApiSession()?.user.webId ?? null;

/** Stops what is under way for an account that isn't the one signed in any more, here or in another tab. */
function still(actor: string) {
  if (account() !== actor) throw new Error("SIGNED_OUT");
}

/** Fails when the Pod takes long, so that what follows doesn't wait for good. */
export const within = <T>(ms: number, work: Promise<T>) =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("TIMEOUT")), ms);
    work.then(resolve, reject).finally(() => clearTimeout(timer));
  });

/**
 * Whether a sealed item that can't be opened here holds a key, not a removal: { v, own: null, changedAt } is 44 characters
 * and the seal adds 28, while with the shortest key it is over 100.
 */
const holdsKey = (ciphertext: string) => fromBase64(ciphertext).length > 84;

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

type Kind<Own, Shown> = {
  /** The database on this device, and what its seal says it is. */
  database: string;
  label: string;
  /** Its item in the vault: "settings:…". */
  item: string;
  /** What the app shows of it: never the key. */
  inUse: (own: Own) => Shown;
};

/** The place for one kind of key. */
export function ownKeyStore<Own, Shown>({ database, label, item: ITEM, inUse }: Kind<Own, Shown>) {
  type Doc = { v: 1; own: Own | null; changedAt: number };
  type Kept = { actor: string; key: CryptoKey; sealed: string };
  type State = KeyState<Shown>;
  const LOCAL_AAD = (actor: string) => `${label}\n${actor}`;
  const VAULT_AAD = (keyId: string) => `settings\n${ITEM}\n${keyId}`;

  const STORE = "own";
  async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const opened = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(database, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "actor" });
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      return await new Promise<T>((resolve, reject) => {
        const transaction = opened.transaction(STORE, mode);
        const request = work(transaction.objectStore(STORE));
        transaction.oncomplete = () => resolve(request.result);
        transaction.onabort = transaction.onerror = () => reject(transaction.error ?? request.error);
      });
    } finally {
      opened.close();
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

  /**
   * On signing out: a shared computer keeps nobody's key. With `actor`, only that account's goes, as others are still
   * signed in here. The vault still has it for the person's devices.
   */
  async function forget(actor?: string): Promise<void> {
    show(null);
    clearTimeout(again);
    const clear = () => run<undefined>("readwrite", (store) => (actor ? store.delete(actor) : store.clear())).then(() => undefined, () => undefined);
    await clear();
    // Once more after what was under way.
    await inTurn(clear);
  }

  // ---- The vault on the Pod ----

  async function readVault({ key, keyId }: Vault): Promise<{ doc: Doc | null; version: number; sealed: boolean }> {
    try {
      const item = await chatApi.vaultGet(ITEM);
      const doc = item.keyId === keyId ? await openJson<Doc>(key, fromBase64(item.ciphertext), VAULT_AAD(keyId)).catch(() => null) : null;
      return { doc: isDoc(doc) ? doc : null, version: item.version, sealed: !isDoc(doc) && holdsKey(item.ciphertext) };
    } catch (error) {
      if (error instanceof MemoryApiRequestError && error.status === 404) return { doc: null, version: 0, sealed: false };
      throw error;
    }
  }

  /** Whether the vault has a key, for a device that can't open the vault. */
  async function vaultHasKey(): Promise<boolean> {
    try {
      return holdsKey((await chatApi.vaultGet(ITEM)).ciphertext);
    } catch (error) {
      // None, or a vault this app has no part in: then none of its devices could have put a key there.
      if (error instanceof MemoryApiRequestError && error.status >= 400 && error.status < 500 && error.status !== 408 && error.status !== 429) return false;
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
      const { doc: remote, version, sealed } = await readVault(vault);
      mine();
      if (remote && (!local || remote.changedAt >= local.changedAt)) {
        if (remote.changedAt !== local?.changedAt) await writeLocal(actor, remote, mine);
        return remote;
      }
      if (!local) {
        if (sealed) throw new Error("SEALED");
        return null;
      }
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

  let seen: { actor: string; state: State; at: number } | null = null;
  let queue: Promise<unknown> = Promise.resolve();
  let asking: string | null = null;
  let again: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<() => void>();

  function show(next: typeof seen) {
    seen = next;
    for (const listener of listeners) listener();
  }

  /** One at a time, so a change and a read of the vault don't cross. */
  function inTurn<T>(work: () => Promise<T>): Promise<T> {
    const turn = queue.then(work, work);
    queue = turn.catch(() => undefined);
    return turn;
  }

  async function settle(actor: string): Promise<State> {
    let doc = await readLocal(actor);
    const tell = (kept: KeyState<Shown>["kept"]) => {
      const state = { own: doc?.own ? inUse(doc.own) : null, kept };
      if (account() !== actor) return state;
      show({ actor, state, at: Date.now() });
      // Posts on screen wait for the answer, so it is asked for again without them coming and going.
      clearTimeout(again);
      if (kept === "later" && undecided(state)) again = setTimeout(() => { if (listeners.size > 0) void read().catch(() => undefined); }, UNDECIDED_MS);
      return state;
    };
    const turn = { over: false };
    // What is on this device counts at once.
    if (seen?.actor !== actor) tell("asking");
    try {
      const vault = await openVault(actor);
      // What was set or removed here counts here.
      if (!vault) return tell(!doc && (await within(VAULT_MS, vaultHasKey())) ? "sealed" : "device");
      doc = await within(VAULT_MS, sync(actor, vault, doc, turn));
      return tell("everywhere");
    } catch (error) {
      // This device's copy is what counts until the vault answers.
      turn.over = true;
      return tell((error as Error).message === "SEALED" ? "sealed" : "later");
    }
  }

  /** Reads what the account has set again. */
  async function read(): Promise<State | null> {
    const actor = account();
    return actor ? inTurn(() => settle(actor)) : null;
  }

  /** What the account has set; null until it is known, and signed out. Read once for all who ask. */
  function useKey(wanted = true): State | null {
    const actor = useSyncExternalStore(subscribeToSession, account);
    const current = useSyncExternalStore(
      (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      () => seen,
    );
    useEffect(() => {
      if (!wanted || !actor || asking === actor || (seen?.actor === actor && Date.now() - seen.at < (undecided(seen.state) ? UNDECIDED_MS : FRESH_MS))) return;
      asking = actor;
      void read().catch(() => undefined).finally(() => { if (asking === actor) asking = null; });
    }, [actor, wanted]);
    return current && current.actor === actor ? current.state : null;
  }

  async function change(actor: string | null, own: Own | null): Promise<State> {
    if (!actor) throw new Error("SIGNED_OUT");
    return inTurn(async () => {
      // Newer than what it replaces, also when the clock of the device that made that runs ahead.
      await settle(actor);
      const before = await readLocal(actor);
      await writeLocal(actor, { v: 1, own, changedAt: Math.max(Date.now(), (before?.changedAt ?? 0) + 1) });
      return settle(actor);
    });
  }

  /**
   * With its key, for asking the service itself; null when there is none. Fails when that isn't sure: what was meant for
   * the person's own service must not go to another.
   */
  const open = async (): Promise<Own | null> => {
    const actor = account();
    if (!actor) throw new Error("SIGNED_OUT");
    const doc = await readLocal(actor);
    still(actor);
    const known = seen?.actor === actor ? seen : null;
    if (doc) {
      // Removed in another tab.
      if (!doc.own && known?.state.own) show({ ...known, state: { ...known.state, own: null } });
      return doc.own;
    }
    if (known?.state.own) {
      // Gone from here, by a sign-out in another tab or by the browser: the vault may still have it.
      await read();
      const again = (await readLocal(actor))?.own;
      still(actor);
      if (again) return again;
      throw new Error("KEY_LOST");
    }
    if (known && undecided(known.state)) throw new Error("UNDECIDED");
    return null;
  };
  /** Checks what is new first, for who asked: also when someone else signs in while that takes its time. */
  const save = async (check: () => Promise<Own>) => {
    const actor = account();
    return change(actor, await check());
  };
  return { use: useKey, read, open, save, remove: () => change(account(), null), forget };
}
