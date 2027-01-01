// @vitest-environment node
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Keyword filters kept privately: on a device with the account's recovery key they go to the chat vault encrypted,
 * never to the Pod's readable filters; readable filters found while sharing is off are taken in and taken off the
 * Pod; sharing on keeps a readable copy in step both ways; and two devices of one account merge their changes.
 */

type Json = Record<string, unknown>;
const ACTOR = "https://pod.test/alice";

class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly code: string) {
    super(message);
  }
}

// The account's Pod, as Memory's relay shows it.
const pod = {
  vault: new Map<string, Json & { version: number }>(),
  readable: new Map<string, Json>(),
  sharing: false,
  moderation: true,
  chat: true,
  writes: [] as string[],
};
let counter = 0;

function relay(path: string, init: RequestInit = {}): unknown {
  const url = new URL(path, "https://memory.test/v1/");
  const route = url.pathname.replace(/^\/v1\//, "");
  const method = init.method ?? "GET";
  const body = init.body ? (JSON.parse(String(init.body)) as Json) : {};
  if (route.startsWith("chat/e2ee/") && !pod.chat) throw new ApiError("no", 403, "CHAT_ACCESS_REQUIRED");
  if (route.startsWith("at/moderation/") && !pod.moderation) throw new ApiError("no", 403, "FORBIDDEN");
  if (method !== "GET") pod.writes.push(`${method} ${route}`);
  switch (`${method} ${route}`) {
    case "GET chat/e2ee/vault":
      return { items: [...pod.vault.values()].filter(i => !url.searchParams.get("kind") || i.kind === url.searchParams.get("kind")), next: null };
    case "GET chat/e2ee/vault/item": {
      const item = pod.vault.get(url.searchParams.get("itemKey")!);
      if (!item) throw new ApiError("not found", 404, "NOT_FOUND");
      return item;
    }
    case "PUT chat/e2ee/vault": {
      const item = body.item as Json;
      const current = pod.vault.get(String(item.itemKey));
      if (item.ifVersion !== undefined && item.ifVersion !== (current?.version ?? 0)) throw new ApiError("conflict", 409, "VAULT_VERSION_CONFLICT");
      const stored = { ...item, version: (current?.version ?? 0) + 1, modified: new Date().toISOString() };
      delete (stored as Json).ifVersion;
      pod.vault.set(String(item.itemKey), stored);
      return stored;
    }
    case "GET at/moderation/filter-sharing":
      return { sharing: pod.sharing };
    case "PUT at/moderation/filter-sharing":
      pod.sharing = body.sharing === true;
      return { sharing: pod.sharing };
    case "GET at/moderation/filters":
      return { filters: [...pod.readable.values()] };
    case "POST at/moderation/filters": {
      const id = `https://pod.test/filters/${++counter}`;
      const filter = { ...body, id };
      pod.readable.set(id, filter);
      return { ok: true, filter };
    }
    case "PUT at/moderation/filters": {
      const id = url.searchParams.get("id")!;
      if (!pod.readable.has(id)) throw new ApiError("gone", 404, "NOT_FOUND");
      pod.readable.set(id, { ...pod.readable.get(id), ...body, id });
      return { ok: true, filter: pod.readable.get(id) };
    }
    case "DELETE at/moderation/filters": {
      const id = url.searchParams.get("id")!;
      if (!pod.readable.delete(id)) throw new ApiError("gone", 404, "NOT_FOUND");
      return { ok: true, filter: null };
    }
    default:
      throw new Error(`no route ${method} ${route}`);
  }
}

vi.mock("./client", () => ({
  apiRequest: async (path: string, init?: RequestInit) => structuredClone(relay(path, init)),
  MemoryApiRequestError: ApiError,
}));
vi.mock("./session", () => ({
  readApiSession: () => ({ token: "t1", user: { id: 1, webId: ACTOR }, expiresAt: "2999-01-01T00:00:00Z" }),
  subscribeToSession: () => () => {},
  useSignedInUserId: () => 1,
}));

const target = new EventTarget();
Object.assign(globalThis, {
  window: Object.assign(target, { setTimeout: globalThis.setTimeout.bind(globalThis) }),
});

/** A fresh device: new modules and an empty IndexedDB, optionally holding the account's recovery key. */
async function device(recoveryKey: Uint8Array | null) {
  globalThis.indexedDB = new IDBFactory();
  vi.resetModules();
  const keys = await import("../e2ee/keys");
  const store = await import("../e2ee/store");
  if (recoveryKey) {
    const deviceKey = await keys.makeDeviceKey();
    await store.writeDevice({
      actor: ACTOR,
      deviceKey,
      recoverySealed: await keys.seal(deviceKey, recoveryKey, `recovery-key\n${ACTOR}`),
      keyPackages: {},
      sent: [],
      processed: [],
      updatedAt: Date.now(),
    });
  }
  const sync = await import("./keywordFilterSync");
  const vault = await import("../e2ee/filterVault");
  return { sync, vault, store, keys };
}

/** Waits until the account's filters are read and no change is being saved. */
async function settle(sync: typeof import("./keywordFilterSync")) {
  for (let i = 0; i < 400; i++) {
    await new Promise(r => setTimeout(r, 5));
    const state = sync.keywordFilterState()!;
    if (state.status === "ready" && !state.saving) return;
  }
  throw new Error("never settled");
}

async function setUpAccount() {
  const keys = await import("../e2ee/keys");
  const recoveryKey = keys.makeRecoveryKey();
  const keyId = await keys.recoveryKeyId(recoveryKey);
  pod.vault.set("recovery:key", { itemKey: "recovery:key", kind: "recovery", ciphertext: "AQ==", keyId, version: 1 });
  return recoveryKey;
}

const filter = (id: string, word: string, extra: Json = {}) => ({
  id, word, group: "", action: "drop" as const, reach: 0, terms: [], scope: "Text and tags" as const, expires: "Never",
  paused: false, whole: true, contexts: ["Home feed", "Notifications"], createdAt: 1, ...extra,
});

beforeEach(() => {
  pod.vault.clear();
  pod.readable.clear();
  pod.sharing = false;
  pod.moderation = true;
  pod.chat = true;
  pod.writes = [];
  counter = 0;
});

describe("private keyword filters", () => {
  it("keeps a new filter encrypted in the vault and never in the readable filters", async () => {
    const rk = await setUpAccount();
    const { sync } = await device(rk);
    sync.readKeywordFilters();
    await settle(sync);
    expect(sync.keywordFilterState()!.privacy).toBe("private");
    expect(sync.changeKeywordFilters([filter("f1", "finale twist")])).toBe(true);
    await settle(sync);
    expect(pod.readable.size).toBe(0);
    const item = pod.vault.get("filters:keyword")!;
    expect(item.kind).toBe("filters");
    expect(Buffer.from(String(item.ciphertext), "base64").toString("latin1")).not.toContain("finale");
    expect(sync.readKeywordFilters().map(f => f.word)).toEqual(["finale twist"]);
  });

  it("takes readable filters in while sharing is off, and takes them off the Pod", async () => {
    pod.readable.set("https://pod.test/filters/a", { id: "https://pod.test/filters/a", pattern: "crypto", terms: ["crypto"], action: "hide", contexts: ["home"] });
    const rk = await setUpAccount();
    const { sync } = await device(rk);
    sync.readKeywordFilters();
    await settle(sync);
    expect(sync.readKeywordFilters().map(f => f.word)).toEqual(["crypto"]);
    expect(pod.readable.size).toBe(0);
    expect(pod.vault.has("filters:keyword")).toBe(true);
  });

  it("leaves readable filters on the Pod until this device can keep them privately", async () => {
    pod.readable.set("https://pod.test/filters/a", { id: "https://pod.test/filters/a", pattern: "crypto", terms: ["crypto"], action: "hide" });
    const { sync } = await device(null);
    sync.readKeywordFilters();
    await settle(sync);
    expect(sync.keywordFilterState()!.privacy).toBe("new");
    expect(sync.readKeywordFilters().map(f => f.word)).toEqual(["crypto"]);
    expect(pod.readable.size).toBe(1);
    expect(sync.keywordFilterState()!.readableLeft).toBe(1);
    expect(pod.vault.has("filters:keyword")).toBe(false);
  });

  it("keeps a readable copy in step while sharing is on, both ways", async () => {
    const rk = await setUpAccount();
    const { sync } = await device(rk);
    sync.readKeywordFilters();
    await settle(sync);
    sync.changeKeywordFilters([filter("f1", "gore"), filter("f2", "spoiler")]);
    await settle(sync);
    expect(sync.setKeywordFilterSharing(true)).toBe(true);
    await settle(sync);
    expect(pod.sharing).toBe(true);
    expect([...pod.readable.values()].map(f => f.pattern).sort()).toEqual(["gore", "spoiler"]);
    // Read again with nothing changed: nothing is written anywhere.
    const writes = pod.writes.length;
    sync.reloadKeywordFilters();
    await settle(sync);
    expect(pod.writes.slice(writes)).toEqual([]);
    // Removed here: its readable copy goes.
    sync.changeKeywordFilters(sync.readKeywordFilters().filter(f => f.word !== "spoiler"));
    await settle(sync);
    expect([...pod.readable.values()].map(f => f.pattern)).toEqual(["gore"]);
    // Changed in another app: the change comes back on the next read.
    const [id] = [...pod.readable.keys()];
    pod.readable.set(id, { ...pod.readable.get(id)!, pattern: "graphic gore", terms: ["graphic gore"] });
    sync.reloadKeywordFilters();
    await settle(sync);
    expect(sync.readKeywordFilters().map(f => f.word)).toEqual(["graphic gore"]);
    // Off again: the readable copy comes off, the filters stay.
    sync.setKeywordFilterSharing(false);
    await settle(sync);
    expect(pod.readable.size).toBe(0);
    expect(sync.readKeywordFilters().map(f => f.word)).toEqual(["graphic gore"]);
  });

  it("gives every device the same filters and merges changes made on two at once", async () => {
    const rk = await setUpAccount();
    const first = await device(rk);
    first.sync.readKeywordFilters();
    await settle(first.sync);
    first.sync.changeKeywordFilters([filter("f1", "season 4")]);
    await settle(first.sync);

    const second = await device(rk);
    second.sync.readKeywordFilters();
    await settle(second.sync);
    expect(second.sync.readKeywordFilters().map(f => f.word)).toEqual(["season 4"]);
    second.sync.changeKeywordFilters([...second.sync.readKeywordFilters(), filter("f2", "crypto")]);
    await settle(second.sync);
    expect(pod.vault.get("filters:keyword")!.version).toBe(2);

    // Two copies changed apart: a removal and an addition are both kept.
    const { mergeDocs, applyChange } = second.vault;
    const removedHere = applyChange({ v: 1, filters: [{ ...filter("f1", "season 4"), changedAt: 10 }], removed: {}, seenPod: [] }, [], 20);
    const addedThere = { v: 1 as const, filters: [{ ...filter("f1", "season 4"), changedAt: 10 }, { ...filter("f2", "crypto"), changedAt: 15 }], removed: {}, seenPod: [] };
    expect(mergeDocs(removedHere, addedThere).filters.map(f => f.word)).toEqual(["crypto"]);
    // A change made after a removal wins over it.
    const changedLater = { v: 1 as const, filters: [{ ...filter("f1", "season 4"), changedAt: 30 }], removed: {}, seenPod: [] };
    expect(mergeDocs(removedHere, changedLater).filters.map(f => f.word)).toEqual(["season 4"]);
  });

  it("takes in another device's change without losing one made here meanwhile, or the filters when the Pod is away", async () => {
    const rk = await setUpAccount();
    const first = await device(rk);
    first.sync.readKeywordFilters();
    await settle(first.sync);
    first.sync.changeKeywordFilters([filter("f1", "season 4")]);
    await settle(first.sync);
    const second = await device(rk);
    second.sync.readKeywordFilters();
    await settle(second.sync);
    first.sync.changeKeywordFilters([...first.sync.readKeywordFilters(), filter("f2", "crypto")]);
    await settle(first.sync);

    second.sync.refreshKeywordFilters();
    second.sync.changeKeywordFilters([...second.sync.readKeywordFilters(), filter("f3", "spoilers")]);
    await settle(second.sync);
    const words = () => second.sync.readKeywordFilters().map(f => f.word).sort();
    expect(words()).toEqual(["crypto", "season 4", "spoilers"]);

    // Nothing new: the refresh writes nothing, so two devices don't keep telling each other.
    const written = pod.writes.length;
    second.sync.refreshKeywordFilters();
    await new Promise(r => setTimeout(r, 100));
    expect(pod.writes.length).toBe(written);

    const read = pod.vault.get.bind(pod.vault);
    pod.vault.get = () => { throw new ApiError("away", 503, "UNAVAILABLE"); };
    try {
      second.sync.refreshKeywordFilters();
      await new Promise(r => setTimeout(r, 100));
    } finally {
      pod.vault.get = read;
    }
    expect(second.sync.keywordFilterState()!.privacy).toBe("private");
    expect(words()).toEqual(["crypto", "season 4", "spoilers"]);
  });

  it("brings a device's own filters into the vault once it gets the recovery key", async () => {
    const rk = await setUpAccount();
    globalThis.indexedDB = new IDBFactory();
    vi.resetModules();
    const vaultModule = await import("../e2ee/filterVault");
    await vaultModule.writeLocal(ACTOR, vaultModule.applyChange(vaultModule.emptyDoc(), [filter("f9", "takeover bid")]), true);
    const keys = await import("../e2ee/keys");
    const store = await import("../e2ee/store");
    const deviceKey = await keys.makeDeviceKey();
    await store.writeDevice({ actor: ACTOR, deviceKey, recoverySealed: await keys.seal(deviceKey, rk, `recovery-key\n${ACTOR}`), keyPackages: {}, sent: [], processed: [], updatedAt: Date.now() });
    const sync = await import("./keywordFilterSync");
    sync.readKeywordFilters();
    await settle(sync);
    expect(sync.keywordFilterState()!.privacy).toBe("private");
    expect(pod.vault.has("filters:keyword")).toBe(true);
    const local = await vaultModule.readLocal(ACTOR);
    expect(local?.pending).toBe(false);
    expect(local?.doc.filters.map(f => f.word)).toEqual(["takeover bid"]);
  });

  it("keeps the push rules on the device, sealed, for the service worker", async () => {
    const rk = await setUpAccount();
    const { sync, store, keys } = await device(rk);
    sync.readKeywordFilters();
    await settle(sync);
    sync.changeKeywordFilters([filter("f1", "finale twist", { reach: 2 }), filter("f2", "lunch", { contexts: ["Home feed"] })]);
    await settle(sync);
    const record = await store.readFilterRecord(ACTOR);
    expect(record?.sealed).toBeTruthy();
    const value = await keys.openJson<{ rules: Array<{ terms: string[]; hide: boolean; contexts: string[] }> }>(record!.key, (await import("../e2ee/bytes")).fromBase64(record!.sealed!), `keyword-filters\n${ACTOR}`);
    expect(value.rules).toHaveLength(1);
    expect(value.rules[0].hide).toBe(true);
    expect(value.rules[0].contexts).toEqual(["Notifications"]);
    expect(value.rules[0].terms).toContain("plot twist");
  });
});

describe("the service worker", () => {
  it("shows a push a filter covers as a quiet New activity, and others as the Pod sent them", async () => {
    const rk = await setUpAccount();
    const { sync } = await device(rk);
    sync.readKeywordFilters();
    await settle(sync);
    sync.changeKeywordFilters([filter("f1", "finale twist"), filter("f2", "#Spoilers", { scope: "Tags only" })]);
    await settle(sync);

    const { readFileSync } = await import("node:fs");
    const { runInNewContext } = await import("node:vm");
    const source = readFileSync(new URL("../../../public/sw.js", import.meta.url), "utf8");
    const handlers: Record<string, (event: unknown) => void> = {};
    const shown: Array<{ title: string; body: string; silent: boolean }> = [];
    const self = {
      addEventListener: (type: string, fn: (event: unknown) => void) => { handlers[type] = fn; },
      registration: { showNotification: async (title: string, options: { body: string; silent: boolean }) => { shown.push({ title, body: options.body, silent: options.silent }); } },
      navigator: {},
      location: { origin: "https://paper.test" },
      clients: { claim: async () => undefined },
      skipWaiting: () => undefined,
    };
    runInNewContext(source, { self, setTimeout, indexedDB: globalThis.indexedDB, crypto: globalThis.crypto, atob, TextEncoder, TextDecoder, URL, Promise, Number, Array, Set, JSON, Date, RegExp });
    const push = async (message: Json) => {
      let done: Promise<unknown> = Promise.resolve();
      handlers.push({ data: { json: () => message }, waitUntil: (p: Promise<unknown>) => { done = p; } });
      await done;
      return shown[shown.length - 1];
    };
    expect(await push({ kind: "reply", title: "@bob replied to you", body: "That FINALE twist!" })).toEqual({ title: "New activity", body: "", silent: true });
    expect(await push({ kind: "mention", title: "@bob mentioned you", body: "no spoilers here" })).toEqual({ title: "@bob mentioned you", body: "no spoilers here", silent: false });
    expect(await push({ kind: "quote", title: "@bob quoted your post", body: "big news #spoilers" })).toEqual({ title: "New activity", body: "", silent: true });
    // A like carries no words of theirs.
    expect(await push({ kind: "favourite", title: "@bob liked your post", body: "" })).toEqual({ title: "@bob liked your post", body: "", silent: false });
    // Pushes for another account on this device aren't checked against this one's filters.
    const { writePushActor } = await import("../e2ee/store");
    await writePushActor("https://pod.test/someone-else");
    expect(await push({ kind: "reply", title: "@bob replied to you", body: "That finale twist!" })).toMatchObject({ body: "That finale twist!", silent: false });
    await writePushActor(ACTOR);
    expect(await push({ kind: "reply", title: "@bob replied to you", body: "That finale twist!" })).toMatchObject({ title: "New activity", silent: true });
  });
});
