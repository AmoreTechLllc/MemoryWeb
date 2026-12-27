import { i18n } from "@lingui/core";

/**
 * The locale for dates and numbers: the app's language in the person's own regional form when their browser names one
 * (English on a British phone writes 27 December, not December 27).
 */
export function formatLocale(): string {
  const language = i18n.locale || "en";
  return navigator.languages.find((tag) => tag.toLowerCase().split("-")[0] === language) ?? language;
}

const LOCALE = formatLocale();
const plain = new Intl.NumberFormat(LOCALE);

/** 12,345 */
export const number = (value: number): string => plain.format(value);
/** 12K */
export const compact = new Intl.NumberFormat(LOCALE, { notation: "compact", maximumFractionDigits: 1 });
