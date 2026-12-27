import { i18n, type Messages } from "@lingui/core";

/** The languages Paper itself is written in, each by its own name. A new one also goes in lingui.config.ts. */
export const LANGUAGES = [
  { code: "en", name: "English" },
  { code: "es", name: "Español" },
  { code: "fr", name: "Français" },
  { code: "pt", name: "Português" },
  { code: "ja", name: "日本語" },
] as const;

export type Language = (typeof LANGUAGES)[number]["code"];

/** The language chosen on this device. */
export const LANGUAGE_KEY = "paper-language";

const catalogues: Record<Language, () => Promise<{ messages: Messages }>> = {
  en: () => import("../../locales/en.po"),
  es: () => import("../../locales/es.po"),
  fr: () => import("../../locales/fr.po"),
  pt: () => import("../../locales/pt.po"),
  ja: () => import("../../locales/ja.po"),
};

const base = (tag: string) => tag.toLowerCase().split("-")[0];

/** Paper's own language for a tag such as "es-MX", or null when Paper isn't written in it. */
export function supported(tag: string | null | undefined): Language | null {
  return LANGUAGES.find(({ code }) => tag && code === base(tag))?.code ?? null;
}

/** What was chosen here, else the first of the browser's languages Paper is written in, else English. */
export function pickLanguage(chosen: string | null, wanted: readonly string[]): Language {
  for (const tag of [chosen, ...wanted]) {
    const found = supported(tag);
    if (found) return found;
  }
  return "en";
}

export function chosenLanguage(): Language | null {
  try {
    return supported(localStorage.getItem(LANGUAGE_KEY));
  } catch {
    return null;
  }
}

/** Keeps the choice for the next start. False when this browser keeps nothing. */
export function storeLanguage(language: Language): boolean {
  try {
    localStorage.setItem(LANGUAGE_KEY, language);
    return localStorage.getItem(LANGUAGE_KEY) === language;
  } catch {
    return false;
  }
}

/** The language on screen now. */
export const currentLanguage = (): Language => supported(i18n.locale) ?? "en";

/** Reads the texts. Call before anything of the app loads: many of its texts are made as its files load. */
export async function loadLanguage(): Promise<void> {
  let language = pickLanguage(chosenLanguage(), navigator.languages);
  const messages = await catalogues[language]().catch((error: unknown) => {
    if (language === "en") throw error;
    language = "en";
    return catalogues.en();
  });
  i18n.loadAndActivate({ locale: language, messages: messages.messages });
  document.documentElement.lang = language;
}

/** For Accept-Language: the app's language, then what else the person reads. */
export function acceptLanguage(): string {
  const tags = [...new Set([i18n.locale || "en", ...navigator.languages])].slice(0, 6);
  return tags.map((tag, index) => (index === 0 ? tag : `${tag};q=${(1 - index * 0.1).toFixed(1)}`)).join(", ");
}
