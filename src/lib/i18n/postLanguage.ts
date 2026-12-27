import { currentLanguage } from "./language";
import { formatLocale } from "./format";

/** The languages a post can be marked as written in, besides those the browser names. */
const CODES = [
  "af", "am", "ar", "az", "be", "bg", "bn", "br", "bs", "ca", "ckb", "cs", "cy", "da", "de", "el", "en", "eo", "es", "et", "eu", "fa", "fi", "fil",
  "fr", "fy", "ga", "gd", "gl", "gu", "he", "hi", "hr", "ht", "hu", "hy", "id", "ig", "is", "it", "ja", "ka", "kab", "kk", "km", "kn", "ko", "ku",
  "lo", "lt", "lv", "mk", "ml", "mn", "mr", "ms", "mt", "my", "nb", "ne", "nl", "nn", "oc", "pa", "pl", "ps", "pt", "ro", "ru", "si", "sk", "sl",
  "so", "sq", "sr", "sv", "sw", "ta", "te", "th", "ti", "tr", "uk", "ur", "uz", "vi", "yo", "zh-Hans", "zh-Hant", "zu",
];

const POST_LANGUAGE_KEY = "paper-post-language";

/** A language tag in its usual form, or null for anything else. */
function tagOf(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    return Intl.getCanonicalLocales(value.trim())[0] ?? null;
  } catch {
    return null;
  }
}

/** What a new post starts with: the one picked last, else the language Paper is in. */
export function startingPostLanguage(): string {
  try {
    return tagOf(localStorage.getItem(POST_LANGUAGE_KEY)) ?? currentLanguage();
  } catch {
    return currentLanguage();
  }
}

export function rememberPostLanguage(language: string) {
  try {
    localStorage.setItem(POST_LANGUAGE_KEY, language);
  } catch {
    // It counts for this post only.
  }
}

/** A language's name in the reader's language, such as "Spanish" or "español". */
export function languageName(tag: string): string {
  try {
    return new Intl.DisplayNames([formatLocale()], { type: "language" }).of(tag) ?? tag;
  } catch {
    return tag;
  }
}

/** The languages to pick from by name; `picked` is always among them, and the reader's own come first. */
export function postLanguages(picked: string | null): { tag: string; name: string }[] {
  const own = [...new Set([...(picked ? [picked] : []), currentLanguage(), ...navigator.languages.map((tag) => tag.split("-")[0])])];
  const rest = CODES.filter((tag) => !own.includes(tag)).map((tag) => ({ tag, name: languageName(tag) }));
  rest.sort((a, b) => a.name.localeCompare(b.name, formatLocale()));
  return [...own.map((tag) => ({ tag, name: languageName(tag) })), ...rest];
}
