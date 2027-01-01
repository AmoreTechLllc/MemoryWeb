/**
 * This device's encrypted-Chat records in IndexedDB, one per account (actor URI). CryptoKeys are stored as they are
 * (structured clone keeps a non-extractable key non-extractable); everything secret is sealed by the device key.
 */

const DB_NAME = "paper-e2ee";
const STORE = "devices";
/** Keyword filters on this device, one record per account, read by the page and by the service worker (sw.js). */
const FILTERS_STORE = "filters";
// 2 added the filters store. The service worker opens the same version and makes the same stores.
const DB_VERSION = 2;

export type DeviceRecord = {
  actor: string;
  deviceKey: CryptoKey;
  /** The recovery key, sealed by the device key; absent until this device has it. */
  recoverySealed?: string;
  /** The MLS client's whole state, sealed by the device key. */
  mlsSealed?: string;
  /** Published KeyPackages of this client: ref -> the Pod's URI for it (once known). */
  keyPackages: Record<string, { suite: string; lastResort: boolean; ref: string; uri?: string; at: number }>;
  /** Groups this client is in: MLS group id -> the conversation it belongs to and who started it. */
  groups?: Record<string, { conversation?: string; startedBy?: string }>;
  /** Ids of activities this client posted (they are in the messages collection too, and must not be re-read). */
  sent: string[];
  /** Ids of MLS activities already taken in, newest last, kept to a few thousand. */
  processed: string[];
  updatedAt: number;
};

let dbPromise: Promise<IDBDatabase> | null = null;

function db(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE, { keyPath: "actor" });
        if (!request.result.objectStoreNames.contains(FILTERS_STORE)) request.result.createObjectStore(FILTERS_STORE, { keyPath: "actor" });
      };
      request.onsuccess = () => {
        const database = request.result;
        // A newer version opened elsewhere (another tab, or the service worker after an update) waits on this one.
        database.onversionchange = () => {
          database.close();
          dbPromise = null;
        };
        resolve(database);
      };
      request.onerror = () => {
        dbPromise = null;
        reject(request.error ?? new Error("IndexedDB is unavailable"));
      };
    });
  }
  return dbPromise;
}

function run<T>(mode: IDBTransactionMode, body: (store: IDBObjectStore) => IDBRequest<T>, storeName = STORE): Promise<T> {
  return db().then(
    database =>
      new Promise<T>((resolve, reject) => {
        const tx = database.transaction(storeName, mode);
        const request = body(tx.objectStore(storeName));
        tx.oncomplete = () => resolve(request.result);
        tx.onerror = () => reject(tx.error ?? request.error);
        tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted"));
      }),
  );
}

export async function readDevice(actor: string): Promise<DeviceRecord | null> {
  return (await run<DeviceRecord | undefined>("readonly", s => s.get(actor) as IDBRequest<DeviceRecord | undefined>)) ?? null;
}

export async function writeDevice(record: DeviceRecord): Promise<void> {
  await run("readwrite", s => s.put({ ...record, updatedAt: Date.now() }));
}

export async function deleteDevice(actor: string): Promise<void> {
  await run("readwrite", s => s.delete(actor));
}

/** Keeps a bounded id list: appends new ids, drops the oldest past `limit`. */
export function remember(list: string[], ids: string[], limit = 4000): string[] {
  const seen = new Set(list);
  const next = [...list];
  for (const id of ids) {
    if (seen.has(id)) continue;
    next.push(id);
    seen.add(id);
  }
  return next.length > limit ? next.slice(next.length - limit) : next;
}

/**
 * An account's keyword filters on this device: sealed by a key of their own (non-extractable, made here), so they
 * aren't readable as plain text in the browser's storage. The service worker opens them to check pushes.
 */
export type FilterRecord = { actor: string; key: CryptoKey; sealed?: string; updatedAt: number };

export async function readFilterRecord(actor: string): Promise<FilterRecord | null> {
  return (await run<FilterRecord | undefined>("readonly", s => s.get(actor) as IDBRequest<FilterRecord | undefined>, FILTERS_STORE)) ?? null;
}

export async function writeFilterRecord(record: FilterRecord): Promise<void> {
  await run("readwrite", s => s.put({ ...record, updatedAt: Date.now() }), FILTERS_STORE);
}

export async function deleteFilterRecord(actor: string): Promise<void> {
  await run("readwrite", s => s.delete(actor), FILTERS_STORE);
}

/** Whose pushes this device gets, kept beside the filters for the service worker. */
export const PUSH_ACTOR = "push-account";

export async function writePushActor(webId: string | null): Promise<void> {
  await run("readwrite", s => (webId ? s.put({ actor: PUSH_ACTOR, webId }) : s.delete(PUSH_ACTOR)) as IDBRequest, FILTERS_STORE);
}
