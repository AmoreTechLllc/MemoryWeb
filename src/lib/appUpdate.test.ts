import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { appScriptOf, updateIfOld } from "./appUpdate";

const page = (script: string) => `<!doctype html><html><head><link rel="stylesheet" href="/assets/icons/style.css" />
  <script type="module" crossorigin src="${script}"></script><link rel="stylesheet" crossorigin href="/assets/index-CjGf2Bqg.css"></head></html>`;
const OLD = "/assets/index-D6uweP4a.js";
const NEW = "/assets/index--4nqyXZO.js";

describe("updating an old version", () => {
  const run = (over: Partial<Parameters<typeof updateIfOld>[0]> = {}) => {
    const open = vi.fn();
    const read = vi.fn(async () => page(NEW));
    const result = updateIfOld({ running: OLD, read, busy: () => false, tried: () => null, open, ...over });
    return { result, open, read };
  };

  it("finds the app's script in a built page", () => {
    expect(appScriptOf(page(NEW))).toBe(NEW);
    expect(appScriptOf("<html>Bad gateway</html>")).toBeNull();
  });
  it("opens the newest version when another runs", async () => {
    const { result, open } = run();
    expect(await result).toBe(true);
    expect(open).toHaveBeenCalledWith(NEW);
  });
  it("leaves the newest version alone, and an answer that isn't Paper", async () => {
    for (const read of [async () => page(OLD), async () => "<html>Bad gateway</html>"]) {
      const { result, open } = run({ read });
      expect(await result).toBe(false);
      expect(open).not.toHaveBeenCalled();
    }
  });
  it("never goes round: one try per version", async () => {
    const { result, open } = run({ tried: () => NEW });
    expect(await result).toBe(false);
    expect(open).not.toHaveBeenCalled();
  });
  it("never replaces a page in use, also when that starts while it asks", async () => {
    const before = run({ busy: () => true });
    expect(await before.result).toBe(false);
    expect(before.read).not.toHaveBeenCalled();
    let writing = false;
    const during = run({ busy: () => writing, read: async () => { writing = true; return page(NEW); } });
    expect(await during.result).toBe(false);
    expect(during.open).not.toHaveBeenCalled();
  });
});

describe("the service worker and pages from before Paper updated itself", () => {
  type Listener = (event: { waitUntil: (work: Promise<unknown>) => void }) => void;
  const start = async (pages: Array<{ url: string; answers: boolean }>, server: { ok: boolean } | null = { ok: true }) => {
    vi.useFakeTimers();
    const listeners = new Map<string, Listener>();
    const clients = pages.map(({ url, answers }) => ({
      url,
      navigate: vi.fn(async () => null),
      postMessage: vi.fn((_message: unknown, [port]: [{ answer: () => void }]) => { if (answers) port.answer(); }),
    }));
    class Channel {
      port1: { onmessage?: () => void } = {};
      port2 = { answer: () => this.port1.onmessage?.() };
    }
    const fetched = vi.fn(async () => {
      if (!server) throw new TypeError("offline");
      return { ok: server.ok, text: async () => "" };
    });
    const scope = {
      addEventListener: (type: string, listener: Listener) => listeners.set(type, listener),
      skipWaiting: () => undefined,
      clients: { claim: async () => undefined, matchAll: async () => clients },
    };
    const source = readFileSync(new URL("../../public/sw.js", import.meta.url), "utf8");
    new Function("self", "fetch", "MessageChannel", source)(scope, fetched, Channel);
    let work: Promise<unknown> = Promise.resolve();
    listeners.get("activate")!({ waitUntil: (promise) => { work = promise; } });
    await vi.advanceTimersByTimeAsync(5000);
    await work;
    vi.useRealTimers();
    return { clients, fetched };
  };

  it("opens an old page again, from the server and past the stored copy", async () => {
    const { clients, fetched } = await start([{ url: "https://paper.example/", answers: false }]);
    expect(fetched).toHaveBeenCalledWith("/", { cache: "reload" });
    expect(clients[0].navigate).toHaveBeenCalledWith(expect.stringMatching(/^\/\?fresh=\d+$/));
  });
  it("leaves pages that update themselves", async () => {
    const { clients, fetched } = await start([{ url: "https://paper.example/", answers: true }]);
    expect(fetched).not.toHaveBeenCalled();
    expect(clients[0].navigate).not.toHaveBeenCalled();
  });
  it("leaves a sign-in that is under way, and an old page while the server can't be reached", async () => {
    const signingIn = await start([{ url: "https://paper.example/auth/callback?code=1", answers: false }]);
    expect(signingIn.clients[0].navigate).not.toHaveBeenCalled();
    for (const server of [null, { ok: false }]) {
      const { clients } = await start([{ url: "https://paper.example/", answers: false }], server);
      expect(clients[0].navigate).not.toHaveBeenCalled();
    }
  });
});
