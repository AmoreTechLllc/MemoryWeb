import { Trans } from "@lingui/react/macro";
import type { DeviceAccount } from "../lib/deviceAccounts";
import Avatar from "./ui/Avatar";

/** Another account signed in on this device: a tap shows it. */
export default function AccountRow({ account, disabled, onPick, className = "" }: {
  account: DeviceAccount;
  disabled?: boolean;
  onPick: () => void;
  className?: string;
}) {
  return (
    <button type="button" disabled={disabled} onClick={onPick} className={`flex min-h-[52px] w-full items-center gap-3 text-left disabled:opacity-50 ${className}`}>
      <Avatar name={account.name} src={account.avatar} size={34} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] font-medium text-ink">{account.name}</span>
        <span className="block truncate font-mono text-[11px] tracking-[0.02em] text-ink2">
          {account.ended ? <Trans>Signed out. Tap to sign in again.</Trans> : account.handle}
        </span>
      </span>
    </button>
  );
}
