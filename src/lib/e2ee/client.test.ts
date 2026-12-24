// @vitest-environment node
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Two people's Paper, end to end through an in-memory stand-in for Memory's /chat/e2ee relay and their Pods:
 * KeyPackages, a Welcome, messages both ways, and a second device of one person recovering with the phrase.
 */

type Json = Record<string, unknown>;
type Pod = {
  keyPackages: Array<{ id: string; content: string; ciphersuite: string; attributedTo: string }>;
  messages: Json[];
  vault: Map<string, Json & { version: number }>;
};

const pods = new Map<string, Pod>();
let failDeletes = false;
let failKeyPackages = false;
let signedIn = "";
let counter = 0;
const pod = (actor: string) => {
  if (!pods.has(actor)) pods.set(actor, { keyPackages: [], messages: [], vault: new Map() });
  return pods.get(actor)!;
};

function relay(path: string, init: RequestInit = {}): unknown {
  const url = new URL(path, "https://memory.test/v1/");
  const route = url.pathname.replace(/^\/v1\//, "");
  const me = pod(signedIn);
  const body = init.body ? (JSON.parse(String(init.body)) as Json) : {};
  const page = (items: unknown[]) => {
    const start = Number(url.searchParams.get("cursor") ?? 0);
    const limit = Number(url.searchParams.get("limit") ?? 50);
    const next = start + limit < items.length ? String(start + limit) : null;
    return { items: items.slice(start, start + limit), next };
  };
  switch (`${init.method ?? "GET"} ${route}`) {
    case "GET chat/e2ee/messages":
      return page(me.messages);
    case "GET chat/e2ee/key-packages":
      return page(me.keyPackages);
    case "GET chat/e2ee/key-packages/of":
      return { items: pod(url.searchParams.get("actor")!).keyPackages };
    case "POST chat/e2ee/conversations":
      return { conversation: `${signedIn}/conversations/${++counter}`, members: body.members };
    case "POST chat/e2ee/outbox": {
      const activity = { ...(body.activity as Json), actor: signedIn, id: `${signedIn}/activities/${++counter}` };
      const object = activity.object as Json;
      const types = ([] as unknown[]).concat(object?.type ?? []);
      if (activity.type === "Delete") {
        me.keyPackages = me.keyPackages.filter(kp => kp.id !== activity.object);
      } else if (types.includes("KeyPackage")) {
        if (failKeyPackages) throw Object.assign(new Error("unavailable"), { status: 502, code: "PROVIDER_UNAVAILABLE" });
        me.keyPackages.push({ id: `${signedIn}/key-packages/${++counter}`, content: String(object.content), ciphersuite: String(object.ciphersuite), attributedTo: signedIn });
      } else {
        me.messages.unshift(activity);
        for (const to of ([] as string[]).concat((activity.to as string[]) ?? [])) if (to !== signedIn) pod(to).messages.unshift(activity);
      }
      return { id: activity.id };
    }
    case "GET chat/e2ee/vault":
      return { items: [...me.vault.values()].filter(i => !url.searchParams.get("kind") || i.kind === url.searchParams.get("kind")), next: null };
    case "GET chat/e2ee/vault/item": {
      const item = me.vault.get(url.searchParams.get("itemKey")!);
      if (!item) throw Object.assign(new Error("not found"), { status: 404, code: "NOT_FOUND" });
      return item;
    }
    case "DELETE chat/e2ee/vault":
      if (failDeletes) throw Object.assign(new Error("unavailable"), { status: 503, code: "TRY_AGAIN" });
      return { deleted: me.vault.delete(url.searchParams.get("itemKey")!) };
    case "PUT chat/e2ee/vault": {
      const item = body.item as Json;
      const current = me.vault.get(String(item.itemKey));
      if (item.ifVersion !== undefined && item.ifVersion !== (current?.version ?? 0)) {
        throw Object.assign(new Error("conflict"), { status: 409, code: "VAULT_VERSION_CONFLICT" });
      }
      const stored = { ...item, version: (current?.version ?? 0) + 1, modified: new Date().toISOString() };
      delete (stored as Json).ifVersion;
      me.vault.set(String(item.itemKey), stored);
      return stored;
    }
    default:
      throw new Error(`no route ${init.method ?? "GET"} ${route}`);
  }
}

vi.mock("../api/client", () => ({
  apiRequest: async (path: string, init?: RequestInit) => structuredClone(relay(path, init)),
}));

vi.mock("./mls", async importOriginal => {
  const real = await importOriginal<typeof import("./mls")>();
  const wasm = await import("./wasm/paper_mls");
  const bytes = readFileSync(fileURLToPath(new URL("./wasm/paper_mls_bg.wasm", import.meta.url)));
  let ready: Promise<unknown> | null = null;
  return {
    ...real,
    loadMls: async () => {
      ready ??= wasm.default({ module_or_path: bytes });
      await ready;
      return wasm;
    },
  };
});

const ALICE = "https://pod.test/alice";
const BOB = "https://other.test/bob";

/** A fresh "device": new modules and an empty IndexedDB. */
async function device(actor: string) {
  globalThis.indexedDB = new IDBFactory();
  vi.resetModules();
  const { ChatClient } = await import("./client");
  const recovery = await import("./recovery");
  return { chat: new ChatClient(actor), recovery, as: <T,>(fn: () => Promise<T>) => ((signedIn = actor), fn()) };
}

beforeEach(() => {
  pods.clear();
  counter = 0;
  failKeyPackages = false;
});

describe("encrypted Chat on the device", () => {
  it("sets up, starts a conversation, and carries messages both ways", { timeout: 30_000 }, async () => {
    const alice = await device(ALICE);
    expect(await alice.as(() => alice.chat.status())).toEqual({ state: "new" });
    const rk = await alice.as(() => alice.chat.setUp());
    const phrase = await alice.as(() => alice.recovery.makeRecoveryPhrase(rk));
    expect(phrase.split(" ")).toHaveLength(24);
    expect(alice.recovery.isValidPhrase(phrase)).toBe(true);
    // 5 + 1 last-resort for X25519, 2 + 1 for P-256.
    expect(pod(ALICE).keyPackages).toHaveLength(9);

    const bob = await device(BOB);
    await bob.as(() => bob.chat.setUp());
    const bobEvents: Json[] = [];
    bob.chat.on(e => bobEvents.push(e as Json));

    const started = await alice.as(() => alice.chat.startConversation([BOB]));
    expect("groupId" in started).toBe(true);
    const { groupId } = started as { groupId: string };

    await bob.as(() => bob.chat.sync());
    expect(bobEvents.find(e => e.type === "joined")).toMatchObject({ groupId, inviter: ALICE });
    // Bob's used KeyPackage left his collection and was replaced.
    expect(pod(BOB).keyPackages).toHaveLength(9);

    const note = { type: "Create", object: { type: "Note", id: "urn:uuid:1", content: "hello" } };
    await alice.as(() => alice.chat.send(groupId, note));
    await bob.as(() => bob.chat.sync());
    expect(bobEvents.find(e => e.type === "message")).toMatchObject({ groupId, sender: ALICE, activity: note });

    const aliceEvents: Json[] = [];
    alice.chat.on(e => aliceEvents.push(e as Json));
    await bob.as(() => bob.chat.send(groupId, { type: "Create", object: { type: "Note", content: "hi" } }));
    await alice.as(() => alice.chat.sync());
    expect(aliceEvents.filter(e => e.type === "message")).toHaveLength(1);
    // Alice's own sent messages are in her collection too, and are not read back.
    expect(aliceEvents[0]).toMatchObject({ sender: BOB });

    // Both see the same safety number.
    expect(await alice.chat.safetyNumber(groupId)).toEqual(await bob.chat.safetyNumber(groupId));

    // A second device of Alice is locked until the phrase opens the recovery key.
    const second = await device(ALICE);
    expect(await second.as(() => second.chat.status())).toEqual({ state: "locked", methods: { passkeys: 0, phrase: true } });
    await expect(second.as(() => second.recovery.recoverWithPhrase("not a phrase"))).rejects.toThrow("INVALID_PHRASE");
    const recovered = await second.as(() => second.recovery.recoverWithPhrase(phrase.toUpperCase()));
    await second.as(() => second.chat.unlock(recovered));
    expect(await second.as(() => second.chat.status())).toMatchObject({ state: "ready" });
    expect(pod(ALICE).keyPackages.length).toBe(18);

    // Alice's first device adds her new device to the conversation; Bob follows the commit.
    expect(await alice.as(() => alice.chat.addOwnClients())).toBe(1);
    await bob.as(() => bob.chat.sync());
    const secondEvents: Json[] = [];
    second.chat.on(e => secondEvents.push(e as Json));
    await second.as(() => second.chat.sync());
    expect(secondEvents.find(e => e.type === "joined")).toMatchObject({ groupId, inviter: ALICE });
    // Adding again finds nothing new.
    expect(await alice.as(() => alice.chat.addOwnClients())).toBe(0);
    await bob.as(() => bob.chat.send(groupId, { type: "Create", object: { type: "Note", content: "to both" } }));
    await second.as(() => second.chat.sync());
    await alice.as(() => alice.chat.sync());
    expect(secondEvents.filter(e => e.type === "message")).toHaveLength(1);
    expect(aliceEvents.filter(e => e.type === "message")).toHaveLength(2);

    // Bob leaves; Alice's lowest-leaf client commits it, and her other device follows.
    await bob.as(() => bob.chat.leave(groupId));
    await alice.as(() => alice.chat.sync());
    await second.as(() => second.chat.sync());
    expect(alice.chat.members(groupId).map(m => m.identity)).toEqual([ALICE, ALICE]);
    expect(second.chat.members(groupId).map(m => m.identity)).toEqual([ALICE, ALICE]);
  });

  it("refuses a conversation with someone who publishes no KeyPackages", async () => {
    const alice = await device(ALICE);
    await alice.as(() => alice.chat.setUp());
    expect(await alice.as(() => alice.chat.startConversation([BOB]))).toEqual({ unreachable: [BOB] });
  });

  it("is set up even when publishing its KeyPackages fails, publishes them later, and a retry carries on", { timeout: 30_000 }, async () => {
    const alice = await device(ALICE);
    failKeyPackages = true;
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const rk = await alice.as(() => alice.chat.setUp());
    expect(rk).toBeInstanceOf(Uint8Array);
    expect(pod(ALICE).keyPackages).toHaveLength(0);
    expect(warn).toHaveBeenCalled();
    // Pressing Turn on again on this device carries on from where it stopped, with the same key.
    failKeyPackages = false;
    const again = await alice.as(() => alice.chat.setUp());
    expect(Array.from(again)).toEqual(Array.from(rk));
    expect(pod(ALICE).keyPackages).toHaveLength(9);
    expect((await alice.as(() => alice.chat.status())).state).toBe("ready");
    warn.mockRestore();
  });

  it("a ready device publishes its KeyPackages from status() when an earlier publish failed", { timeout: 30_000 }, async () => {
    const alice = await device(ALICE);
    failKeyPackages = true;
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    await alice.as(() => alice.chat.setUp());
    failKeyPackages = false;
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 61_000 });
    try {
      expect((await alice.as(() => alice.chat.status())).state).toBe("ready");
    } finally {
      vi.useRealTimers();
      warn.mockRestore();
    }
    expect(pod(ALICE).keyPackages).toHaveLength(9);
  });

  it("can't be set up twice for one account", async () => {
    const alice = await device(ALICE);
    await alice.as(() => alice.chat.setUp());
    const other = await device(ALICE);
    await expect(other.as(() => other.chat.setUp())).rejects.toThrow("ALREADY_SET_UP");
  });
});

