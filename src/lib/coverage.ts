import { t } from "@lingui/core/macro";
import type { Coverage } from "./api/explore";
import { matchedKeywordFilter } from "./keywordFilters";

export const siteOf = (url: string) => new URL(url).hostname.replace(/^www\./, "");

/** What other sites have on the same event, without what the reader filters out. */
export const shownCoverage = (pages: Coverage[]): Coverage[] =>
  pages.filter((page) => !matchedKeywordFilter({ text: "", linkCard: { url: page.url, domain: siteOf(page.url), title: page.title, description: page.description ?? undefined } }, "Discover"));

/** "lemonde.fr and 2 more": one name fits on every phone, two often don't. */
export const sitesLine = (pages: Coverage[]): string => (pages.length === 0 ? "" : pages.length === 1 ? siteOf(pages[0].url) : t`${siteOf(pages[0].url)} and ${pages.length - 1} more`);
