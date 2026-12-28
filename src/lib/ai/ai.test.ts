// @vitest-environment node
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { AiError } from "./service";

/**
 * A person's own AI key: asked straight from the device, sealed on the device and in the account's vault, and never in
 * anything that goes to the Pod or Memory.
 */

type Json = Record<string, unknown>;
const ALICE = "https://pod.test/alice";
const KEY = "sk-very-secret";

class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly code: string) {
    super(message);
  }
}
const pod = { vault: new Map<string, Json & { version: number }>(), up: true, wait: null as Promise<void> | null, sent: [] as string[] };
const session = { actor: ALICE as string | null };
const device = { recoveryKey: null as Uint8Array | null };

vi.mock("../api/client", () => ({
  MemoryApiRequestError: ApiError,
  apiRequest: async (path: string, init: RequestInit = {}) => {
    pod.sent.push(`${init.method ?? "GET"} ${path} ${String(init.body ?? "")}`);
    // Answers with what there was when it was asked, however late.
    const asked = pod.vault.get(new URL(path, "https://memory.test/").searchParams.get("itemKey")!);
    await pod.wait;
    if (!pod.up) throw new ApiError("down", 0, "API_UNREACHABLE");
    if (init.method !== "PUT") {
      if (!asked) throw new ApiError("not found", 404, "NOT_FOUND");
      return asked;
    }
    const item = (JSON.parse(String(init.body)) as { item: Json }).item;
    const version = pod.vault.get(String(item.itemKey))?.version ?? 0;
    if (item.ifVersion !== version) throw new ApiError("conflict", 409, "VAULT_VERSION_CONFLICT");
    pod.vault.set(String(item.itemKey), { ...item, version: version + 1 });
    return { version: version + 1 };
  },
}));
vi.mock("../api/session", () => ({
  readApiSession: () => (session.actor ? { user: { webId: session.actor } } : null),
  subscribeToSession: () => () => undefined,
}));
/** The tunnel is tried on its own; here it is one more way out of the device. */
vi.mock("../tunnel", () => ({ tunnelFetch: (url: string, init: RequestInit) => (globalThis.fetch as unknown as (to: string, init: RequestInit) => Promise<Response>)(`tunnel:${url}`, init) }));
vi.mock("../e2ee/client", () => ({ deviceRecoveryKey: async () => device.recoveryKey && new Uint8Array(device.recoveryKey) }));

const { forgetOwnAi, readBeforePosting, readOwnAiState, removeOwnAi, saveOwnAi } = await import("./ownAi");
const { harmIn, readOwnAi, tryOwnAi, wordsAlone } = await import("./service");

const CATEGORIES = ["hate", "hate/threatening", "harassment", "harassment/threatening", "violence", "self-harm", "self-harm/intent", "self-harm/instructions"];
const scores = (given: Record<string, number> = {}) => ({ results: [{ category_scores: { ...Object.fromEntries(CATEGORIES.map((name) => [name, 0.001])), ...given } }] });
const says = (content: string) => ({ choices: [{ message: { content } }] });

let asked: { url: string; init: RequestInit; body: Json | null }[] = [];
let replies: { status?: number; body: unknown }[] = [];
beforeEach(() => {
  asked = [];
  replies = [{ body: scores() }];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const { status = 200, body } = replies[Math.min(asked.length, replies.length - 1)];
    asked.push({ url, init, body: init.body ? (JSON.parse(String(init.body)) as Json) : null });
    return new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
  });
  vi.stubGlobal("indexedDB", new IDBFactory());
  pod.vault.clear();
  pod.sent = [];
  pod.up = true;
  session.actor = ALICE;
  device.recoveryKey = null;
});
afterEach(() => vi.unstubAllGlobals());

const OPENAI = readOwnAi({ service: "openai", key: KEY });
const SERVER = readOwnAi({ service: "server", url: "ai.example", model: "gemma" });
const problem = (work: () => unknown) => {
  try {
    work();
  } catch (error) {
    return (error as AiError).code;
  }
};

