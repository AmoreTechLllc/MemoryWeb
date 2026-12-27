import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useState } from "react";
import FollowButton from "../../components/FollowButton";
import Avatar from "../../components/ui/Avatar";
import { personPath } from "../../lib/api/accounts";
import type { ExplorePerson } from "../../lib/api/explore";
import { markFeedsStale } from "../../lib/api/feed";
import { useFollowState } from "../../lib/api/follows";
import { toggleFollow } from "../../lib/api/pageAuthors";
import { go } from "../../lib/nav";
import { lookData } from "../../lib/quickLook";

type Account = Pick<ExplorePerson, "id" | "name" | "handle" | "avatarUrl" | "group"> & { following: boolean; requested?: boolean };

/** A person or a group with a line about them, and the button to follow or join. `follows` false while it isn't known whether the account follows them. */
export default function AccountRow({ account, line, follows = true, tile = false }: { account: Account; line?: string | null; follows?: boolean; tile?: boolean }) {
  const state = useFollowState({ id: account.id, following: account.following, requested: account.requested ?? false });
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const name = account.name || account.handle || account.id;
  const handle = account.handle && (account.handle.startsWith("@") ? account.handle : `@${account.handle}`);
  const press = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await toggleFollow({ id: account.id }, state);
      markFeedsStale();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  const joined = state.following || state.requested;
  return (
    <div className={`flex items-center gap-3 ${tile ? "rounded-[18px] bg-surface p-2.5 pr-3" : "min-h-[62px] border-t border-hair px-3.5 py-2 first:border-0"}`}>
      <button type="button" onClick={() => go(personPath(account.id))} data-look={lookData({ kind: "person", id: account.id })} className="flex min-w-0 flex-1 items-center gap-3 text-left">
        <span className={`flex-none overflow-hidden ${account.group ? "rounded-[12px] [&>*]:!rounded-[12px]" : "rounded-full"}`}><Avatar name={name} src={account.avatarUrl ?? undefined} size={42}/></span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14.5px] font-bold">{name}</span>
          {handle && <span className="block truncate font-mono text-[11px] text-accent">{handle}</span>}
          {failed
            ? <span role="alert" className="block text-[12.5px] text-danger"><Trans>That didn’t go through. Try again.</Trans></span>
            : line && <span className="block truncate text-[12.5px] text-ink2">{line}</span>}
        </span>
      </button>
      {follows && (account.group
        ? <button type="button" aria-label={state.requested ? t`Cancel request to join ${name}` : state.following ? t`Leave ${name}` : t`Join ${name}`} aria-pressed={joined} disabled={busy} onClick={() => void press()} className={`min-h-[34px] flex-none rounded-full border px-3.5 text-[13px] font-semibold disabled:opacity-60 ${joined ? "border-rule bg-surface text-ink2" : "border-ink bg-ink text-bg"}`}>{state.requested ? t`Requested` : state.following ? t`Joined` : t`Join`}</button>
        : <FollowButton name={name} state={state} busy={busy} onPress={() => void press()}/>)}
    </div>
  );
}
