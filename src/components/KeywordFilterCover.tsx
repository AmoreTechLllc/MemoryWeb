import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import Icon from "./ui/Icon";
import { isReportCover, type KeywordFilter } from "../lib/keywordFilters";

/** What stands in for a post or reply that a keyword filter puts behind a warning, or that the person reported. `locked`: a label keeps it shut. */
export function KeywordFilterCover({ filter, locked, noun = "post", className, onShow }: { filter: KeywordFilter; locked: boolean; noun?: "post" | "reply"; className: string; onShow: () => void }) {
  const reported = isReportCover(filter);
  const tap = noun === "reply" ? t`Tap to show this reply` : t`Tap to show this post`;
  return <button type="button" disabled={locked} onClick={onShow} className={`flex min-h-[58px] items-center gap-3 rounded-xl border border-rule bg-chip px-3 text-left ${className}`}>
    <Icon name={reported ? "flag" : "eye-slash"} size={17} className="shrink-0 text-ink2"/>
    <span className="min-w-0 flex-1"><span className="block text-[12px] font-semibold">{reported ? <Trans>You reported this</Trans> : <Trans>Hidden by your keyword filter</Trans>}</span><span className="mt-0.5 block truncate text-[11px] text-ink2">{[filter.word, locked ? "" : tap].filter(Boolean).join(" · ")}</span></span>
    <Icon name="caret-right" size={14} className="shrink-0"/>
  </button>;
}

/** A filter that only marks what it matches. */
export function KeywordFilterTag({ filter, className }: { filter: KeywordFilter; className: string }) {
  return <span className={`inline-flex w-fit items-center gap-1 rounded-full bg-chip px-2.5 py-1 font-mono text-[9px] uppercase tracking-wide text-ink2 ${className}`}><Icon name="tag" size={11}/>{filter.group || t`Keyword filter`}</span>;
}
