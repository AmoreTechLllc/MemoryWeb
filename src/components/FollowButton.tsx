import { t } from "@lingui/core/macro";
import type { FollowState } from "../lib/api/follows";
import Icon from "./ui/Icon";

/** The round follow button for a person: its icon and color say how things stand. `back`: they are known to follow the account. */
export default function FollowButton({ name, state, back = false, busy, onPress }: { name: string; state: FollowState; back?: boolean; busy?: boolean; onPress: () => void }) {
  const label = state.requested ? t`Cancel follow request to` : state.following ? t`Unfollow` : back ? t`Follow back` : t`Follow`;
  return (
    <button type="button" aria-label={`${label} ${name}`} aria-pressed={state.following || state.requested} disabled={busy} onClick={(event) => { event.stopPropagation(); onPress(); }}
      className={`grid h-9.5 w-9.5 flex-none place-items-center rounded-full border transition-colors disabled:opacity-60 ${state.requested ? "border-current bg-amber-600/15 text-amber-700 dark:text-amber-400" : state.following ? "border-[#43815f]/30 bg-[#43815f]/10 text-[#43815f] dark:border-[#6cc78c]/40 dark:bg-[#6cc78c]/15 dark:text-[#6cc78c]" : "border-rule bg-surface text-ink"}`}>
      <Icon name={state.requested ? "hourglass" : !state.following ? "user-plus" : back ? "users" : "user-check"} size={16} filled={state.following && back} />
    </button>
  );
}
