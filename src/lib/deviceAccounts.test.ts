import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const user = (id: number) => ({ id, name: `user${id}`, email: "", webId: `https://pod.example/${id}`, providerEndpoint: "https://pod.example", atprotoDid: null, atprotoHandle: `user${id}.example` });
const session = (id: number, left = 3_600_000, token = `tok-${id}`) => ({ token, expiresAt: new Date(Date.now() + left).toISOString(), user: user(id) });
const DRAFTS = "paper:composer-drafts";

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
});
afterEach(() => vi.unstubAllGlobals());

describe("several accounts on one device", () => {
  it("keeps the account before, and what is on the device goes with its account", async () => {
    const { claimDevice, otherAccounts, showAccount, waitingSession } = await import("./deviceAccounts");
    const { readApiSession } = await import("./api/session");
    store.set("paper-theme", "dark");
    store.set(DRAFTS, "[1]");
    expect(showAccount(session(1))).toBe(false);
    claimDevice();
    expect(store.get(DRAFTS)).toBe("[1]");

    expect(showAccount(session(2))).toBe(true);
    expect(readApiSession()?.user.id).toBe(2);
    expect(store.has(DRAFTS)).toBe(false);
    expect(store.get("paper-theme")).toBe("dark");
    expect(otherAccounts()).toEqual([{ id: 1, name: "user1", handle: "@user1.example", ended: false }]);

    store.set(DRAFTS, "[2]");
    expect(showAccount(waitingSession(1)!)).toBe(true);
    expect(store.get(DRAFTS)).toBe("[1]");
    expect(otherAccounts().map(({ id }) => id)).toEqual([2]);
  });

  it.each(["paper-account-data:", "paper-accounts", "paper-local-owner", "paper-api-session"])("changes nothing when the device has no room for %s", async (key) => {
    const { otherAccounts, showAccount, waitingSession } = await import("./deviceAccounts");
    const { accountShownHere, readApiSession } = await import("./api/session");
    showAccount(session(2));
    store.set(DRAFTS, "[2]");
    showAccount(session(1));
    store.set(DRAFTS, "[1]");
    const before = new Map(store);
    const next = waitingSession(2)!;
    const set = localStorage.setItem;
    // Full for this one write; putting things back has the room they had.
    let once = true;
    localStorage.setItem = (k: string, v: string) => {
      if (once && k.startsWith(key)) { once = false; throw new DOMException("full", "QuotaExceededError"); }
      set(k, v);
    };
    expect(() => showAccount(next)).toThrow();
    expect(readApiSession()?.user.id).toBe(1);
    expect(accountShownHere()).toBe(1);
    expect(otherAccounts().map(({ id }) => id)).toEqual([2]);
    expect(Object.fromEntries(store)).toEqual(Object.fromEntries(before));
  });

  it("saves a draft for the account that wrote it, though another one is shown by then", async () => {
    const { changeEntry, savingFor, showAccount, waitingSession } = await import("./deviceAccounts");
    showAccount(session(1));
    const writer = savingFor();
    const add = (before: string | null) => JSON.stringify(["new", ...JSON.parse(before ?? "[]")]);
    changeEntry(writer, DRAFTS, add);
    expect(store.get(DRAFTS)).toBe('["new"]');
    showAccount(session(2));
    changeEntry(writer, DRAFTS, add);
    expect(store.has(DRAFTS)).toBe(false);
    showAccount(waitingSession(1)!);
    expect(store.get(DRAFTS)).toBe('["new","new"]');
  });

  it("gives a device's drafts to nobody else after a sign-out", async () => {
    const { showAccount } = await import("./deviceAccounts");
    const { clearApiSession } = await import("./api/session");
    showAccount(session(1));
    store.set(DRAFTS, "[1]");
    clearApiSession();
    showAccount(session(2));
    expect(store.has(DRAFTS)).toBe(false);
  });

  it("lists an account whose sign-in ran out, and doesn't show it", async () => {
    const { nextAccount, otherAccounts, showAccount, waitingSession } = await import("./deviceAccounts");
    showAccount(session(1, 20));
    showAccount(session(2));
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(otherAccounts()[0]).toMatchObject({ id: 1, ended: true });
    expect(waitingSession(1)).toBeNull();
    expect(nextAccount()).toBeNull();
  });
});