describe("history copies", () => {
  it("are sealed on the Pod and read back whole on another device, and merged on a conflict", async () => {
    const alice = await device(ALICE);
    const rk = await alice.as(() => alice.chat.setUp());
    const { HistoryVault } = await import("./history");
    const { recoveryKeyId } = await import("./keys");
    const keyId = await recoveryKeyId(rk);
    const one = new HistoryVault();
    await one.init(rk, keyId);
    const convo = { groupId: "g1", members: [ALICE, BOB], accepted: true, updatedAt: "2026-12-23T10:00:00Z", messages: [{ id: "m1", sender: BOB, text: "secret", at: "2026-12-23T09:00:00Z" }] };
    await alice.as(() => one.write(convo));
    const stored = [...pod(ALICE).vault.values()].find(i => i.kind === "history")!;
    expect(String(stored.ciphertext)).not.toContain("secret");
    const two = new HistoryVault();
    await two.init(rk, keyId);
    const read = await alice.as(() => two.readAll());
    expect(read).toHaveLength(1);
    expect(read[0].messages[0].text).toBe("secret");
    // The first device writes again from an older version: the second one's change is merged, not lost.
    await alice.as(() => two.write({ ...convo, messages: [...convo.messages, { id: "m2", sender: ALICE, text: "reply", at: "2026-12-23T09:01:00Z" }], updatedAt: "2026-12-23T10:01:00Z" }));
    await alice.as(() => one.write({ ...convo, readAt: "2026-12-23T09:01:00Z", updatedAt: "2026-12-23T10:02:00Z" }));
    const three = new HistoryVault();
    await three.init(rk, keyId);
    const [merged] = await alice.as(() => three.readAll());
    expect(merged.messages.map(m => m.id)).toEqual(["m1", "m2"]);
    expect(merged.readAt).toBe("2026-12-23T09:01:00Z");
  });

  it("merges two devices' copies of a conversation by message id", async () => {
    const { mergeConversation } = await import("./history");
    const base = { groupId: "g", members: [ALICE, BOB], accepted: false, updatedAt: "2026-12-23T10:00:00Z" };
    const a = { ...base, messages: [{ id: "1", sender: BOB, text: "hi", at: "2026-12-23T09:00:00Z" }], readAt: "2026-12-23T09:00:00Z" };
    const b = { ...base, accepted: true, updatedAt: "2026-12-23T11:00:00Z", messages: [{ id: "2", sender: ALICE, text: "hey", at: "2026-12-23T09:05:00Z" }, { id: "1", sender: BOB, text: "hi", at: "2026-12-23T09:00:00Z" }] };
    const merged = mergeConversation(a, b);
    expect(merged.messages.map(m => m.id)).toEqual(["1", "2"]);
    expect(merged.accepted).toBe(true);
    expect(merged.readAt).toBe("2026-12-23T09:00:00Z");
  });

  it("keeps every message of a long conversation, and a new message only adds a piece", async () => {
    const alice = await device(ALICE);
    const rk = await alice.as(() => alice.chat.setUp());
    const { HistoryVault } = await import("./history");
    const { recoveryKeyId } = await import("./keys");
    const keyId = await recoveryKeyId(rk);
    const long = "漢".repeat(4000);
    const messages = Array.from({ length: 300 }, (_, i) => ({ id: `m${String(i).padStart(3, "0")}`, sender: BOB, text: long, at: `2026-12-23T09:${String(Math.floor(i / 60)).padStart(2, "0")}:${String(i % 60).padStart(2, "0")}Z` }));
    const convo = { groupId: "g-long", members: [ALICE, BOB], accepted: true, updatedAt: "2026-12-23T10:00:00Z", messages };

    const one = new HistoryVault();
    await one.init(rk, keyId);
    await alice.as(() => one.write(convo));
    const history = () => [...pod(ALICE).vault.values()].filter(i => i.kind === "history");
    expect(history().length).toBeGreaterThan(2);
    for (const item of history()) expect(String(item.ciphertext).length).toBeLessThanOrEqual(256 * 1024);

    // Another device reads every message back.
    const two = new HistoryVault();
    await two.init(rk, keyId);
    const [read] = await alice.as(() => two.readAll());
    expect(read.messages).toHaveLength(300);
    expect(read.messages[0].id).toBe("m000");

    // A new message: one new piece, the head updated (its time changed), and no saved piece touched.
    const before = new Map(history().map(i => [String(i.itemKey), i.version]));
    await alice.as(() => one.write({ ...convo, messages: [...messages, { id: "m300", sender: ALICE, text: "short", at: "2026-12-23T09:59:00Z" }], updatedAt: "2026-12-23T10:05:00Z" }));
    const added = history().filter(i => !before.has(String(i.itemKey)));
    const changed = history().filter(i => before.has(String(i.itemKey)) && before.get(String(i.itemKey)) !== i.version).map(i => String(i.itemKey));
    expect(added).toHaveLength(1);
    expect(changed).toEqual([await (await import("./history")).historyItemKey("g-long")]);
    const [again] = await alice.as(() => two.readAll());
    expect(again.messages).toHaveLength(301);
  });

  it("merges small pieces into bigger ones without losing or repeating a message, even when a delete fails", async () => {
    const alice = await device(ALICE);
    const rk = await alice.as(() => alice.chat.setUp());
    const { HistoryVault } = await import("./history");
    const { recoveryKeyId } = await import("./keys");
    const keyId = await recoveryKeyId(rk);
    const vault = new HistoryVault();
    await vault.init(rk, keyId);
    let convo = { groupId: "g-many", members: [ALICE, BOB], accepted: true, updatedAt: "2026-12-23T10:00:00Z", messages: [] as Array<{ id: string; sender: string; text: string; at: string }> };
    const pieces = () => [...pod(ALICE).vault.values()].filter(i => String(i.itemKey).includes(":p")).length;
    let most = 0;
    for (let i = 0; i < 30; i++) {
      convo = { ...convo, messages: [...convo.messages, { id: `n${i}`, sender: BOB, text: `message ${i}`, at: `2026-12-23T09:${String(i).padStart(2, "0")}:00Z` }], updatedAt: `2026-12-23T10:${String(i).padStart(2, "0")}:00Z` };
      await alice.as(() => vault.write(convo));
      most = Math.max(most, pieces());
    }
    // Small pieces piled up, then were merged.
    expect(most).toBeGreaterThan(20);
    expect(pieces()).toBeLessThan(10);
    const fresh = new HistoryVault();
    await fresh.init(rk, keyId);
    const [read] = await alice.as(() => fresh.readAll());
    expect(read.messages.map(m => m.id)).toEqual(Array.from({ length: 30 }, (_, i) => `n${i}`));

    // A merge whose deletes fail leaves the small pieces too: each message still reads once.
    failDeletes = true;
    for (let i = 30; i < 60; i++) {
      convo = { ...convo, messages: [...convo.messages, { id: `n${i}`, sender: BOB, text: `message ${i}`, at: `2026-12-23T11:${String(i - 30).padStart(2, "0")}:00Z` }], updatedAt: `2026-12-23T12:${String(i - 30).padStart(2, "0")}:00Z` };
      await alice.as(() => vault.write(convo));
    }
    failDeletes = false;
    const later = new HistoryVault();
    await later.init(rk, keyId);
    const [all] = await alice.as(() => later.readAll());
    expect(all.messages).toHaveLength(60);
    expect(new Set(all.messages.map(m => m.id)).size).toBe(60);
  });

  it("reads a copy from before pieces and moves its messages into pieces", async () => {
    const alice = await device(ALICE);
    const rk = await alice.as(() => alice.chat.setUp());
    const { HistoryVault, historyItemKey } = await import("./history");
    const { recoveryKeyId, sealJson, vaultKey } = await import("./keys");
    const keyId = await recoveryKeyId(rk);
    const itemKey = await historyItemKey("g-old");
    const old = { groupId: "g-old", members: [ALICE, BOB], accepted: true, updatedAt: "2026-12-23T10:00:00Z", messages: [{ id: "m1", sender: BOB, text: "from before", at: "2026-12-23T09:00:00Z" }] };
    pod(ALICE).vault.set(itemKey, { itemKey, kind: "history", keyId, version: 1, ciphertext: await sealJson(await vaultKey(rk, "history"), old, `history\n${itemKey}\n${keyId}`) });
    const vault = new HistoryVault();
    await vault.init(rk, keyId);
    const [read] = await alice.as(() => vault.readAll());
    expect(read.messages.map(m => m.text)).toEqual(["from before"]);
    await alice.as(() => vault.write({ ...read, messages: [...read.messages, { id: "m2", sender: ALICE, text: "now", at: "2026-12-23T09:01:00Z" }], updatedAt: "2026-12-23T10:01:00Z" }));
    expect([...pod(ALICE).vault.keys()].filter(k => k.startsWith(`${itemKey}:p`))).toHaveLength(1);
    const fresh = new HistoryVault();
    await fresh.init(rk, keyId);
    const [after] = await alice.as(() => fresh.readAll());
    expect(after.messages.map(m => m.id)).toEqual(["m1", "m2"]);
  });

  it("keeps both devices' messages when they save at the same time", async () => {
    const alice = await device(ALICE);
    const rk = await alice.as(() => alice.chat.setUp());
    const { HistoryVault } = await import("./history");
    const { recoveryKeyId } = await import("./keys");
    const keyId = await recoveryKeyId(rk);
    const convo = { groupId: "g2", members: [ALICE, BOB], accepted: true, updatedAt: "2026-12-23T10:00:00Z", messages: [{ id: "a", sender: BOB, text: "one", at: "2026-12-23T09:00:00Z" }] };
    const one = new HistoryVault();
    await one.init(rk, keyId);
    const two = new HistoryVault();
    await two.init(rk, keyId);
    await alice.as(() => one.write(convo));
    await alice.as(() => two.readAll());
    await alice.as(() => two.write({ ...convo, messages: [...convo.messages, { id: "b", sender: ALICE, text: "two", at: "2026-12-23T09:01:00Z" }], readAt: "2026-12-23T09:01:00Z", updatedAt: "2026-12-23T10:01:00Z" }));
    // The first device still holds the older head: its save is merged, not refused.
    await alice.as(() => one.write({ ...convo, messages: [...convo.messages, { id: "c", sender: BOB, text: "three", at: "2026-12-23T09:02:00Z" }], updatedAt: "2026-12-23T10:02:00Z" }));
    const fresh = new HistoryVault();
    await fresh.init(rk, keyId);
    const [read] = await alice.as(() => fresh.readAll());
    expect(read.messages.map(m => m.id)).toEqual(["a", "b", "c"]);
    expect(read.readAt).toBe("2026-12-23T09:01:00Z");
  });
});
