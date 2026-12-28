import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import type { Router } from "framework7/types";
import FollowTagButton from "../../components/FollowTagButton";
import PostCard from "../../components/PostCard";
import PostList from "../../components/PostList";
import Screen from "../../components/Screen";
import TagPosts from "../../components/TagPosts";
import Avatar from "../../components/ui/Avatar";
import Icon from "../../components/ui/Icon";
import Note from "../../components/ui/Note";
import { exploreLoads } from "../../lib/api/exploreLoads";
import type { TagActivity } from "../../lib/api/feed";
import { actorImageUrl, currentProfileName, useCurrentProfile } from "../../lib/api/profile";
import { useSignedInUserId } from "../../lib/api/session";
import { asTag } from "../../lib/hashtags";
import { go, goBackToOpener, openPost } from "../../lib/nav";
import { useKept } from "../../lib/useKept";
import { posts } from "../../mocks/posts";
import { peopleCount } from "../../lib/i18n/counts";
import { compact } from "../../lib/i18n/format";

/** A hashtag's own timeline, opened by a tap on it anywhere: its posts and those that say the same without the # (design: Hashtag feed). */
export default function TagPage({ f7route }: { f7route?: Router.Route }) {
  const name = (f7route?.query?.name ?? "").trim().replace(/^[#＃]/, "");
  const tag = asTag(name);
  const words = (f7route?.query?.words ?? "").trim().slice(0, 100) || name.slice(0, 100);
  const accountId = useSignedInUserId();
  return (
    <Screen ownHeader contentClassName="p-0 pb-[calc(84px+env(safe-area-inset-bottom))]">
      {!tag ? <><Header name={name || "Hashtag"}/><Note><Trans>This isn’t a hashtag.</Trans></Note></>
        : accountId === null ? <><Header name={name}/><SamplePosts tag={tag}/></>
        : <OpenTag key={`${accountId} ${tag} ${words}`} name={name} tag={tag} words={words}/>}
    </Screen>
  );
}

function Header({ name, tag, words, activity }: { name: string; tag?: string; words?: string; activity?: TagActivity | null }) {
  return (
    <header className="sticky top-0 z-20 flex items-center gap-2.5 bg-bg/90 px-3.5 pb-3 pt-[calc(env(safe-area-inset-top)+8px)] backdrop-blur">
      <button type="button" aria-label={t`Back`} onClick={() => goBackToOpener("/search/")} className="grid h-9.5 w-9.5 shrink-0 place-items-center rounded-full bg-chip"><Icon name="arrow-left" size={16}/></button>
      <div className="min-w-0 flex-1">
        <h1 className="flex min-w-0 items-center gap-[7px] text-[21px] font-bold leading-tight tracking-[-0.015em]"><Icon name="hash" size={16} className="shrink-0 text-ink2"/><span className="truncate">{name}</span></h1>
        {tag && <p className="mt-[3px] min-h-[18px] truncate text-[12.5px] leading-[18px] text-ink2">{activity && summary(activity)}</p>}
      </div>
      {words && <button type="button" aria-label={t`Watch in Clips`} onClick={() => go(`/clips/?${new URLSearchParams({ tag: name, words })}`)} className="grid h-9.5 w-9.5 shrink-0 place-items-center rounded-full bg-chip"><Icon name="play-circle" size={18}/></button>}
      {tag && <FollowTagButton tag={tag}/>}
    </header>
  );
}


/** Counted among the posts Paper has, so that it says what the list below holds. */
function summary({ posts: found, people, today, more }: TagActivity) {
  const least = more ? "+" : "";
  if (!found) return t`No posts this week`;
  return t`${compact.format(found)}${least} this week · ${peopleCount(people, `${compact.format(people)}${least}`)} · ${compact.format(today)}${least} today`;
}

function OpenTag({ name, tag, words }: { name: string; tag: string; words: string }) {
  const activity = useKept(exploreLoads.tagActivity(tag, words));
  const { profile, session } = useCurrentProfile();
  const me = session ? currentProfileName(profile, session) : "";
  return (
    <>
      <Header name={name} tag={tag} words={words} activity={activity.newer ?? activity.value}/>
      <button type="button" onClick={() => go(`/compose/?${new URLSearchParams({ tag: name })}`)} className="mb-2 flex min-h-[58px] w-full items-center gap-3 border-y border-rule px-5 py-3 text-left">
        <Avatar name={me} src={actorImageUrl(profile?.icon)} size={34}/>
        <span className="min-w-0 flex-1 truncate text-[15px] text-ink2"><Trans>Post to {name}…</Trans></span>
      </button>
      <TagPosts tag={tag} words={words}/>
    </>
  );
}

/** Signed out, Paper shows samples, as Home does. */
function SamplePosts({ tag }: { tag: string }) {
  const found = posts.filter((post) => post.text.toLocaleLowerCase().split(/[^\p{L}\p{M}\p{N}_]+/u).includes(tag));
  return found.length ? <PostList>{found.map((post) => <PostCard key={post.id} post={post} onOpen={() => openPost(post)}/>)}</PostList> : <Note><Trans>No posts found.</Trans></Note>;
}
