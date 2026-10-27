import { useState } from "react";
import Icon from "./Icon";

type RepostButtonProps = {
  size?: number;
  className?: string;
};

export default function RepostButton({
  size = 20,
  className = "",
}: RepostButtonProps) {
  const [open, setOpen] = useState(false);

  return (
    <span className="relative inline-flex">
      <button
        type="button"
        aria-label="Repost options"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(event) => {
          event.stopPropagation();
          setOpen((value) => !value);
        }}
        className={className}
      >
        <Icon name="repeat" size={size} />
      </button>
      {open && (
        <span
          role="menu"
          aria-label="Choose repost type"
          className="absolute bottom-full left-1/2 z-20 mb-2 flex min-w-[130px] -translate-x-1/2 flex-col rounded-xl border border-rule bg-surface p-1 text-ink shadow-lg"
        >
          <button
            type="button"
            role="menuitem"
            onClick={(event) => {
              event.stopPropagation();
              setOpen(false);
            }}
            className="rounded-lg px-3 py-2 text-left text-[13px] font-medium hover:bg-chip"
          >
            Repost
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={(event) => {
              event.stopPropagation();
              setOpen(false);
            }}
            className="rounded-lg px-3 py-2 text-left text-[13px] font-medium hover:bg-chip"
          >
            Quote
          </button>
        </span>
      )}
    </span>
  );
}
