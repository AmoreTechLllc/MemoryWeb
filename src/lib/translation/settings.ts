import { useMemo } from "react";
import { currentLanguage } from "../i18n/language";
import { storeSetting, useStoredSetting } from "../settings";
import { sameLanguage } from "./languages";

export const TRANSLATION_KEY = "paper-translation";

export type TranslationChoice = {
  /** Shows Translate under posts in other languages. */
  on: boolean;
  /** Short posts are translated as they come on screen. */
  auto: boolean;
  /** Null follows Paper's language. */
  target: string | null;
  /** Null is Paper's language and those of the browser. */
  reads: string[] | null;
  /** Null lets Paper choose. */
  using: "device" | "service" | null;
};

const tag = (value: unknown): value is string => {
  try {
    return typeof value === "string" && value !== "" && Boolean(new Intl.Locale(value));
  } catch {
    return false;
  }
};

export function parseChoice(stored: string): TranslationChoice {
  let value: Partial<Record<keyof TranslationChoice, unknown>> = {};
  try {
    value = (JSON.parse(stored || "{}") as typeof value | null) ?? {};
  } catch {
    // As if nothing was chosen.
  }
  return {
    on: value.on !== false,
    auto: value.auto === true,
    target: tag(value.target) ? value.target : null,
    reads: Array.isArray(value.reads) ? value.reads.filter(tag) : null,
    using: value.using === "device" || value.using === "service" ? value.using : null,
  };
}

/** The languages someone reads, before they say so. */
export function presumedReads(own: string, browser: readonly string[]): string[] {
  return [own, ...browser].reduce<string[]>((all, each) => (tag(each) && !all.some((known) => sameLanguage(known, each)) ? [...all, each] : all), []);
}

export function useTranslationChoice() {
  const stored = useStoredSetting(TRANSLATION_KEY, "");
  const own = currentLanguage();
  return useMemo(() => {
    const choice = parseChoice(stored);
    return {
      ...choice,
      into: choice.target ?? own,
      reading: choice.reads ?? presumedReads(own, navigator.languages),
      change: (next: Partial<TranslationChoice>) => storeSetting(TRANSLATION_KEY, JSON.stringify({ ...choice, ...next })),
    };
  }, [stored, own]);
}