describe("requests while accounts change", () => {
  const answer = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

  it("sends nothing as the account another tab changed to", async () => {
    const fetch = vi.fn(async () => answer(200));
    vi.stubGlobal("fetch", fetch);
    const { showAccount } = await import("./deviceAccounts");
    const { apiRequest } = await import("./api/client");
    showAccount(session(1));
    store.set("paper-api-session", JSON.stringify(session(2)));
    await expect(apiRequest("posts", { method: "POST", body: "{}" })).rejects.toMatchObject({ code: "ACCOUNT_CHANGED" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("a late refusal of the account before doesn't sign the new one out", async () => {
    const { showAccount } = await import("./deviceAccounts");
    const { apiRequest } = await import("./api/client");
    const { readApiSession } = await import("./api/session");
    showAccount(session(1));
    vi.stubGlobal("fetch", vi.fn(async () => { showAccount(session(2)); return answer(401); }));
    await expect(apiRequest("feed")).rejects.toMatchObject({ status: 401 });
    expect(readApiSession()?.user.id).toBe(2);
  });

  it("another account's sign-in doesn't carry the one that is signed in", async () => {
    const fetch = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => answer(200, { authorizationUrl: "https://pod.example/.oidc/auth", clientId: "c" }));
    vi.stubGlobal("fetch", fetch);
    vi.stubGlobal("sessionStorage", { setItem: () => undefined });
    vi.stubGlobal("window", { dispatchEvent: () => true, addEventListener: () => undefined, removeEventListener: () => undefined, location: { origin: "https://paper.example", assign: () => undefined } });
    const { showAccount } = await import("./deviceAccounts");
    const { beginPodSignIn } = await import("./api/auth");
    showAccount(session(1));
    await beginPodSignIn({ add: true });
    expect(new Headers(fetch.mock.calls[0][1].headers).has("Authorization")).toBe(false);
  });

  it("sends nothing more from a page that is about to open as another account", async () => {
    const fetch = vi.fn(async () => answer(200));
    vi.stubGlobal("fetch", fetch);
    const { apiRequest } = await import("./api/client");
    const { setLeaving } = await import("./api/session");
    const { showAccount } = await import("./deviceAccounts");
    showAccount(session(2));
    setLeaving(true);
    await expect(apiRequest("posts", { method: "POST", body: "{}" })).rejects.toMatchObject({ code: "ACCOUNT_CHANGED" });
    setLeaving(false);
    await apiRequest("posts", { method: "POST", body: "{}" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("waits for a change under way before the page is left", async () => {
    let finish = () => undefined as void;
    vi.stubGlobal("fetch", vi.fn(() => new Promise((resolve) => { finish = () => resolve(answer(200)); })));
    const { apiRequest, changesSent } = await import("./api/client");
    const post = apiRequest("posts", { method: "POST", body: "{}" });
    let sent = false;
    const wait = changesSent(5_000).then(() => { sent = true; });
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(sent).toBe(false);
    finish();
    await post;
    await wait;
    expect(sent).toBe(true);
  });

  it("signs out only the account shown, or all of them", async () => {
    vi.stubGlobal("indexedDB", { open: () => { throw new Error("none"); } });
    const tokens: (string | null)[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => { tokens.push(new Headers(init.headers).get("Authorization")); return answer(200, { ok: true }); }));
    const { otherAccounts, showAccount } = await import("./deviceAccounts");
    const { signOut } = await import("./api/auth");
    showAccount(session(1));
    showAccount(session(2));
    await signOut();
    expect(tokens).toEqual(["Bearer tok-2"]);
    expect(otherAccounts().map(({ id }) => id)).toEqual([1]);
    showAccount(session(3));
    await signOut({ all: true });
    expect(tokens.slice(1).sort()).toEqual(["Bearer tok-1", "Bearer tok-3"]);
    expect(otherAccounts()).toEqual([]);
  });
});
