// @vitest-environment node
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { OwnTranslationError } from "./ownService";

/** A person's own translation key: asked straight from the device, and never in anything that goes to the Pod or Memory. */

type Json = Record<string, unknown>;
const KEY = "deepl-very-secret";
const session = { actor: "https://pod.test/alice" as string | null };
const pod = { sent: [] as string[], status: null as Json | null, vault: null as (Json & { version: number }) | null, up: true };
const device = { recoveryKey: null as Uint8Array | null };

class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly code: string) {
    super(message);
  }
}
vi.mock("../api/client", () => ({
  MemoryApiRequestError: ApiError,
  apiRequest: async (path: string, init: RequestInit = {}) => {
    pod.sent.push(`${init.method ?? "GET"} ${path} ${String(init.body ?? "")}`);
    if (path.startsWith("chat/e2ee/vault")) {
      if (!pod.up) throw new ApiError("down", 502, "PROVIDER_UNAVAILABLE");
      if (init.method === "PUT") {
        pod.vault = { ...(JSON.parse(String(init.body)) as { item: Json }).item, version: (pod.vault?.version ?? 0) + 1 };
        return { version: pod.vault.version };
      }
      if (!pod.vault) throw new ApiError("not found", 404, "NOT_FOUND");
      return pod.vault;
    }
    if (path === "translation/own") pod.status = { ...pod.status, own: null };
    if (path === "translation" && init.method === "POST") return { data: { service: { id: "x", name: "Pod's", url: "" }, translations: [{ text: "from the Pod", source: "es" }] } };
    return { data: pod.status };
  },
}));
vi.mock("../api/session", () => ({
  readApiSession: () => (session.actor ? { user: { id: 1, webId: session.actor } } : null),
  subscribeToSession: () => () => undefined,
}));
vi.mock("../tunnel", () => ({ tunnelFetch: (url: string, init: RequestInit) => (globalThis.fetch as unknown as (to: string, init: RequestInit) => Promise<Response>)(`tunnel:${url}`, init) }));
vi.mock("../e2ee/client", () => ({ deviceRecoveryKey: async () => device.recoveryKey && new Uint8Array(device.recoveryKey) }));

const { readTranslationStatus, removeOwnService, saveOwnService, statusOf, translateTexts, fetchTranslationLanguages } = await import("../api/translation");
const { codeFor, forgetOwnTranslation, readOwnTranslation, translationKeys } = await import("./ownService");

const DEEPL = [{ lang: "en-US", usable_as_target: true }, { lang: "en", usable_as_source: true }, { lang: "es", usable_as_source: true, usable_as_target: true }, { lang: "zh-Hans", usable_as_target: true }];
const LIBRE = [{ code: "es", targets: ["en", "es"] }, { code: "en", targets: ["es", "en"] }, { code: "fr", targets: ["en"] }];

let asked: { url: string; init: RequestInit; body: Json | null }[] = [];
let answer: (url: string, body: Json | null) => { status?: number; body: unknown };
beforeEach(async () => {
  vi.stubGlobal("indexedDB", new IDBFactory());
  session.actor = "https://pod.test/alice";
  await forgetOwnTranslation();
  asked = [];
  Object.assign(pod, { sent: [], vault: null, up: true });
  device.recoveryKey = null;
  pod.status = { available: true, service: null, providerService: null, own: null };
  answer = (url) => ({ body: url.includes("languages") ? DEEPL : { translations: [{ text: "Hello", detected_source_language: "ES" }] } });
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const body = init.body ? (JSON.parse(String(init.body)) as Json) : null;
    asked.push({ url, init, body });
    const { status = 200, body: said } = answer(url, body);
    return new Response(typeof said === "string" ? said : JSON.stringify(said), { status });
  });
});
afterEach(() => vi.unstubAllGlobals());
const code = async (work: () => unknown) => {
  try {
    await work();
  } catch (error) {
    return (error as OwnTranslationError).code.replace("OWN_TRANSLATION_", "");
  }
};

