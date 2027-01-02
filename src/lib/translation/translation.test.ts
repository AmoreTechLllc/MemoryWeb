import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { enoughToTranslate, guessLanguage, saidLanguage, sameLanguage, wordsOf } from "./languages";
import { byItself, parseChoice, presumedReads } from "./settings";
import { joinPieces, piecesOf, relink } from "./text";
import { DeviceCannotError, forgetTranslations, NotNowError, PassedError, saysMore, translate, translatedBefore, waysOf } from "./translate";
import { MemoryApiRequestError } from "../api/client";
import { translateTexts, type TranslationStatus } from "../api/translation";

vi.mock("../api/translation", () => ({ translateTexts: vi.fn() }));
const server = vi.mocked(translateTexts);
const LIBRE = { id: "libretranslate", name: "LibreTranslate", url: "https://libretranslate.com" };
const HYMT = { id: "hymt", name: "Hy-MT3", url: "https://huggingface.co/tencent/Hy-MT3-1.8B" };
const status = (over: Partial<TranslationStatus> = {}): TranslationStatus => ({ available: true, service: LIBRE, providerService: LIBRE, own: null, onPod: null, held: null, ...over });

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

  test("a language the letters rule out isn't believed", () => {
    expect(saidLanguage("en", "阅读是让节奏慢下来。")).toBeNull();
    expect(saidLanguage("de", "Сегодня хорошая погода #Wetter")).toBeNull();
    expect(saidLanguage("en-GB", "The word 猫 means cat")).toBe("en-GB");
    expect(saidLanguage("ja", "OK, thank you")).toBe("ja");
    expect(saidLanguage("sr", "Danas je lep dan")).toBe("sr");
    expect(saidLanguage("en", "😀 2027")).toBe("en");
    expect(saidLanguage("??", "Hello")).toBeNull();
    expect(saidLanguage(undefined, "Hello")).toBeNull();
  });

  test("letters tell the language where names in Latin letters make the words unsure", async () => {
    const korean = "NVIDIA가 실제 녹음 열화를 복원하는 9.6M 파라미터 음성 개선 모델 NemotronLabs RE-USE를 공개했다. URGENT 2025 평가에서 경쟁력 있는 결과를 제시했다. Docker/Mamba 기반 추론 스크립트와 선택적 bandwidth extension을 제공하며 OpenMDW-1.1로 배포된다.";
    expect(saidLanguage("en", korean)).toBeNull();
    expect(await guessLanguage(korean)).toBe("ko");
    expect(saidLanguage("en", "新しい iPhone 17 Pro Max を Apple Store で買った")).toBeNull();
    expect(await guessLanguage("新しい iPhone 17 Pro Max を Apple Store で買った")).toBe("ja");
    // Mostly English: its author is believed.
    expect(saidLanguage("en", "My favourite Korean dish is 김치찌개, closely followed by 된장찌개")).toBe("en");
    // Letters that several languages share tell nothing.
    expect(await guessLanguage("Привет from Moscow, what a day")).toBeNull();
  });

  test("a word or two isn't translated without a tap", () => {
    expect(enoughToTranslate("Tja🤷 #montag @ana@m.example")).toBe(false);
    expect(enoughToTranslate("Das ist ja schön")).toBe(true);
    expect(enoughToTranslate("寒いね")).toBe(true);
  });

  test("the languages someone reads, until they say so", () => {
    expect(presumedReads("en", ["en-US", "fr-CA", "fr", "not a tag"])).toEqual(["en", "fr-CA"]);
  });

  test("kept choices that make no sense are as if not made", () => {
    expect(parseChoice("{oops")).toEqual({ on: true, auto: null, target: null, reads: null, using: null });
    expect(parseChoice("null").on).toBe(true);
    expect(parseChoice(JSON.stringify({ on: false, target: "!!", reads: ["fr", 3], using: "x" }))).toEqual({ on: false, auto: null, target: null, reads: ["fr"], using: null });
  });

  test("posts are translated by themselves from the start, but not by an outside company or someone's own key", () => {
    const deepl = { id: "deepl", name: "DeepL", url: "https://www.deepl.com" };
    expect(byItself(null, null)).toBe(true);
    expect(byItself(null, status())).toBe(true);
    expect(byItself(null, status({ service: HYMT }))).toBe(true);
    expect(byItself(null, status({ service: deepl }))).toBe(false);
    expect(byItself(null, status({ own: { service: LIBRE, url: null, free: false, kept: "device" } }))).toBe(true);
    expect(byItself(null, status({ service: deepl, own: { service: deepl, url: null, free: false, kept: "device" } }))).toBe(true);
    expect(byItself(false, status({ own: { service: deepl, url: null, free: false, kept: "device" } }))).toBe(false);
    expect(byItself(true, status({ service: deepl }))).toBe(true);
    expect(byItself(false, status())).toBe(false);
  });
});

