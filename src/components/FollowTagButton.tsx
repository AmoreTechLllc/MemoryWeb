import { t } from "@lingui/core/macro";
import { setHashtagFollowed, useFollowedHashtags } from "../lib/api/followedHashtags";
import Icon from "./ui/Icon";

/**
 * Follows or unfollows a hashtag (given without its #): its posts then show in For You. The round button Paper has for accounts, green
 * once followed, with the plus and check it has for feeds, because a hashtag isn't a person.
 */
export default function FollowTagButton({ tag }: { tag: string }) {
  const { follows, known } = useFollowedHashtags();
  const following = follows(tag);
  return (
    <button
      type="button"
      aria-pressed={following}
      aria-label={t`Follow #${tag}`}
      disabled={!known}
      onClick={() => void setHashtagFollowed(tag, !following)}
      className={`grid h-9.5 w-9.5 shrink-0 place-items-center rounded-full border transition-colors ${known ? "" : "invisible"} ${following ? "border-[#43815f]/30 bg-[#43815f]/10 text-[#43815f] dark:border-[#6cc78c]/40 dark:bg-[#6cc78c]/15 dark:text-[#6cc78c]" : "border-rule bg-surface text-ink"}`}
    >
      <Icon name={following ? "check" : "plus"} size={16}/>
    </button>
  );
}
