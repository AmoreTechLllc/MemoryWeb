import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const KEY = "paper-api-session";
const user = { id: 7, name: "testr2", email: "t@example.test", webId: "https://pod.example/testr2", providerEndpoint: "https://pod.example", atprotoDid: null, atprotoHandle: null };
const session = (over: Record<string, unknown> = {}) => ({ token: "tok-1", expiresAt: new Date(Date.now() + 3_600_000).toISOString(), user: { ...user }, ...over });

function answer(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

let store: Map<string, string>;
beforeEach(() => {
  vi.resetModules();
  store = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
  vi.stubGlobal("window", { dispatchEvent: () => true, addEventListener: () => undefined, removeEventListener: () => undefined });
  vi.stubGlobal("document", { visibilityState: "visible" });
});
afterEach(() => vi.unstubAllGlobals());

describe("refreshing the signed-in user", () => {
  it("picks up a Bluesky DID linked after sign-in and keeps the session's token", async () => {
    store.set(KEY, JSON.stringify(session()));
    const fetch = vi.fn(async () => answer(200, { user: { ...user, atprotoDid: "did:plc:t2", atprotoHandle: "testr2.example", podToken: "nope", role: "user" } }));
    vi.stubGlobal("fetch", fetch);
    const { refreshSignedInUser } = await import("./auth");
    expect(await refreshSignedInUser()).toBe(true);
    const saved = JSON.parse(store.get(KEY)!);
    expect(saved.token).toBe("tok-1");
    expect(saved.user.atprotoDid).toBe("did:plc:t2");
    expect(saved.user.atprotoHandle).toBe("testr2.example");
    expect(saved.user).not.toHaveProperty("podToken");
    expect(String((fetch.mock.calls[0] as unknown[])[0])).toMatch(/\/v1\/session$/);
    // Asked again within the minute, it doesn't ask Memory.
    expect(await refreshSignedInUser()).toBe(false);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("leaves a session that was replaced meanwhile alone, and is quiet on errors", async () => {
    store.set(KEY, JSON.stringify(session()));
    vi.stubGlobal("fetch", vi.fn(async () => {
      store.set(KEY, JSON.stringify(session({ token: "tok-2" })));
      return answer(200, { user: { ...user, atprotoDid: "did:plc:t2" } });
    }));
    const { refreshSignedInUser } = await import("./auth");
    expect(await refreshSignedInUser()).toBe(false);
    expect(JSON.parse(store.get(KEY)!).user.atprotoDid).toBeNull();
    vi.stubGlobal("fetch", vi.fn(async () => answer(401, { error: { code: "UNAUTHORIZED", message: "x" } })));
    expect(await refreshSignedInUser({ force: true })).toBe(false);
  });

  it("Bluesky chat asks for the DID first, then lists the account's chats", async () => {
    store.set(KEY, JSON.stringify(session()));
    const urls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      urls.push(String(url));
      if (String(url).endsWith("/v1/session")) return answer(200, { user: { ...user, atprotoDid: "did:plc:t2" } });
      return answer(200, { convos: [] });
    }));
    const { refreshBlueskyChat } = await import("./blueskyChat");
    await refreshBlueskyChat();
    expect(urls[0]).toMatch(/\/v1\/session$/);
    expect(urls[1]).toContain("chat.bsky.convo.listConvos");
  });

  it("Bluesky chat stays off for an account with no Bluesky identity, and can be asked again", async () => {
    store.set(KEY, JSON.stringify(session()));
    vi.stubGlobal("fetch", vi.fn(async () => answer(200, { user })));
    const { refreshBlueskyChat } = await import("./blueskyChat");
    await refreshBlueskyChat();
    const second = refreshBlueskyChat();
    await expect(second).resolves.toBeUndefined();
  });
});
