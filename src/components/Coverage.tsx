import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useState } from "react";
import type { Coverage as CoveragePage } from "../lib/api/explore";
import { linkPath } from "../lib/api/linkConversation";
import { shownCoverage, siteOf, sitesLine } from "../lib/coverage";
import { go } from "../lib/nav";
import Icon from "./ui/Icon";

/** Other sites' articles: a tap opens the page, the button beside it who is talking about it. */
export function CoverageRows({ pages }: { pages: CoveragePage[] }) {
  return pages.map((page) => (
    <div key={page.url} className="flex items-center gap-2 border-t border-hair px-3.5 py-2.5 first:border-0">
      <a href={page.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 text-ink">
        <span className="block truncate font-mono text-[11px] tracking-[0.014em] text-ink2">{siteOf(page.url)}</span>
        <span className="mt-0.5 line-clamp-2 font-serif text-[15.5px] font-semibold leading-[1.3] text-pretty">{page.title}</span>
      </a>
      <button type="button" aria-label={t`Who is talking about ${page.title}`} onClick={() => go(linkPath(page.url))} className="grid h-10 w-10 flex-none place-items-center rounded-full bg-chip text-ink2"><Icon name="chat-teardrop-dots" size={17}/></button>
    </div>
  ));
}

/** "Also in lemonde.fr and 2 more", which opens the list. */
export default function Coverage({ pages }: { pages: CoveragePage[] }) {
  const [open, setOpen] = useState(false);
  const shown = shownCoverage(pages);
  if (shown.length === 0) return null;
  return (
    <div className="border-t border-rule">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-[44px] w-full items-center gap-2 px-3.5 text-left text-[12.5px] font-semibold text-ink2">
        <span className="min-w-0 flex-1 truncate"><Trans>Same story in {sitesLine(shown)}</Trans></span><Icon name="caret-down" size={12} className={open ? "rotate-180" : ""}/>
      </button>
      {open && <div className="border-t border-hair"><CoverageRows pages={shown}/></div>}
    </div>
  );
}
