import type { PaperKeywordFilter } from "../api/keywordFilterSync";
import { filterEndsAt, matchTermsOf } from "../keywordTerms";
import { chatApi, type VaultItem } from "./api";
import { fromBase64, fromUtf8, utf8 } from "./bytes";
import { makeDeviceKey, open, openJson, recoveryKeyId, seal, sealJson, vaultKey } from "./keys";
import { readFilterRecord, writeFilterRecord } from "./store";

/**
 * The account's keyword filters, kept so the Pod's host can't read them (see "Keyword filters the host can't read"
 * in the "Encrypted Chat in Paper" design):
 *
 *  - In the account's chat vault on the Pod, one item sealed with the filters key from the recovery key, so every
 *    device with the recovery key has them.
 *  - On this device, sealed with a key of this device's own, with the few rules the service worker needs to check
 *    pushes. A device without the recovery key yet keeps its changes here until it gets one.
 *
 * Two devices can change filters at the same time, so a copy is merged rather than replaced: for each filter the
 * newest change wins, and a removal wins over any change made before it.
 */

export type StoredFilter = PaperKeywordFilter & {
  /** When this device or another last changed the filter, in ms. */
  changedAt: number;
  /** The readable copy of this filter on the Pod, while filters are shared with other apps. */
  podId?: string;
  /** What the readable copy said when Paper last wrote or read it, to tell a change made in another app. */
  exportedShape?: string;
};

export type FilterDoc = {
  v: 1;
  filters: StoredFilter[];
  /** Filters removed, by id: when. */
  removed: Record<string, number>;
  /** Readable copies on the Pod that were linked to a filter here, so one removed in another app is told apart. */
  seenPod: string[];
};

export const FILTERS_ITEM = "filters:keyword";
const MAX_REMOVED = 500;
const MAX_SEEN = 2000;
const MAX_FILTERS = 500;

export const emptyDoc = (): FilterDoc => ({ v: 1, filters: [], removed: {}, seenPod: [] });

const shape = (filter: PaperKeywordFilter) => {
  // Bookkeeping fields aren't part of what a filter does.
  const { changedAt: _changed, podId: _pod, exportedShape: _shape, ...rest } = filter as StoredFilter;
  void _changed;
  void _pod;
  void _shape;
  return JSON.stringify(rest);
};

function bounded(removed: Record<string, number>): Record<string, number> {
  const entries = Object.entries(removed);
  if (entries.length <= MAX_REMOVED) return removed;
  return Object.fromEntries(entries.sort((a, b) => b[1] - a[1]).slice(0, MAX_REMOVED));
}

/** The doc after the list on screen became `next`: changed and new filters are stamped, missing ones removed. */
export function applyChange(doc: FilterDoc, next: PaperKeywordFilter[], now = Date.now()): FilterDoc {
  const before = new Map(doc.filters.map(f => [f.id, f]));
  const keep = new Set(next.map(f => f.id));
  const filters: StoredFilter[] = next.slice(0, MAX_FILTERS).map(f => {
    const old = before.get(f.id);
    if (old && shape(old) === shape(f)) return old;
    // The link to a readable copy stays with the filter; what the copy said stays too, so the change is sent to it.
    const link = old ?? (f as StoredFilter);
    return { ...f, changedAt: now, ...(link.podId ? { podId: link.podId } : {}), ...(link.exportedShape ? { exportedShape: link.exportedShape } : {}) };
  });
  const removed = { ...doc.removed };
  for (const f of doc.filters) if (!keep.has(f.id)) removed[f.id] = now;
  for (const f of filters) if (removed[f.id] !== undefined && removed[f.id] < f.changedAt) delete removed[f.id];
  return { v: 1, filters, removed: bounded(removed), seenPod: doc.seenPod };
}

/** Two copies of the doc as one. Order of the filters follows `a`, then what only `b` has. */
export function mergeDocs(a: FilterDoc, b: FilterDoc): FilterDoc {
  const removed: Record<string, number> = { ...a.removed };
  for (const [id, at] of Object.entries(b.removed)) removed[id] = Math.max(removed[id] ?? 0, at);
  const byId = new Map<string, StoredFilter>();
  const order: string[] = [];
  for (const f of [...a.filters, ...b.filters]) {
    const seen = byId.get(f.id);
    if (!seen) order.push(f.id);
    const winner = !seen || f.changedAt > seen.changedAt ? f : seen;
    const other = winner === f ? seen : f;
    // A link to a readable copy that only one copy knows of is kept.
    byId.set(f.id, !winner.podId && other?.podId ? { ...winner, podId: other.podId, ...(other.exportedShape ? { exportedShape: other.exportedShape } : {}) } : winner);
  }
  const filters = order
    .map(id => byId.get(id)!)
    .filter(f => !(removed[f.id] !== undefined && removed[f.id] >= f.changedAt))
    .slice(0, MAX_FILTERS);
  for (const f of filters) delete removed[f.id];
  const seenPod = [...new Set([...a.seenPod, ...b.seenPod])].slice(-MAX_SEEN);
  return { v: 1, filters, removed: bounded(removed), seenPod };
}

