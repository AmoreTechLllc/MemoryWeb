import { setHashtagFollowed, useFollowedHashtags } from "../lib/api/followedHashtags";

/** Follows or unfollows a hashtag (given without its #): its posts then show in For You (design: Explore Screen, followPill). */
export default function FollowTagButton({ tag, small = false }: { tag: string; small?: boolean }) {
  const { follows, known } = useFollowedHashtags();
  const following = follows(tag);
  return (
    <button
      type="button"
      aria-pressed={following}
      aria-label={`Follow #${tag}`}
      disabled={!known}
      onClick={() => void setHashtagFollowed(tag, !following)}
      className={`shrink-0 rounded-full border font-mono text-[11px] font-semibold uppercase tracking-[0.041em] ${small ? "px-[13px] py-1.5" : "min-h-[34px] px-4"} ${known ? "" : "invisible"} ${following ? "border-rule bg-transparent text-ink2" : "border-transparent bg-accent text-[#fffefb]"}`}
    >
      {following ? "Following" : "Follow"}
    </button>
  );
}
