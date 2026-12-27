import Icon from "./ui/Icon";

/** Asks the person to approve Memory on their Pod, which only they can do; the Pod's own page takes the approval. */
export default function MemoryAppApprovalBanner({ url, onDismiss }: { url: string; onDismiss: () => void }) {
  return (
    <div
      role="status"
      className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+76px)] z-[9000] mx-auto flex max-w-[520px] items-center gap-3 rounded-2xl border border-rule bg-surface px-4 py-3 shadow-lg"
    >
      <Icon name="shield-check" size={20} className="shrink-0 text-accent" />
      <p className="min-w-0 flex-1 text-[13px] leading-[1.4]">
        Your Pod needs your OK before Paper can follow, like and repost for you, or show notifications and pinned feeds.
      </p>
      <button
        type="button"
        onClick={() => window.location.assign(url)}
        className="shrink-0 rounded-full bg-accent px-3.5 py-1.5 text-[13px] font-semibold text-white"
      >
        Review on your Pod
      </button>
      <button type="button" aria-label="Not now" onClick={onDismiss} className="shrink-0 text-ink2">
        <Icon name="x" size={16} />
      </button>
    </div>
  );
}