describe("what can be set", () => {
  test("a key, or the https address of a server", async () => {
    expect(readOwnTranslation({ service: "libretranslate", url: "lt.example/api/" })).toEqual({ service: "libretranslate", key: null, url: "https://lt.example/api" });
    for (const key of ["", "a b", "ключ"]) expect(await code(() => readOwnTranslation({ service: "deepl", key }))).toBe("INPUT");
    for (const url of ["", "http://lt.example", "https://me:pw@lt.example"]) expect(await code(() => readOwnTranslation({ service: "libretranslate", url }))).toBe("INPUT");
  });

  test("one the service refuses isn't kept", async () => {
    answer = () => ({ status: 403, body: "Forbidden" });
    expect(await code(() => saveOwnService({ service: "deepl", key: KEY }))).toBe("KEY_REFUSED");
    expect(await translationKeys.open()).toBeNull();
  });

  test("a LibreTranslate key is tried with a translation, as its languages are open to anyone", async () => {
    answer = (url) => (url.endsWith("/languages") ? { body: LIBRE } : { status: 403, body: { error: "Invalid API key" } });
    expect(await code(() => saveOwnService({ service: "libretranslate", url: "lt.example", key: "k" }))).toBe("KEY_REFUSED");
    expect(asked.at(-1)).toMatchObject({ url: "https://lt.example/translate", body: { q: ["OK"], source: "es", target: "en", api_key: "k" } });
  });
});

describe("asking", () => {
  test("DeepL, through the tunnel; the Pod and Memory see neither the key nor the words", async () => {
    await saveOwnService({ service: "deepl", key: KEY });
    const made = await translateTexts(["Hola"], "en", "es-MX");
    expect(made).toEqual({ service: expect.objectContaining({ name: "DeepL" }), translations: [{ text: "Hello", source: "es" }] });
    expect(asked.map(({ url }) => url)).toEqual(["tunnel:https://api.deepl.com/v3/languages?resource=translate_text", "tunnel:https://api.deepl.com/v2/translate"]);
    expect(asked[1]).toMatchObject({ body: { text: ["Hola"], source_lang: "ES", target_lang: "EN-US" }, init: { credentials: "omit", redirect: "error", referrerPolicy: "no-referrer", headers: { Authorization: `DeepL-Auth-Key ${KEY}` } } });
    expect(pod.sent.join()).not.toMatch(/Hola|secret/u);
    expect(await fetchTranslationLanguages()).toContainEqual({ tag: "zh-Hans", target: true });
  });

  test("a key for DeepL's free plan goes to its own address, and is told", async () => {
    await saveOwnService({ service: "deepl", key: "abc:fx" });
    expect(asked[0].url).toBe("tunnel:https://api-free.deepl.com/v3/languages?resource=translate_text");
    expect((await translationKeys.read())?.own).toEqual({ service: "deepl", url: null, free: true });
  });

  test("Proton", async () => {
    answer = (url) => ({ body: url.endsWith("/languages") ? { languages: [{ code: "en" }, { code: "es" }] } : { translations: [{ text: "Hello", source: "es" }] } });
    await saveOwnService({ service: "proton", key: KEY });
    expect((await translateTexts(["Hola"], "en", null)).translations).toEqual([{ text: "Hello", source: "es" }]);
    expect(asked[1]).toMatchObject({ url: "tunnel:https://translate-api.proton.me/v1/translate", body: { texts: ["Hola"], target: "en", format: "text", related: false }, init: { headers: { Authorization: `Bearer ${KEY}` } } });
    expect(asked[1].body).not.toHaveProperty("source");
  });

  test("LibreTranslate directly, each text by its own language", async () => {
    answer = (url, body) => {
      if (url.endsWith("/languages")) return { body: LIBRE };
      if (url.endsWith("/detect")) return { body: [{ language: String(body!.q).startsWith("Bon") ? "fr" : String(body!.q).startsWith("Hello") ? "en" : "es", confidence: body!.q === "Hmm" ? 0 : 90 }] };
      return { body: { translatedText: (body!.q as string[]).map((text) => `${text}!`) } };
    };
    await saveOwnService({ service: "libretranslate", url: "https://lt.example" });
    asked = [];
    expect((await translateTexts(["Hola @ana", "Bonjour", "Hmm", "Hello", "Adios"], "en", null)).translations).toEqual([
      { text: "Hola @ana!", source: "es" }, { text: "Bonjour!", source: "fr" }, { text: "Hmm", source: null }, { text: "Hello", source: "en" }, { text: "Adios!", source: "es" },
    ]);
    expect(asked.filter(({ url }) => url.endsWith("/detect"))[0].body).toEqual({ q: "Hola" });
    expect(asked.every(({ url }) => url.startsWith("https://lt.example/"))).toBe(true);
    expect(await code(() => translateTexts(["Hola"], "ja", null))).toBe("LANGUAGE");
    expect(await code(() => translateTexts(["Bonjour"], "es", "fr"))).toBe("LANGUAGE");
  });

  test("what goes wrong is told apart, without the service's words", async () => {
    await saveOwnService({ service: "deepl", key: KEY });
    const told: (string | undefined)[] = [];
    vi.stubGlobal("setTimeout", (work: () => void) => void Promise.resolve().then(work));
    for (const [status, body] of [[401, ""], [456, ""], [413, ""], [429, ""], [500, "x"], [200, "not json"], [200, { translations: [] }], [200, { translations: [{ text: 3 }] }]] as const) {
      answer = () => ({ status, body });
      told.push(await code(() => translateTexts(["Hola"], "en", null)));
    }
    expect(told).toEqual(["KEY_REFUSED", "KEY_USED_UP", "TOO_LONG", "BUSY", "FAILED", "FAILED", "FAILED", "FAILED"]);
    expect(await code(() => translateTexts(["a".repeat(20_001)], "en", null))).toBe("TOO_LONG");
    vi.stubGlobal("fetch", async () => { throw new TypeError(`no route for ${KEY}`); });
    await expect(translateTexts(["Hola"], "en", null)).rejects.toMatchObject({ code: "OWN_TRANSLATION_UNREACHABLE", message: expect.not.stringContaining(KEY) });
  });

  test("a key that can't be opened any more doesn't send the post to the Pod's service instead", async () => {
    await saveOwnService({ service: "deepl", key: KEY });
    vi.stubGlobal("indexedDB", new IDBFactory());
    pod.sent = [];
    expect(await code(() => translateTexts(["Hola"], "en", null))).toBe("KEY_REFUSED");
    expect(pod.sent.filter((each) => !each.startsWith("GET "))).toEqual([]);
  });

  test("without a key the Pod translates; signed out, the key is gone from here", async () => {
    await saveOwnService({ service: "deepl", key: KEY });
    await forgetOwnTranslation();
    expect((await translateTexts(["Hola"], "en", null)).translations[0].text).toBe("from the Pod");
    await saveOwnService({ service: "deepl", key: KEY });
    await removeOwnService();
    expect((await translateTexts(["Hola"], "en", null)).translations[0].text).toBe("from the Pod");
  });

  test("language names differ between services", () => {
    expect([codeFor("en-GB", ["en-US", "en-GB"]), codeFor("nb", ["no"]), codeFor("zh-TW", ["zh", "zt"]), codeFor("zh-TW", ["zh-Hans"]), codeFor("pt", ["pt-BR"]), codeFor("??", ["en"])]).toEqual(["en-GB", "no", "zt", null, "pt-BR", null]);
  });
});