describe("what can be set", () => {
  test("a key, or the https address of a server", () => {
    expect(OPENAI).toEqual({ service: "openai", key: KEY, url: null, model: null });
    expect(SERVER).toEqual({ service: "server", key: null, url: "https://ai.example/v1", model: "gemma" });
    expect(readOwnAi({ service: "server", url: "https://ai.example:8443/llm/v1/chat/completions?x=1" }).url).toBe("https://ai.example:8443/llm/v1");
    expect(readOwnAi({ service: "server", url: "https://notopenai.com" }).url).toBe("https://notopenai.com/v1");
  });

  test("nothing else", () => {
    for (const key of ["", "a b", "a\r\nb", "ключ", "x".repeat(513)]) expect(problem(() => readOwnAi({ service: "openai", key }))).toBe("KEY_INVALID");
    for (const url of ["", "http://ai.example", "https://me:pw@ai.example", "javascript://x"]) expect(problem(() => readOwnAi({ service: "server", url }))).toBe("URL_INVALID");
    for (const url of ["api.openai.com/v1", "API.OpenAI.com.", "api.mistral.ai", "x.openai.azure.com", "openrouter.ai/api/v1", "generativelanguage.googleapis.com"]) {
      expect(problem(() => readOwnAi({ service: "server", url }))).toBe("KEEPS");
    }
  });
});

describe("asking a service", () => {
  test("only the words go", () => {
    expect(wordsAlone("Hi @bob@pod.example, see https://x.example/a?b=c\nor write bob.b@mail.example (@ann.bsky.social) ok")).toBe("Hi , see or write ( ) ok");
    expect(wordsAlone("7 @ 8 and C# #Tag")).toBe("7 @ 8 and C# #Tag");
    expect(wordsAlone("read example.com/private-path?x=1 or www.example.org, ok. Fine.Really e.g. this")).toBe("read or , ok. Fine.Really e.g. this");
    expect(wordsAlone("a".repeat(9000))).toHaveLength(5000);
  });

  test("OpenAI: its moderation tool alone, with our lines, and without a trace of the page", async () => {
    replies = [{ body: scores() }, { body: scores({ "hate/threatening": 0.4 }) }, { body: scores({ violence: 0.55, harassment: 0.9 }) }, { body: scores({ "self-harm": 0.12 }) }, { body: scores({ harassment: 0.84, hate: 0.39, violence: 0.54, "self-harm/intent": 0.11 }) }];
    const read = () => harmIn(OPENAI, "hello", 1000);
    expect([await read(), await read(), await read(), await read(), await read()]).toEqual([[], ["hate"], ["threat", "rude"], ["self-harm"], []]);
    expect(asked[0]).toMatchObject({ url: "tunnel:https://api.openai.com/v1/moderations", body: { model: "omni-moderation-latest", input: "hello" }, init: { credentials: "omit", redirect: "error", referrerPolicy: "no-referrer", headers: { Authorization: `Bearer ${KEY}` } } });
  });

  test("a server's verdict, however it is wrapped", async () => {
    replies = ['{"rule": "B", "harm": 90}', '<think>{"rule":"B"} maybe</think>\n```json\n{"rule": "e", "harm": "60"}\n```', '{"rule": "C", "harm": 59}', '{"rule": "A", "harm": 100}'].map((content) => ({ body: says(content) }));
    const read = () => harmIn(SERVER, "x", 1000);
    expect([await read(), await read(), await read(), await read()]).toEqual([["hate"], ["rude"], [], []]);
    expect(asked[0]).toMatchObject({ url: "https://ai.example/v1/chat/completions", body: { model: "gemma" } });
    expect(asked[0].init.headers).not.toHaveProperty("Authorization");
  });

  test("a text without words isn't sent", async () => {
    expect(await harmIn(OPENAI, "🎉 https://x.example 123", 1000)).toEqual([]);
    expect(asked).toEqual([]);
  });

  test("a server's only model is taken; of several, one has to be chosen", async () => {
    replies = [{ body: { data: [{ id: "gemma" }, { id: 7 }] } }, { body: says('{"rule":"A","harm":0}') }];
    expect(await tryOwnAi({ ...SERVER, model: null })).toMatchObject({ model: "gemma" });
    asked = [];
    replies = [{ body: { data: [{ id: "gemma" }, { id: "qwen" }] } }];
    await expect(tryOwnAi({ ...SERVER, model: null })).rejects.toMatchObject({ code: "MODEL_NEEDED", models: ["gemma", "qwen"] });
  });

  test("what went wrong is told apart, and holds neither the text nor the key", async () => {
    const cases: [{ status?: number; body: unknown }, string][] = [
      [{ status: 401, body: "" }, "KEY_REFUSED"],
      [{ status: 429, body: { error: { code: "insufficient_quota" } } }, "USED_UP"],
      [{ status: 429, body: "slow down" }, "BUSY"],
      [{ status: 500, body: `my words ${KEY}` }, "FAILED"],
      [{ body: "<html>" }, "FAILED"],
      [{ body: { results: [{ category_scores: { hate: 0.1 } }] } }, "FAILED"],
    ];
    for (const [reply, code] of cases) {
      replies = [reply];
      const error = (await harmIn(OPENAI, "my words", 1000).catch((thrown: unknown) => thrown)) as Error;
      expect(error).toMatchObject({ code });
      expect(`${error.message} ${error.stack} ${String(error.cause)}`).not.toMatch(/sk-very|my words/);
    }
    for (const content of ["", "fine", '{"rule":"constructor","harm":90}', '{"rule":"B"}', "{bad}"]) {
      replies = [{ body: says(content) }];
      await expect(harmIn(SERVER, "x", 1000)).rejects.toMatchObject({ code: "MODEL_UNFIT" });
    }
    vi.stubGlobal("fetch", async () => { throw new TypeError("Failed to fetch"); });
    await expect(harmIn(OPENAI, "x", 1000)).rejects.toMatchObject({ code: "UNREACHABLE" });
  });
});

