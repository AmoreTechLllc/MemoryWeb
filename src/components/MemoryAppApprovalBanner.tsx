import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import type { RightsPage } from "../lib/api/memoryApp";
import Icon from "./ui/Icon";

/** Asks the person to approve Memory on their Pod, or to turn on a right they left out; only they can, on the Pod's own pages. */
export default function MemoryAppApprovalBanner({ page, url, onDismiss }: RightsPage & { onDismiss: () => void }) {
  return (
    <div
      role="status"
      className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+76px)] z-[9000] mx-auto flex max-w-[520px] items-center gap-3 rounded-2xl border border-rule bg-surface px-4 py-3 shadow-lg"
    >
      <Icon name="shield-check" size={20} className="shrink-0 text-accent" />
      <p className="min-w-0 flex-1 text-[13px] leading-[1.4]">
        {page === "settings"
          ? t`You haven't allowed this on your Pod. To change that, open Memory's settings in your apps there.`
          : t`Your Pod needs your OK before Paper can follow, like and repost for you, or show notifications and pinned feeds.`}
      </p>
      <button
        type="button"
        onClick={() => window.location.assign(url)}
        className="shrink-0 rounded-full bg-accent px-3.5 py-1.5 text-[13px] font-semibold text-white"
      >
        <Trans>Review on your Pod</Trans>
      </button>
      <button type="button" aria-label={t`Not now`} onClick={onDismiss} className="shrink-0 text-ink2">
        <Icon name="x" size={16} />
      </button>
    </div>
  );
}