describe("an old key on the Pod", () => {
  const service = { id: "deepl", name: "DeepL", url: "" };
  const old = { available: true, service, providerService: null, own: { service, url: null, free: false, readable: true } };
  test("stays in use, and is told, until one is locked here", async () => {
    expect(statusOf(old, { own: null, kept: "device" })).toMatchObject({ own: { kept: "pod" }, onPod: { service, readable: true } });
    pod.status = old;
    await readTranslationStatus();
    // The person's other devices still use it while the new one is only here.
    await saveOwnService({ service: "deepl", key: KEY });
    expect(pod.sent).not.toContain("DELETE translation/own ");
    expect(statusOf(old, await translationKeys.read())).toMatchObject({ available: true, own: { kept: "device" }, onPod: { readable: true } });
    device.recoveryKey = new Uint8Array(32).fill(5);
    await saveOwnService({ service: "deepl", key: KEY });
    expect(pod.sent).toContain("DELETE translation/own ");
  });

  test("until it is known whether another device has one, nothing goes to the Pod's service", () => {
    expect(statusOf({ ...old, own: null }, null)).toBeNull();
    for (const kept of ["asking", "later", "sealed"] as const) expect(statusOf(old, { own: null, kept })).toMatchObject({ available: false, service: null, own: null, held: kept });
    for (const kept of ["device", "everywhere"] as const) expect(statusOf({ ...old, own: null }, { own: null, kept })).toMatchObject({ available: true, own: null, held: null });
  });
});

