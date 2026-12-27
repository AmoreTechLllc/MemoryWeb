import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { guessLanguage, sameLanguage, wordsOf } from "./languages";
import { parseChoice, presumedReads } from "./settings";
import { joinPieces, piecesOf, relink } from "./text";
import { DeviceCannotError, forgetTranslations, translate, waysOf } from "./translate";
import { translateTexts, type TranslationStatus } from "../api/translation";

vi.mock("../api/translation", () => ({ translateTexts: vi.fn() }));
const server = vi.mocked(translateTexts);
const LIBRE = { id: "libretranslate", name: "LibreTranslate", url: "https://libretranslate.com" };
const status = (over: Partial<TranslationStatus> = {}): TranslationStatus => ({ available: true, service: LIBRE, providerService: LIBRE, own: null, ownServices: [], ...over });

describe("the text", () => {
  test("hidden words stay hidden, whatever the translator does", () => {
    const text = "Vi la película. ||Muere el perro|| ¡Qué pena!";
    expect(piecesOf(text)).toEqual(["Vi la película. ", "Muere el perro", " ¡Qué pena!"]);
    expect(joinPieces(text, ["I saw the film.", "The dog ||dies||\nat the end", "What a shame!"])).toBe("I saw the film. ||The dog |dies| at the end|| What a shame!");
    expect(joinPieces(text, ["a", "", "b"])).toContain("||Muere el perro||");
  });

  test("names, tags and addresses lead where they did", () => {
    const original = "Hola @ana, mira https://a.example/x #gatos";
    const links = [{ start: 5, end: 9, type: "mention" as const, value: "@ana@m.example" }];
    const made = relink(original, links, "#cats: look at https://a.example/x, @ana");
    expect(made.text).toBe("#gatos: look at https://a.example/x, @ana");
    expect(made.links.map((link) => [made.text.slice(link.start, link.end), link.value])).toEqual([
      ["#gatos", "gatos"], ["https://a.example/x", "https://a.example/x"], ["@ana", "@ana@m.example"],
    ]);
  });

  test("two changed tags are left alone: which is which isn't known", () => {
    expect(relink("#gatos #perros", undefined, "#dogs #cats")).toEqual({ text: "#dogs #cats", links: [] });
  });
});

describe("languages", () => {
  test("a region doesn't matter, Chinese characters do", () => {
    expect(sameLanguage("es-MX", "es")).toBe(true);
    expect(sameLanguage("nb", "no")).toBe(true);
    expect(sameLanguage("zh-TW", "zh-Hant")).toBe(true);
    expect(sameLanguage("zh", "zh-TW")).toBe(false);
    expect(sameLanguage("??", "??")).toBe(false);
  });

  test("a guess goes by the words alone, and isn't made on too few", async () => {
    expect(wordsOf("Hola 😀 @ana.bsky.social https://a.example #gatos ||sí||")).toBe("Hola sí");
    expect(await guessLanguage("No puedo creer que ya sea diciembre #christmas")).toBe("es");
    expect(await guessLanguage("今日はとても寒いですね")).toBe("ja");
    expect(await guessLanguage("omg yes")).toBeNull();
    expect(await guessLanguage("https://example.com/une/page/en/francais")).toBeNull();
  });

  test("the languages someone reads, until they say so", () => {
    expect(presumedReads("en", ["en-US", "fr-CA", "fr", "not a tag"])).toEqual(["en", "fr-CA"]);
  });

  test("kept choices that make no sense are as if not made", () => {
    expect(parseChoice("{oops")).toEqual({ on: true, auto: false, target: null, reads: null, using: null });
    expect(parseChoice("null").on).toBe(true);
    expect(parseChoice(JSON.stringify({ on: false, target: "!!", reads: ["fr", 3], using: "x" }))).toEqual({ on: false, auto: false, target: null, reads: ["fr"], using: null });
  });
});

describe("who translates", () => {
  test("this device first, unless the account has its own service or says otherwise", () => {
    expect(waysOf(null, status(), true)).toEqual(["device", "service"]);
    expect(waysOf(null, status({ own: { service: LIBRE, url: null, free: false, readable: true } }), true)).toEqual(["service", "device"]);
    expect(waysOf("service", status(), true)).toEqual(["service", "device"]);
    expect(waysOf("device", status(), true)).toEqual(["device"]);
    expect(waysOf("device", status(), false)).toEqual(["service"]);
    expect(waysOf(null, null, false)).toEqual([]);
  });

  const post = { text: "Hola\n\nmundo", source: "es", target: "en", ways: ["device", "service"] as ("device" | "service")[], tapped: true };
  const device = (availability: string) => {
    const create = vi.fn(async () => ({ translate: async (line: string) => line.toUpperCase() }));
    vi.stubGlobal("Translator", { availability: async () => availability, create });
    return create;
  };
  beforeEach(() => {
    forgetTranslations();
    server.mockReset().mockResolvedValue({ service: LIBRE, translations: [{ text: "Hello\n\nworld", source: "es" }] });
  });
  afterEach(() => vi.unstubAllGlobals());

  test("on the device nothing is sent, and the lines stay", async () => {
    device("available");
    expect(await translate(post)).toMatchObject({ text: "HOLA\n\nMUNDO", by: "device" });
    expect(server).not.toHaveBeenCalled();
  });

  test("a language still to download goes to the service, or waits for a tap", async () => {
    const create = device("downloadable");
    expect(await translate({ ...post, target: "fr" })).toMatchObject({ by: LIBRE });
    await expect(translate({ ...post, target: "fr", ways: ["device"], tapped: false })).rejects.toBeInstanceOf(DeviceCannotError);
    expect(create).not.toHaveBeenCalled();
    expect(await translate({ ...post, target: "fr", ways: ["device"] })).toMatchObject({ by: "device" });
  });

  test("this device alone: nothing is sent when it can't", async () => {
    device("unavailable");
    await expect(translate({ ...post, ways: ["device"] })).rejects.toBeInstanceOf(DeviceCannotError);
    expect(server).not.toHaveBeenCalled();
  });

  test("a translation is asked for once, and again after a failure", async () => {
    const ways = ["service" as const];
    server.mockRejectedValueOnce(new Error("busy"));
    await expect(translate({ ...post, ways })).rejects.toThrow("busy");
    await translate({ ...post, ways });
    await translate({ ...post, ways });
    expect(server).toHaveBeenCalledTimes(2);
  });

  test("why the service failed is told, not that the device can't", async () => {
    device("unavailable");
    server.mockRejectedValue(new Error("limit"));
    await expect(translate(post)).rejects.toThrow("limit");
    await expect(translate({ ...post, ways: ["service", "device"] })).rejects.toThrow("limit");
  });
});