describe("keeping the key", () => {
  const recovery = () => { device.recoveryKey = new Uint8Array(32).fill(7); };
  const otherDevice = () => vi.stubGlobal("indexedDB", new IDBFactory());
  const save = (key = KEY) => saveOwnAi({ service: "openai", key });

  test("on this device alone without a recovery key; nothing goes to the Pod", async () => {
    expect(await save()).toEqual({ own: { service: "openai", url: null, model: null }, kept: "device" });
    // It only asks whether another device has one.
    expect(pod.sent.filter((each) => !each.startsWith("GET "))).toEqual([]);
    replies = [{ body: scores({ harassment: 0.9 }) }];
    expect(await readBeforePosting("you fool")).toEqual({ service: "openai", kinds: ["rude"] });
  });

  test("the Pod gets only what it can't open, and the person's other device can", async () => {
    recovery();
    expect((await save()).kept).toBe("everywhere");
    expect(pod.sent.join("\n")).not.toContain(KEY);
    expect(pod.sent.join("\n")).not.toContain(btoa(KEY).slice(0, 12));
    expect(pod.vault.get("settings:ai")).toMatchObject({ kind: "settings" });
    expect(Object.keys(pod.vault.get("settings:ai")!).sort()).toEqual(["ciphertext", "ifVersion", "itemKey", "keyId", "kind", "version"]);

    otherDevice();
    expect(await readOwnAiState()).toMatchObject({ own: { service: "openai" }, kept: "everywhere" });
    asked = [];
    await readBeforePosting("hello");
    expect(asked[0].init.headers).toMatchObject({ Authorization: `Bearer ${KEY}` });

    otherDevice();
    device.recoveryKey = new Uint8Array(32).fill(8);
    expect((await readOwnAiState())?.own).toBeNull();
  });

  test("a key made before Chat encryption was on reaches the vault afterwards", async () => {
    await save();
    recovery();
    expect((await readOwnAiState())?.kept).toBe("everywhere");
    expect(pod.vault.size).toBe(1);
  });

  test("removing it on one device removes it on the others, and from the vault", async () => {
    recovery();
    await save();
    const phone = indexedDB;
    otherDevice();
    await readOwnAiState();
    const sealed = pod.vault.get("settings:ai")!.ciphertext;
    expect((await removeOwnAi()).own).toBeNull();
    expect(pod.vault.get("settings:ai")!.ciphertext).not.toBe(sealed);
    vi.stubGlobal("indexedDB", phone);
    expect((await readOwnAiState())?.own).toBeNull();
    expect(await readBeforePosting("hello")).toBeNull();
  });

  test("a new key wins over one from a device whose clock runs ahead", async () => {
    recovery();
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 3_600_000 });
    await save("sk-old");
    vi.useRealTimers();
    otherDevice();
    await save("sk-new");
    asked = [];
    await readBeforePosting("hello");
    expect(asked[0].init.headers).toMatchObject({ Authorization: "Bearer sk-new" });
  });

  test("the Pod being away stops nothing", async () => {
    recovery();
    pod.up = false;
    expect(await save()).toMatchObject({ own: { service: "openai" }, kept: "later" });
    pod.up = true;
    expect((await readOwnAiState())?.kept).toBe("everywhere");
  });

  test("a service that doesn't work replaces nothing", async () => {
    await save("sk-good");
    asked = [];
    replies = [{ status: 401, body: "" }];
    await expect(save("sk-bad")).rejects.toMatchObject({ code: "KEY_REFUSED" });
    asked = [];
    replies = [{ body: scores() }];
    await readBeforePosting("hello");
    expect(asked[0].init.headers).toMatchObject({ Authorization: "Bearer sk-good" });
  });

  test("the key counts before the Pod answers, and a key isn't saved to whoever signed in meanwhile", async () => {
    recovery();
    await save();
    let answer = () => {};
    pod.wait = new Promise<void>((done) => { answer = done; });
    const state = readOwnAiState();
    asked = [];
    await readBeforePosting("hello");
    expect(asked).toHaveLength(1);
    answer();
    pod.wait = null;
    await state;

    pod.vault.clear();
    const saving = save("sk-alices");
    session.actor = "https://pod.test/bob";
    await expect(saving).rejects.toThrow("SIGNED_OUT");
    expect(pod.vault.size).toBe(0);
    expect((await readOwnAiState())?.own).toBeNull();
  });

  test("a vault that answers after it was given up on undoes nothing", async () => {
    recovery();
    await save("sk-phone");
    otherDevice();
    let answer = () => {};
    pod.wait = new Promise<void>((done) => { answer = done; });
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const state = readOwnAiState();
    let given: unknown;
    void state.then((said) => { given = said; });
    await vi.waitFor(() => { vi.advanceTimersByTime(21_000); expect(given).toMatchObject({ own: null, kept: "later" }); });
    vi.useRealTimers();
    // The late answer holds the phone's key; meanwhile this device wants none.
    const late = pod.wait;
    pod.wait = null;
    await removeOwnAi();
    answer();
    await late;
    await new Promise((done) => setTimeout(done, 30));
    expect(await readBeforePosting("hello")).toBeNull();
    expect((await readOwnAiState())?.own).toBeNull();
  });

  test("a service that never answers doesn't hold a post up", async () => {
    await save();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    vi.stubGlobal("fetch", () => new Promise(() => undefined));
    const look = readBeforePosting("hello");
    await vi.waitFor(async () => { vi.advanceTimersByTime(7_000); expect(await Promise.race([look, Promise.resolve("waiting")])).toBeNull(); });
    vi.useRealTimers();
  });

  test("a check that fails holds no post up, and signing out leaves nothing behind", async () => {
    await save();
    asked = [];
    replies = [{ status: 500, body: "" }];
    expect(await readBeforePosting("hello")).toBeNull();
    session.actor = null;
    await forgetOwnAi();
    session.actor = ALICE;
    expect((await readOwnAiState())?.own).toBeNull();
  });
});