describe("who translates", () => {
  test("this device first, unless the account has its own service or says otherwise", () => {
    expect(waysOf(null, status(), true)).toEqual(["device", "service"]);
    expect(waysOf(null, status({ own: { service: LIBRE, url: null, free: false, kept: "device" } }), true)).toEqual(["service", "device"]);
    expect(waysOf("service", status(), true)).toEqual(["service", "device"]);
    expect(waysOf("device", status(), true)).toEqual(["device"]);
    expect(waysOf("device", status(), false)).toEqual(["device"]);
    expect(waysOf("device", null, false)).toEqual([]);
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
    expect(await translate({ ...post, target: "fr", tapped: false })).toMatchObject({ by: LIBRE });
    await expect(translate({ ...post, target: "fr", ways: ["device"], tapped: false })).rejects.toBeInstanceOf(DeviceCannotError);
    expect(create).not.toHaveBeenCalled();
    expect(await translate({ ...post, target: "fr", ways: ["device"] })).toMatchObject({ by: "device" });
  });

  test("a tap has the device fetch the language, while the service answers", async () => {
    const create = device("downloadable");
    expect(await translate({ ...post, target: "it" })).toMatchObject({ by: LIBRE });
    expect(create).toHaveBeenCalledTimes(1);
    device("available");
    expect(await translate({ ...post, text: "Adios", target: "it" })).toMatchObject({ text: "ADIOS", by: "device" });
  });

  test("a language that keeps coming up is fetched at the next tap anywhere", async () => {
    const create = device("downloadable");
    const taps: (() => void)[] = [];
    vi.stubGlobal("document", { addEventListener: (_: string, tap: () => void) => taps.push(tap) });
    for (const text of ["uno", "dos", "tres", "cuatro"]) await translate({ ...post, text, target: "de", tapped: false });
    expect([taps.length, create.mock.calls.length]).toEqual([1, 0]);
    taps[0]();
    expect(create).toHaveBeenCalledTimes(1);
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

  test("who stood in for the service is named, and its translation is asked for again later", async () => {
    vi.useFakeTimers();
    try {
      const ways = ["service" as const];
      server.mockResolvedValue({ service: HYMT, translations: [{ text: "Hello", source: "es", service: LIBRE, passing: true }] });
      expect(await translate({ ...post, ways })).toMatchObject({ text: "Hello", by: LIBRE, passing: true });
      await translate({ ...post, ways });
      expect(server).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(10 * 60_000);
      expect(translatedBefore({ ...post, ways })).toBeNull();
      await translate({ ...post, ways });
      expect(server).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  test("a text that comes back as it was says nothing more", async () => {
    server.mockResolvedValue({ service: HYMT, translations: [{ text: "Hola\n\nmundo ", source: "es" }] });
    expect(saysMore(await translate({ ...post, ways: ["service"] }), post.text)).toBe(false);
  });

  test("why the service failed is told, not that the device can't", async () => {
    device("unavailable");
    server.mockRejectedValue(new Error("limit"));
    await expect(translate(post)).rejects.toThrow("limit");
    await expect(translate({ ...post, ways: ["service", "device"] })).rejects.toThrow("limit");
  });

  describe("texts that nobody tapped", () => {
    const ways = ["service" as const];
    const near = (text: string, more = {}) => translate({ ...post, text, ways, tapped: false, wanted: () => true, ...more });
    beforeEach(() => {
      server.mockImplementation(async (texts) => ({ service: LIBRE, translations: texts.map((text) => ({ text: `${text}!`, source: "es" })) }));
    });

    test("go together, each getting its own back, and are there at once the next time", async () => {
      const made = await Promise.all([near("uno"), near("dos\n\ntres"), near("quatre", { source: "fr" }), near("cinco")]);
      expect(made.map(({ text }) => text)).toEqual(["uno!", "dos!\n\ntres!", "quatre!", "cinco!"].map((text) => expect.stringContaining(text.slice(0, 3))));
      expect(server).toHaveBeenCalledTimes(2);
      expect(server.mock.calls.map(([, , source]) => source)).toEqual(["es", "fr"]);
      expect(translatedBefore({ ...post, text: "uno", ways })?.text).toBe("uno!");
      expect(translatedBefore({ ...post, text: "seis", ways })).toBeNull();
    });

    test("the same words with other links are another post", async () => {
      const to = (value: string) => near("Hola @ana", { links: [{ start: 5, end: 9, type: "mention", value }] });
      const [one, two] = await Promise.all([to("https://a.example/@ana"), to("https://b.example/@ana")]);
      expect([one.links[0]?.value, two.links[0]?.value]).toEqual(["https://a.example/@ana", "https://b.example/@ana"]);
    });

    test("one scrolled past is not sent, and can be asked for again", async () => {
      const [passed, kept] = await Promise.allSettled([near("uno", { wanted: () => false }), near("dos")]);
      expect(passed).toMatchObject({ status: "rejected", reason: expect.any(PassedError) });
      expect(kept.status).toBe("fulfilled");
      expect(server.mock.calls.map(([texts]) => texts)).toEqual([["dos"]]);
      expect((await near("uno")).text).toBe("uno!");
    });

    test("what is on the screen goes first, and a long text on its own", async () => {
      const long = "palabra ".repeat(70);
      const here = Object.assign(() => true, { now: () => true });
      await Promise.all([near("uno"), near(long), near("dos", { wanted: here })]);
      expect(server.mock.calls.map(([texts]) => texts)).toEqual([["dos", "uno"], [long]]);
      server.mockClear();
      await Promise.all([near(`${long}a`), near(`${long}b`, { wanted: here })]);
      expect(server.mock.calls.map(([texts]) => texts)).toEqual([[`${long}b`], [`${long}a`]]);
    });

    test("Japanese counts for three: it takes a model that much longer", async () => {
      const post = "猫が好きです".repeat(12);
      await Promise.all([near(post, { source: "ja" }), near(`${post}。`, { source: "ja" })]);
      expect(server.mock.calls.map(([texts]) => texts.length)).toEqual([1, 1]);
    });

    test("a busy service is left alone, but still answers a tap", async () => {
      server.mockRejectedValueOnce(new MemoryApiRequestError("Too many", 429, "RATE_LIMITED"));
      // Both may be asked for again a little later.
      await expect(near("uno")).rejects.toBeInstanceOf(NotNowError);
      await expect(near("dos")).rejects.toBeInstanceOf(NotNowError);
      expect(server).toHaveBeenCalledTimes(1);
      expect((await translate({ ...post, text: "dos", ways })).text).toBe("dos!");
    });

    test("one that is used up for today isn't asked again a minute later", async () => {
      server.mockRejectedValueOnce(new MemoryApiRequestError("Limit for today", 429, "TRANSLATION_ACCOUNT_LIMIT"));
      await expect(near("uno")).rejects.toThrow("Limit for today");
      await expect(near("dos")).rejects.toThrow("Limit for today");
      expect(server).toHaveBeenCalledTimes(1);
    });
  });
});
