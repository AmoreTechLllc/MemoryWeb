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
    const merged = await alice.as(() => one.write({ ...convo, readAt: "2026-12-23T09:01:00Z", updatedAt: "2026-12-23T10:02:00Z" }));
    expect(merged.messages.map(m => m.id)).toEqual(["m1", "m2"]);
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

  it("keeps every message of a long conversation, in parts that each fit a vault item", async () => {
    const alice = await device(ALICE);
    const rk = await alice.as(() => alice.chat.setUp());
    const { HistoryVault, splitMessages } = await import("./history");
    const { recoveryKeyId } = await import("./keys");
    const keyId = await recoveryKeyId(rk);
    const long = "漢".repeat(4000);
    const messages = Array.from({ length: 300 }, (_, i) => ({ id: `m${String(i).padStart(3, "0")}`, sender: BOB, text: long, at: `2026-12-23T09:${String(Math.floor(i / 60)).padStart(2, "0")}:${String(i % 60).padStart(2, "0")}Z` }));
    const convo = { groupId: "g-long", members: [ALICE, BOB], accepted: true, updatedAt: "2026-12-23T10:00:00Z", messages };
    expect(splitMessages("g-long", messages).length).toBeGreaterThan(1);

    const one = new HistoryVault();
    await one.init(rk, keyId);
    await alice.as(() => one.write(convo));
    const items = [...pod(ALICE).vault.values()].filter(i => i.kind === "history");
    expect(items.length).toBeGreaterThan(2);
    for (const item of items) expect(String(item.ciphertext).length).toBeLessThanOrEqual(256 * 1024);

    // Another device reads every message back.
    const two = new HistoryVault();
    await two.init(rk, keyId);
    const [read] = await alice.as(() => two.readAll());
    expect(read.messages).toHaveLength(300);
    expect(read.messages[0].id).toBe("m000");

    // A new message rewrites only the last part (and the head, whose time changed).
    const before = new Map([...pod(ALICE).vault.values()].map(i => [String(i.itemKey), i.version]));
    await alice.as(() => one.write({ ...convo, messages: [...messages, { id: "m300", sender: ALICE, text: "short", at: "2026-12-23T09:59:00Z" }], updatedAt: "2026-12-23T10:05:00Z" }));
    const changed = [...pod(ALICE).vault.values()].filter(i => before.get(String(i.itemKey)) !== i.version).map(i => String(i.itemKey));
    expect(changed).toHaveLength(2);
    const [again] = await alice.as(() => two.readAll());
    expect(again.messages).toHaveLength(301);
    // A part left over from an earlier split (its messages also in another part) reads as one message each.
    const first = [...pod(ALICE).vault.values()].find(i => String(i.itemKey).endsWith(":0"))!;
    const stray = String(first.itemKey).replace(/:0$/, ":99");
    const { openJson, sealJson, vaultKey } = await import("./keys");
    const { fromBase64 } = await import("./bytes");
    const historyKey = await vaultKey(rk, "history");
    const content = await openJson(historyKey, fromBase64(String(first.ciphertext)), `history\n${first.itemKey}\n${keyId}`);
    pod(ALICE).vault.set(stray, { ...first, itemKey: stray, ciphertext: await sealJson(historyKey, content, `history\n${stray}\n${keyId}`) });
    const three = new HistoryVault();
    await three.init(rk, keyId);
    const [deduped] = await alice.as(() => three.readAll());
    expect(deduped.messages).toHaveLength(301);
  });

  it("reads a copy from before parts and rewrites it in parts", async () => {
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
    expect(pod(ALICE).vault.has(`${itemKey}:0`)).toBe(true);
    const fresh = new HistoryVault();
    await fresh.init(rk, keyId);
    const [after] = await alice.as(() => fresh.readAll());
    expect(after.messages.map(m => m.id)).toEqual(["m1", "m2"]);
  });

  it("merges a part another device changed at the same time", async () => {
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
    await alice.as(() => two.write({ ...convo, messages: [...convo.messages, { id: "b", sender: ALICE, text: "two", at: "2026-12-23T09:01:00Z" }], updatedAt: "2026-12-23T10:01:00Z" }));
    const merged = await alice.as(() => one.write({ ...convo, messages: [...convo.messages, { id: "c", sender: BOB, text: "three", at: "2026-12-23T09:02:00Z" }], updatedAt: "2026-12-23T10:02:00Z" }));
    expect(merged.messages.map(m => m.id)).toEqual(["a", "b", "c"]);
    const fresh = new HistoryVault();
    await fresh.init(rk, keyId);
    const [read] = await alice.as(() => fresh.readAll());
    expect(read.messages.map(m => m.id)).toEqual(["a", "b", "c"]);
  });
});
