import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useState } from "react";
import Icon from "../../components/ui/Icon";
import { useLabelerDirectory } from "../../lib/api/labelerDirectory";
import { shortDid } from "../../lib/api/contentLabels";
import { labelCount, likeCount } from "../../lib/i18n/counts";
import { compact } from "../../lib/i18n/format";
import { LabelerFace } from "./LabelerFace";

/** Labelers from the whole network, to search and open. Opening one shows its labels; subscribing happens there. */
export function ExploreLabelers({ subscribed, onOpen }: { subscribed: readonly string[]; onOpen: (did: string) => void }) {
  const [typed, setTyped] = useState("");
  const { items, cursor, status, adding, more, retry, search } = useLabelerDirectory(typed);
  return <section aria-busy={status === "loading"} className="mt-[22px]">
    <h2 className="px-5 font-mono text-[11px] uppercase tracking-[0.054em] text-ink2"><Trans>Explore labelers</Trans></h2>
    <p className="px-5 pb-3 pt-1.5 text-[11.5px] leading-normal text-ink2"><Trans>Most liked on Bluesky first. Open one to see its labels before you subscribe.</Trans></p>
    <label className="mx-4 mb-3 flex h-11 items-center gap-2 rounded-full bg-chip px-3.5 text-ink2">
      <Icon name="magnifying-glass" size={15}/>
      <input type="search" value={typed} onChange={(event) => setTyped(event.target.value)} maxLength={100} placeholder={t`Search names and labels`} aria-label={t`Search labelers`} autoCapitalize="none" autoCorrect="off" className="min-w-0 flex-1 bg-transparent text-[16px] text-ink outline-none placeholder:text-ink2"/>
    </label>
    {status === "error" ? <div role="alert" className="px-5 py-3 text-[12px] text-ink2"><Trans>Labelers couldn’t be read just now.</Trans><button type="button" onClick={retry} className="ml-2 font-semibold text-accent"><Trans>Try again</Trans></button></div>
      : items.length === 0 ? <p role="status" className="px-5 py-3 text-[12px] text-ink2">{status === "loading" ? t`Finding labelers…` : t`No labeler matches “${search}”.`}</p>
        : <div className={`border-y border-rule bg-surface ${status === "loading" ? "opacity-60" : ""}`}>
          {items.map((item) => {
            const name = item.name ?? item.handle ?? shortDid(item.did);
            return <button key={item.did} type="button" onClick={() => onOpen(item.did)} className="flex w-full items-start gap-3.25 border-t border-hair px-5 py-3.5 text-left first:border-t-0">
              <LabelerFace name={name} src={item.avatar}/>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14.5px] font-medium">{name}</span>
                <span className="mt-0.5 block truncate font-mono text-[11px] text-ink2">{likeCount(item.likes, compact.format(item.likes))} · {labelCount(item.labelCount)}</span>
                {item.labels.length > 0 && <span className="mt-1 line-clamp-2 text-[11.5px] leading-[1.45] text-ink2 [overflow-wrap:anywhere]">{item.labels.join(" · ")}</span>}
              </span>
              {subscribed.includes(item.did) && <span className="mt-1 shrink-0 font-mono text-[11px] uppercase tracking-[0.027em] text-accent"><Trans>Subscribed</Trans></span>}
              <Icon name="arrow-right" size={13} className="mt-1 shrink-0 text-ink2"/>
            </button>;
          })}
          {cursor && <button type="button" disabled={adding || status === "loading"} onClick={() => void more()} className="w-full border-t border-hair px-5 py-3.5 text-[13px] font-semibold text-accent disabled:opacity-60"><Trans>Show more</Trans></button>}
        </div>}
  </section>;
}