describe("the person's other devices and tabs", () => {
  const recoveryKey = new Uint8Array(32).fill(5);
  /** The same account on a device that has nothing yet. */
  const otherDevice = async () => {
    vi.stubGlobal("indexedDB", new IDBFactory());
    await forgetOwnTranslation();
    asked = [];
    pod.sent = [];
  };
  beforeEach(async () => {
    device.recoveryKey = recoveryKey;
    await saveOwnService({ service: "deepl", key: KEY });
  });

  test("get the key through the vault, which holds nothing readable", async () => {
    expect(pod.vault).toMatchObject({ itemKey: "settings:translation", kind: "settings" });
    expect(JSON.stringify([pod.vault, pod.sent])).not.toContain(KEY);
    await otherDevice();
    expect(await translationKeys.read()).toMatchObject({ own: { service: "deepl" }, kept: "everywhere" });
    expect((await translateTexts(["Hola"], "en", null)).service.name).toBe("DeepL");
  });

  test("while the vault is away, or holds what this device can't open, no post goes to the Pod's service", async () => {
    await otherDevice();
    pod.up = false;
    expect(await translationKeys.read()).toEqual({ own: null, kept: "later" });
    expect(await code(() => translateTexts(["Hola"], "en", null))).toBe("UNREACHABLE");
    pod.up = true;
    device.recoveryKey = new Uint8Array(32).fill(6);
    expect(await translationKeys.read()).toEqual({ own: null, kept: "sealed" });
    expect(await code(() => translateTexts(["Hola"], "en", null))).toBe("UNREACHABLE");
    expect(pod.sent.filter((each) => each.startsWith("POST"))).toEqual([]);
    // Removed here, it is known again.
    await removeOwnService();
    expect((await translateTexts(["Hola"], "en", null)).translations[0].text).toBe("from the Pod");
  });

  test("a device without the recovery key waits too, unless the key was removed", async () => {
    await otherDevice();
    device.recoveryKey = null;
    expect(await translationKeys.read()).toEqual({ own: null, kept: "sealed" });
    expect(await code(() => translateTexts(["Hola"], "en", null))).toBe("UNREACHABLE");
    pod.up = false;
    expect(await translationKeys.read()).toEqual({ own: null, kept: "later" });
    pod.up = true;
    // The other device takes it away.
    device.recoveryKey = recoveryKey;
    await removeOwnService();
    await otherDevice();
    for (const key of [null, new Uint8Array(32).fill(6)]) {
      device.recoveryKey = key;
      expect((await translationKeys.read())?.own).toBeNull();
      expect((await translateTexts(["Hola"], "en", null)).translations[0].text).toBe("from the Pod");
    }
    // The shortest key there can be is still told from a removal.
    device.recoveryKey = recoveryKey;
    await saveOwnService({ service: "proton", key: "x" }).catch(() => undefined);
    answer = () => ({ body: { languages: [{ code: "en" }] } });
    await saveOwnService({ service: "proton", key: "x" });
    await otherDevice();
    device.recoveryKey = null;
    expect(await translationKeys.read()).toEqual({ own: null, kept: "sealed" });
  });

  test("a tab learns that another one removed the key, or signed out and in again", async () => {
    vi.resetModules();
    const other = await import("../api/translation");
    const { forgetOwnTranslation: forgetThere } = await import("./ownService");
    expect((await translateTexts(["Hola"], "en", null)).service.name).toBe("DeepL");
    await forgetThere();
    expect((await translateTexts(["Hola"], "en", null)).service.name).toBe("DeepL");
    await other.removeOwnService();
    expect((await translateTexts(["Hola"], "en", null)).translations[0].text).toBe("from the Pod");
  });

  test("signing out while the key is read sends nothing", async () => {
    pod.sent = [];
    asked = [];
    const sent = code(() => translateTexts(["Hola"], "en", null));
    session.actor = null;
    void forgetOwnTranslation();
    expect(await sent).toBe("UNREACHABLE");
    expect([asked, pod.sent]).toEqual([[], []]);
  });
});

test("nothing is asked for no texts, and a busy service is asked again", async () => {
  await saveOwnService({ service: "deepl", key: KEY });
  asked = [];
  expect((await translateTexts([], "en", null)).translations).toEqual([]);
  expect(asked).toEqual([]);
  let busy = 2;
  answer = () => (busy-- > 0 ? { status: 429, body: "" } : { body: { translations: [{ text: "Hello", detected_source_language: "ES" }] } });
  expect((await translateTexts(["Hola"], "en", null)).translations[0].text).toBe("Hello");
  expect(asked).toHaveLength(3);
});
