import { i18n } from "@lingui/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { acceptLanguage, pickLanguage, supported } from "./language";
import { named } from "./named";
import { messages as es } from "../../locales/es.po";
import { messages as fr } from "../../locales/fr.po";
import { messages as pt } from "../../locales/pt.po";
import { messages as ja } from "../../locales/ja.po";
import { messages as en } from "../../locales/en.po";

afterEach(() => {
  vi.unstubAllGlobals();
  i18n.loadAndActivate({ locale: "en", messages: {} });
});

describe("which language Paper uses", () => {
  it("takes the choice first, then the browser's languages, then English", () => {
    expect(pickLanguage("fr", ["es-MX"])).toBe("fr");
    expect(pickLanguage(null, ["de-DE", "es-MX", "fr"])).toBe("es");
    expect(pickLanguage(null, ["de", "ja-JP"])).toBe("ja");
    expect(pickLanguage(null, ["de", "ko"])).toBe("en");
    expect(pickLanguage("xx", [])).toBe("en");
  });

  it("knows regional tags, and nothing it isn't written in", () => {
    expect(supported("ES-419")).toBe("es");
    expect(supported("pt-PT")).toBe("pt");
    expect(supported("est")).toBeNull();
    expect(supported("")).toBeNull();
    expect(supported(null)).toBeNull();
  });

  it("asks servers for the app's language first, each language once", () => {
    vi.stubGlobal("navigator", { languages: ["en-US", "fr"] });
    i18n.loadAndActivate({ locale: "fr", messages: {} });
    expect(acceptLanguage()).toBe("fr, en-US;q=0.9");
  });
});

describe("named values", () => {
  it("shows the app's own values translated and leaves other names alone", () => {
    i18n.loadAndActivate({ locale: "es", messages: es });
    expect(named("Anyone")).toBe("Cualquiera");
    expect(named("Knitting circle")).toBe("Knitting circle");
    expect(named("constructor")).toBe("constructor");
  });
});

/** What a text fills in and which parts of it are markup, whatever the order. */
function parts(message: unknown): string[] {
  const found = new Set<string>();
  const read = (value: unknown) => {
    if (typeof value === "string") for (const tag of value.match(/<\/?\d+\/?>/g) ?? []) found.add(tag);
    if (!Array.isArray(value)) return;
    const [name, , options] = value as [unknown, unknown, unknown];
    if (typeof name === "string" && value.length <= 3) found.add(`{${name}}`);
    if (options && typeof options === "object") Object.values(options).forEach((option) => (Array.isArray(option) ? option.forEach(read) : read(option)));
  };
  if (Array.isArray(message)) message.forEach(read);
  else read(message);
  return [...found].sort();
}

describe.each([
  ["es", es],
  ["fr", fr],
  ["pt", pt],
  ["ja", ja],
])("the %s texts", (_, translated) => {
  it("fill in the same values and markup as the English", () => {
    const wrong = Object.keys(en).filter((id) => translated[id] && parts(en[id]).join() !== parts(translated[id]).join());
    expect(wrong).toEqual([]);
  });
});
