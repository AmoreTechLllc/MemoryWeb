/**
 * This device's encrypted-Chat records in IndexedDB, one per account (actor URI). CryptoKeys are stored as they are
 * (structured clone keeps a non-extractable key non-extractable); everything secret is sealed by the device key.
 */

const DB_NAME = "paper-e2ee";
const STORE = "devices";
const DB_VERSION = 1;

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
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        dbPromise = null;
        reject(request.error ?? new Error("IndexedDB is unavailable"));
      };
    });
  }
  return dbPromise;
}

function run<T>(mode: IDBTransactionMode, body: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return db().then(
    database =>
      new Promise<T>((resolve, reject) => {
        const tx = database.transaction(STORE, mode);
        const request = body(tx.objectStore(STORE));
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
