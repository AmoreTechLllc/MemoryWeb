import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const file = (format: string, width = 498, height = 280) => ({ url: `https://static.klipy.com/ii/a/${width}.${format}`, width, height, size: 10 });
const entry = (slug: string, more: object = {}) => ({
  id: 1, slug, title: "Cat waves", type: "gif",
  file: { hd: { gif: file("gif", 996, 560) }, md: { gif: file("gif"), jpg: file("jpg") }, sm: { webp: file("webp", 220, 124) } }, ...more,
});
const answer = (data: unknown, status = 200) => new Response(JSON.stringify({ result: true, data }), { status });

beforeEach(() => { vi.resetModules(); vi.stubEnv("VITE_KLIPY_APP_KEY", "a key"); });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("Klipy", () => {
  it("searches from the app itself, keeps the order, and leaves out what isn't a GIF of Klipy's", async () => {
    const fetched = vi.fn<(address: string, init: RequestInit) => Promise<Response>>(async () => answer({
      has_next: true,
      data: [entry("one"), { type: "ad", content: "<b>Buy</b>" }, entry("evil", { file: { md: { gif: { url: "https://evil.example/a.gif" } } } }), entry("two")],
    }));
    vi.stubGlobal("fetch", fetched);
    const { findGifs, klipyReady } = await import("./klipy");
    const page = await findGifs(" cat & dog ", 2);
    expect(klipyReady).toBe(true);
    expect(page.next).toBe(3);
    expect(page.gifs.map((gif) => gif.slug)).toEqual(["one", "two"]);
    expect(page.gifs[0]).toEqual({
      slug: "one", title: "Cat waves", url: "https://static.klipy.com/ii/a/498.gif", width: 498, height: 280,
      preview: "https://static.klipy.com/ii/a/220.webp", still: "https://static.klipy.com/ii/a/498.jpg",
    });
    const [address, init] = fetched.mock.calls[0];
    const url = new URL(address);
    expect([url.origin, url.pathname]).toEqual(["https://api.klipy.com", "/api/v1/a%20key/gifs/search"]);
    expect([url.searchParams.get("q"), url.searchParams.get("page")]).toEqual(["cat & dog", "2"]);
    expect(init).toMatchObject({ credentials: "omit", referrerPolicy: "no-referrer" });
  });

  it("shows what is popular with nothing typed, and says when Klipy has had enough", async () => {
    const fetched = vi.fn<(address: string) => Promise<Response>>(async () => answer({ data: [], has_next: false }));
    vi.stubGlobal("fetch", fetched);
    const { findGifs } = await import("./klipy");
    expect(await findGifs("  ", 1)).toEqual({ gifs: [], next: null });
    expect(new URL(fetched.mock.calls[0][0]).pathname).toMatch(/\/gifs\/trending$/);
    vi.stubGlobal("fetch", async () => answer(null, 429));
    await expect(findGifs("cat", 1)).rejects.toThrow("GIF search is busy");
  });

  it("is off without a key", async () => {
    vi.stubEnv("VITE_KLIPY_APP_KEY", " ");
    expect((await import("./klipy")).klipyReady).toBe(false);
  });
});