/** What the service worker checks a push against: active filters for Notifications or Messages, terms worked out. */
export type PushRule = { terms: string[]; whole: boolean; tagsOnly: boolean; contexts: string[]; hide: boolean; endsAt: number | null };

export function pushRules(doc: FilterDoc): PushRule[] {
  return doc.filters
    .filter(f => !f.paused && (f.contexts.includes("Notifications") || f.contexts.includes("Messages")))
    .map(f => ({
      terms: matchTermsOf(f),
      whole: f.whole,
      tagsOnly: f.scope === "Tags only",
      contexts: f.contexts.filter(c => c === "Notifications" || c === "Messages"),
      hide: f.action === "drop",
      endsAt: filterEndsAt(f),
    }));
}

// ---- This device's copy ----

const LOCAL_AAD = (actor: string) => `keyword-filters\n${actor}`;

export type LocalFilters = { doc: FilterDoc; pending: boolean };

/** This device's copy for the account, or null when there is none (or it can't be opened here). */
export async function readLocal(actor: string): Promise<LocalFilters | null> {
  const record = await readFilterRecord(actor).catch(() => null);
  if (!record?.sealed) return null;
  try {
    const value = await openJson<{ doc: FilterDoc; pending: boolean }>(record.key, fromBase64(record.sealed), LOCAL_AAD(actor));
    return value?.doc?.v === 1 ? { doc: value.doc, pending: value.pending === true } : null;
  } catch {
    return null;
  }
}

/** Keeps the account's filters on this device; `pending` marks changes the vault doesn't have yet. */
export async function writeLocal(actor: string, doc: FilterDoc, pending: boolean): Promise<void> {
  const record = (await readFilterRecord(actor)) ?? { actor, key: await makeDeviceKey(), updatedAt: Date.now() };
  // The rules for pushes sit with the doc, so the service worker needs no matching of its own beyond comparing text.
  const sealed = await sealJson(record.key, { doc, pending, rules: pushRules(doc) }, LOCAL_AAD(actor));
  await writeFilterRecord({ ...record, sealed });
}

// ---- The vault on the Pod ----

const VAULT_AAD = (keyId: string) => `filters\n${FILTERS_ITEM}\n${keyId}`;

export class FilterVault {
  private key: CryptoKey | null = null;
  private keyId = "";
  private version = 0;

  async init(recoveryKey: Uint8Array) {
    this.key = await vaultKey(recoveryKey, "filters");
    this.keyId = await recoveryKeyId(recoveryKey);
  }

  private async openItem(item: VaultItem): Promise<FilterDoc | null> {
    if (!this.key || item.keyId !== this.keyId) return null;
    try {
      const doc = JSON.parse(fromUtf8(await open(this.key, fromBase64(item.ciphertext), VAULT_AAD(item.keyId)))) as FilterDoc;
      return doc?.v === 1 && Array.isArray(doc.filters) ? { ...emptyDoc(), ...doc } : null;
    } catch {
      return null;
    }
  }

  /** The vault's copy, or an empty doc when there is none yet. */
  async read(): Promise<FilterDoc> {
    try {
      const item = await chatApi.vaultGet(FILTERS_ITEM);
      this.version = item.version;
      return (await this.openItem(item)) ?? emptyDoc();
    } catch (error) {
      if ((error as { code?: string }).code === "NOT_FOUND" || (error as { status?: number }).status === 404) {
        this.version = 0;
        return emptyDoc();
      }
      throw error;
    }
  }

  /** Stores the doc, merged with any copy another device stored since this one read. Returns what was stored. */
  async write(doc: FilterDoc): Promise<FilterDoc> {
    if (!this.key) throw new Error("LOCKED");
    let next = doc;
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        const ciphertext = await seal(this.key, utf8(JSON.stringify(next)), VAULT_AAD(this.keyId));
        const saved = await chatApi.vaultPut({ itemKey: FILTERS_ITEM, kind: "filters", ciphertext, keyId: this.keyId, ifVersion: this.version });
        this.version = saved.version;
        return next;
      } catch (error) {
        if ((error as { code?: string }).code !== "VAULT_VERSION_CONFLICT") throw error;
        next = mergeDocs(next, await this.read());
      }
    }
    throw new Error("VAULT_BUSY");
  }
}
