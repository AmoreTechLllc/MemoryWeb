import { t } from "@lingui/core/macro";
import type { ReactNode } from "react";
import { cssImage } from "../lib/cssImage";
import { formatLocale } from "../lib/i18n/format";
import Icon from "./ui/Icon";

// What your own profile and other people's look the same in (design: Paper v3).

/** The banner, or the accent color where someone has none. */
export function ProfileBanner({ src, children }: { src: string | null | undefined; children?: ReactNode }) {
  return (
    <div className="relative h-[186px] bg-[color-mix(in_oklab,var(--accent)_24%,var(--bg))] bg-cover bg-center" style={{ backgroundImage: cssImage(src) }}>
      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,.34)_0,rgba(0,0,0,.02)_46%,rgba(0,0,0,.24)_100%)]" />
      {children}
    </div>
  );
}

/** Around the picture: the edge that sets it off from the banner, and the lock of an account that approves its followers. */
export function PictureFrame({ locked = false, children }: { locked?: boolean; children: ReactNode }) {
  return (
    <span className="relative block rounded-full border-[3px] border-bg bg-bg">
      {children}
      {locked && <span role="img" aria-label={t`Locked account`} title={t`Approves followers manually`} className="absolute -bottom-px -right-[5px] grid h-6 w-6 place-items-center rounded-full border-2 border-bg bg-surface text-ink"><Icon name="lock" size={12} /></span>}
    </span>
  );
}

export function ProfileCounts({ counts }: { counts: { label: string; value: number | string }[] }) {
  if (!counts.length) return null;
  return (
    <div className="mt-3 flex flex-wrap gap-x-3.5 gap-y-1">
      {counts.map(({ label, value }) => (
        <span key={label} className="flex items-baseline gap-1.5">
          <span className="text-[15px] font-bold tabular-nums text-accent-ico">{typeof value === "number" ? value.toLocaleString(formatLocale()) : value}</span>
          <span className="font-mono text-[11px] uppercase tracking-[0.041em] text-ink">{label}</span>
        </span>
      ))}
    </div>
  );
}
