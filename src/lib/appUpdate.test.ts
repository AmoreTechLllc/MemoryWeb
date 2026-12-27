import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { appScriptOf, isBusy, updateIfOld } from "./appUpdate";

const page = (script: string) => `<!doctype html><html><head><link rel="stylesheet" href="/assets/icons/style.css" />
  <script type="module" crossorigin src="${script}"></script><link rel="stylesheet" crossorigin href="/assets/index-CjGf2Bqg.css"></head></html>`;
const OLD = "/assets/index-D6uweP4a.js";
const NEW = "/assets/index--4nqyXZO.js";

describe("updating an old version", () => {
  const run = (over: Partial<Parameters<typeof updateIfOld>[0]> = {}) => {
    const open = vi.fn();
    const read = vi.fn(async () => page(NEW));
    const result = updateIfOld({ running: OLD, read, busy: () => false, tried: () => [], open, ...over });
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
    const { result, open } = run({ tried: () => [OLD, NEW] });
    expect(await result).toBe(false);
    expect(open).not.toHaveBeenCalled();
  });
  it("settles while a deploy answers with two versions in turn", async () => {
    let running = OLD;
    const tried: string[] = [];
    for (let start = 0; start < 6; start += 1) {
      const other = running === OLD ? NEW : OLD;
      const { result, open } = run({ running, read: async () => page(other), tried: () => tried });
      if (await result) { tried.push(running, open.mock.calls[0][0]); running = other; }
      else expect(start).toBeGreaterThan(0);
    }
    expect(running).toBe(NEW);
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

describe("the service worker at a start of Paper", () => {
  type Request = { mode: string; method: string };
  type FetchEvent = { request: Request; respondWith: (answer: Promise<unknown>) => void };
  const start = (request: Request, server: (request: Request, init?: RequestInit) => Promise<string>) => {
    const listeners = new Map<string, (event: FetchEvent) => void>();
    const scope = { addEventListener: (type: string, listener: (event: FetchEvent) => void) => listeners.set(type, listener) };
    const source = readFileSync(new URL("../../public/sw.js", import.meta.url), "utf8");
    new Function("self", "fetch", source)(scope, server);
    let answer: Promise<unknown> | undefined;
    listeners.get("fetch")!({ request, respondWith: (promise) => { answer = promise; } });
    return answer;
  };
  const opening = { mode: "navigate", method: "GET" };

  it("asks the server, whatever page the phone has stored", async () => {
    const server = vi.fn(async (_request: Request, init?: RequestInit) => (init?.cache === "no-cache" ? "new" : "stored"));
    expect(await start(opening, server)).toBe("new");
  });
  it("opens the stored page offline", async () => {
    const answer = start(opening, async (_request, init) => { if (init) throw new TypeError("offline"); return "stored"; });
    expect(await answer).toBe("stored");
  });
  it("leaves everything else a page asks for alone", () => {
    const server = vi.fn(async () => "");
    expect(start({ mode: "cors", method: "GET" }, server)).toBeUndefined();
    expect(start({ mode: "navigate", method: "POST" }, server)).toBeUndefined();
    expect(server).not.toHaveBeenCalled();
  });
});

it("waits while something is in the mini player, whose audio isn't on the page", () => {
  const pageWith = (shown: string | null) => ({
    querySelector: (selector: string) => (shown && selector.split(", ").includes(shown) ? {} : null),
    querySelectorAll: () => [],
  }) as unknown as ParentNode;
  expect(isBusy(pageWith(".app-mini-player"))).toBe(true);
  expect(isBusy(pageWith(null))).toBe(false);
});
