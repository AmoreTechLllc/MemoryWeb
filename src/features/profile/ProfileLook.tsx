import { Translation } from "../../components/PostBody";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useEffect, useState } from "react";
import FollowButton from "../../components/FollowButton";
import PostCard from "../../components/PostCard";
import PostList from "../../components/PostList";
import PostText from "../../components/PostText";
import ProfileLinks from "../../components/ProfileLinks";
import Avatar from "../../components/ui/Avatar";
import Icon from "../../components/ui/Icon";
import Note from "../../components/ui/Note";
import { followAccount, unfollowAccount, type AccountProfile } from "../../lib/api/accounts";
import { markFeedsStale } from "../../lib/api/feed";
import { useFollowState } from "../../lib/api/follows";
import { useKeywordFiltersVersion } from "../../lib/api/keywordFilterSync";
import { fetchModeratedAccounts, moderationEntries } from "../../lib/api/moderation";
import { profileLoads } from "../../lib/api/profileLoads";
import { useSignedInUserId } from "../../lib/api/session";
import { cssImage } from "../../lib/cssImage";
import { dropsPost } from "../../lib/keywordFilters";
import { formatLocale } from "../../lib/i18n/format";
import { openPost } from "../../lib/nav";
import { toast } from "../../lib/toast";
import { useKept } from "../../lib/useKept";

const MOST_POSTS = 5;

/** Who someone is, at a glance: picture, name, bio, counts, the follow button and their latest posts. */
export default function ProfileLook({ id }: { id: string }) {
  const session = useSignedInUserId();
  return session === null ? <Said>{t`Sign in to see this profile.`}</Said> : <Found key={session} id={id} />;
}

function Said({ children }: { children: string }) {
  return <p role="status" className="px-5 py-10 text-center text-[14px] text-ink2">{children}</p>;
}

function Found({ id }: { id: string }) {
  const { value: profile, error, retry } = useKept(profileLoads.account(id));
  // Undefined until the Pod's blocks are read; when they can't be, the profile page shows the posts too.
  const [blocked, setBlocked] = useState<boolean>();
  useEffect(() => {
    if (!profile) return;
    let left = false;
    fetchModeratedAccounts()
      .then(({ blocks }) => { if (!left) setBlocked(moderationEntries(blocks, profile).length > 0); })
      .catch(() => { if (!left) setBlocked(false); });
    return () => { left = true; };
  }, [profile]);

  if (error) return <div className="px-5 py-6"><Note onRetry={retry}><Trans>This profile couldn’t be loaded.</Trans></Note></div>;
  if (!profile) return <Said>{t`Loading profile…`}</Said>;
  return <Profile profile={profile} blocked={blocked} />;
}

function Profile({ profile, blocked }: { profile: AccountProfile; blocked?: boolean }) {
  const [busy, setBusy] = useState(false);
  const state = useFollowState(profile);
  const name = profile.name || profile.handle;
  const toggleFollow = async () => {
    setBusy(true);
    const undo = state.following || state.requested;
    try {
      await (undo ? unfollowAccount : followAccount)(profile.id, [profile.uri, profile.did]);
      markFeedsStale();
    } catch {
      toast(undo ? t`Couldn’t unfollow. Try again.` : t`Couldn’t follow. Try again.`);
    } finally {
      setBusy(false);
    }
  };
  const counts = [
    { value: profile.counts.posts, label: t`posts` },
    { value: profile.counts.followers, label: t`followers` },
    { value: profile.counts.following, label: t`following` },
  ].filter((item) => item.value !== null);

  return (
    <>
      <section className="px-5 pt-4">
        {profile.bannerUrl && <div className="mb-3 h-24 rounded-2xl bg-chip bg-cover bg-center" style={{ backgroundImage: cssImage(profile.bannerUrl) }} />}
        <div className="flex items-center gap-3">
          <Avatar name={name} src={profile.avatarUrl ?? undefined} size={56} />
          <div className="min-w-0 flex-1">
            <h2 className="flex items-center gap-1.5 font-serif text-[21px] font-semibold leading-[1.15] tracking-[-0.015em]">
              <span className="min-w-0 truncate">{name}</span>
              {profile.verifiedBy && <span role="img" aria-label={t`Verified account`} className="flex-none text-accent-ico"><Icon name="seal-check" size={16} filled /></span>}
              {profile.locked && <span aria-label={t`Locked account`} className="flex-none text-ink2"><Icon name="lock" size={14} /></span>}
            </h2>
            <p className="mt-0.5 truncate font-mono text-[11px] tracking-[0.023em] text-accent-ico">{profile.handle}</p>
          </div>
          {!profile.isSelf && blocked === false && <FollowButton name={name} state={state} busy={busy} onPress={() => void toggleFollow()} />}
        </div>
        {counts.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-x-[22px] gap-y-1">
            {counts.map(({ label, value }) => (
              <span key={label}>
                <span className="text-[15px] font-bold tabular-nums text-accent-ico">{value!.toLocaleString(formatLocale())}</span>
                <span className="ml-1.5 font-mono text-[11px] uppercase tracking-[0.045em] text-ink2">{label}</span>
              </span>
            ))}
          </div>
        )}
        {state.requested && !state.following && <p className="mt-2 text-[13px] font-semibold text-amber-600"><Trans>Request sent. They approve followers by hand.</Trans></p>}
        {profile.bio && <p className="mt-3 whitespace-pre-line font-serif text-[16px] leading-[1.48] text-ink/90 [overflow-wrap:anywhere]"><PostText text={profile.bio} /></p>}
        {profile.bio && <Translation text={profile.bio} brief inset="mx-0" className="font-serif text-[16px] leading-[1.48] text-ink/90 [overflow-wrap:anywhere]" />}
        <ProfileLinks accountId={profile.id} links={profile.links ?? []} facts={profile.facts ?? []} joinedAt={profile.joinedAt ?? null} />
      </section>
      {blocked ? <Said>{t`You blocked this account.`}</Said>
        : profile.locked && !state.following && !profile.isSelf ? <Said>{t`Only approved followers see their posts.`}</Said>
          : blocked === undefined ? <Said>{t`Loading posts…`}</Said> : <LatestPosts profile={profile} />}
    </>
  );
}

function LatestPosts({ profile }: { profile: AccountProfile }) {
  const { value, error, retry } = useKept(profileLoads.posts(profile));
  useKeywordFiltersVersion();
  if (error) return <div className="px-5 py-6"><Note onRetry={retry}><Trans>Their posts couldn’t be loaded.</Trans></Note></div>;
  if (!value) return <Said>{t`Loading posts…`}</Said>;
  const posts = value.posts.filter((post) => !dropsPost(post, "Profiles")).slice(0, MOST_POSTS);
  if (!posts.length) return <Said>{value.unread ? t`Their posts couldn’t be loaded. Try again in a moment.` : t`No posts yet.`}</Said>;
  return (
    <div className="pt-5">
      <h3 className="px-5 pb-2.5 font-mono text-[11px] uppercase tracking-[0.05em] text-ink2"><Trans>Latest posts</Trans></h3>
      <PostList flat>
        {posts.map((post) => <PostCard key={post.id} post={post} filterContext="Profiles" onOpen={() => openPost(post)} />)}
      </PostList>
    </div>
  );
}
