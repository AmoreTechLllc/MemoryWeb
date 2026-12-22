import { useState } from "react";
import { createPortal } from "react-dom";
import Icon from "./Icon";
import { useBackLayer } from "../../lib/backButton";

type RepostButtonProps = {
  size?: number;
  className?: string;
  /** Repost (boost) total to show beside the icon; nothing shows when left out. */
  count?: number;
  countClassName?: string;
  onQuote?: () => void;
};

const compact = new Intl.NumberFormat("en", { notation: "compact" });

export default function RepostButton({
  size = 20,
  className = "",
  count,
  countClassName = "font-mono text-[11px] tabular-nums",
  onQuote,
}: RepostButtonProps) {
  const [open, setOpen] = useState(false);
  useBackLayer(open, () => setOpen(false));

  return (
    <span className="inline-flex">
      <button
        type="button"
        aria-label={count ? `Repost options, ${count} reposts` : "Repost options"}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(event) => {
          event.stopPropagation();
          setOpen((value) => !value);
        }}
        className={className}
      >
        <Icon name="repeat" size={size} />
        {count !== undefined && count > 0 && <span className={countClassName}>{compact.format(count)}</span>}
      </button>
      {open && (
        createPortal(
          <div
            className="fixed inset-0 z-[10000] flex items-end justify-center bg-black/30 md:items-center md:px-4 md:bg-black/40"
            onClick={(event) => {
              event.stopPropagation();
              setOpen(false);
            }}
          >
            <div
              role="menu"
              aria-label="Choose repost type"
              onClick={(event) => event.stopPropagation()}
              className="absolute bottom-[calc(env(safe-area-inset-bottom)+10px)] left-[10px] right-[10px] flex flex-col overflow-hidden rounded-2xl border border-rule bg-surface p-1 text-ink shadow-[0_20px_44px_rgba(20,16,12,.26)] md:static md:mx-auto md:w-[360px] md:max-w-[calc(100vw-32px)]"
            >
              <button
                type="button"
                role="menuitem"
                onClick={(event) => {
                  event.stopPropagation();
                  setOpen(false);
                }}
                className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-left text-[14px] font-medium hover:bg-chip"
              >
                <Icon name="repeat" size={17} />
                Repost
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={(event) => {
                  event.stopPropagation();
                  setOpen(false);
                  onQuote?.();
                }}
                className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-left text-[14px] font-medium hover:bg-chip"
              >
                <Icon name="quotes" size={17} />
                Quote
              </button>
            </div>
          </div>,
          document.body,
        )
      )}
    </span>
  );
}
