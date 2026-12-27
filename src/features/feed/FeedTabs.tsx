import { t } from "@lingui/core/macro";
import type { FeedTab } from '../../lib/api/types'

type FeedTabsProps = {
  tabs: FeedTab[]
  active: string
  onPick: (id: string) => void
}

export default function FeedTabs({ tabs, active, onPick }: FeedTabsProps) {
  return (
    <div
      role="tablist"
      aria-label={t`Home feed`}
      className="no-scrollbar flex gap-2 overflow-x-auto pb-0 pl-3.5 pr-5 pt-[18px]"
    >
      {tabs.map((t) => {
        const on = t.id === active
        return (
          <button
            key={t.id}
            role="tab"
            aria-selected={on}
            onClick={() => onPick(t.id)}
            className={`flex flex-none items-center gap-1.5 rounded-full border px-3.5 py-2 text-[13px] font-semibold whitespace-nowrap transition-colors ${
              on ? 'border-ink bg-ink text-bg' : 'border-rule bg-surface text-ink'
            }`}
          >
            {t.topic && <span className="h-1.5 w-1.5 flex-none rounded-full bg-accent" />}
            {t.label}
          </button>
        )
      })}
    </div>
  )
}
