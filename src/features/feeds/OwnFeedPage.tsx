import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useState, type Ref } from "react";
import type { Router } from "framework7/types";
import Avatar from "../../components/ui/Avatar";
import Icon from "../../components/ui/Icon";
import Screen from "../../components/Screen";
import { personPath } from "../../lib/api/accounts";
import { deleteOwnFeed, editFeedPath, fetchOwnFeedPosts, ownFeedPosts, publishFeedPath, updateOwnFeed, useOwnFeeds, type OwnFeed } from "../../lib/api/ownFeeds";
import { actorImageUrl, currentProfileHandle, currentProfileName, useCurrentProfile } from "../../lib/api/profile";
import { useSignedInUserId } from "../../lib/api/session";
import { OwnFeedOnScreen } from "../../lib/feedFeedback";
import { entryLabel, peopleIn, type People } from "../../lib/feedPeople";
import { go, goBackToOpener } from "../../lib/nav";
import { lookData } from "../../lib/quickLook";
import { shareLink, webAddress } from "../../lib/share";
import { toast } from "../../lib/toast";
import { useKept } from "../../lib/useKept";
import { Header, SourcePosts, type FeedPostsHandle } from "./FeedPage";
import { Note } from "./FeedParts";
import { AskFirst, CantBeRead, FEED_ACTION as ACTION, FeedBanner, FeedTabs, OwnFeedPicture, RulesOrder, RulesSide, WhoSees } from "./OwnFeedParts";
import WholeHandle from "./WholeHandle";

/** The posts of a feed the account made, on its page and on Home. */
export function OwnFeedPosts({ feed, ref }: { feed: OwnFeed; ref?: Ref<FeedPostsHandle> }) {
  const loads = ownFeedPosts(feed);
  const unread = useKept(loads).value?.unread ?? [];
  const missing = feed.include.filter(({ value }) => unread.includes(value));
  return (
    <OwnFeedOnScreen value={feed}>
    {missing.length > 0 && <div className="flex flex-col gap-2 px-[18px] py-3">{missing.map((entry) => <CantBeRead key={entry.value} name={entryLabel(entry, new Map())}/>)}</div>}
    <SourcePosts key={loads.key} loads={loads} next={(cursor) => fetchOwnFeedPosts(feed, cursor)} timely={feed.order === "newest"} ref={ref} empty={(_, onRetry) => (
      <Note onRetry={onRetry}><Trans>Nothing matches yet. Posts show here as they come in.</Trans> <button type="button" onClick={() => go(editFeedPath(feed.id))} className="font-semibold text-accent"><Trans>Change what’s in it</Trans></button></Note>
    )}/>
    </OwnFeedOnScreen>
  );
}

/** One feed the account made, as only that account sees it. */
export default function OwnFeedPage({ f7route }: { f7route?: Router.Route }) {
  const id = f7route?.query?.id ?? "";
  const accountId = useSignedInUserId();
  const { feeds, people, problem, reload } = useOwnFeeds();
  const feed = feeds?.find((one) => one.id === id);
  return (
    <Screen ownHeader contentClassName="pb-[calc(68px+env(safe-area-inset-bottom))]">
      <Header title={t`Feeds`}/>
      {accountId === null ? <Note><Trans>Sign in to open feeds.</Trans></Note>
        : feed ? <OpenOwnFeed key={`${accountId} ${id}`} feed={feed} people={people}/>
        : problem ? <Note onRetry={reload}>{problem}</Note>
        : feeds ? <Note><Trans>This feed no longer exists.</Trans></Note>
        : <Note><Trans>Opening the feed…</Trans></Note>}
    </Screen>
  );
}

type Tab = "posts" | "people" | "rules";

function OpenOwnFeed({ feed, people }: { feed: OwnFeed; people: People }) {
  const [tab, setTab] = useState<Tab>("posts");
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState("");
  const { session, profile } = useCurrentProfile();
  const tabs: [Tab, string][] = [["posts", t`Posts`], ["people", t`People`], ["rules", t`What’s in it`]];
  const putOnHome = async (onHome: boolean) => {
    setSaving(true);
    setProblem("");
    try {
      await updateOwnFeed(feed.id, { onHome });
    } catch {
      setProblem(t`That couldn't be saved. Try again in a moment.`);
    } finally {
      setSaving(false);
    }
  };
  return (
    <FeedBanner src={feed.bannerUrl}>{(banner) => <>
      <section className={`relative flex flex-col gap-[11px] px-[18px] pb-4 ${banner ? "-mt-9" : "pt-5"}`}>
        <div className={banner ? "flex flex-col items-start gap-3" : "flex items-center gap-3.5"}>
          <OwnFeedPicture feed={feed} people={people} live className={`h-17 w-17 shrink-0 rounded-2xl ${banner ? "shadow-[0_0_0_3px_var(--bg)]" : ""}`}/>
          <div className="min-w-0 flex-1">
            <h1 className="break-words font-serif text-[25px] font-semibold leading-[1.12] tracking-[-0.3px]">{feed.name}</h1>
            <p className="mt-1.5"><WhoSees everyone={feed.publishedAs !== null}/></p>
          </div>
        </div>
        {feed.description && <p className="whitespace-pre-line break-words text-[15px] leading-[1.45]">{feed.description}</p>}
        {session && <div className="flex items-center gap-2.5">
          <Avatar name={currentProfileName(profile, session)} src={actorImageUrl(profile?.icon)} size={36}/>
          <span className="min-w-0"><span className="block text-[14px] text-ink2"><Trans>Created by <strong className="font-semibold text-ink">you</strong></Trans></span><WholeHandle handle={currentProfileHandle(profile, session)} className="block text-[13px] text-ink2"/></span>
        </div>}
        <div className="flex gap-[7px]">
          <button type="button" aria-pressed={feed.onHome} disabled={saving} onClick={() => void putOnHome(!feed.onHome)} className={ACTION}><Icon name={feed.onHome ? "check" : "plus"} size={15}/>{feed.onHome ? t`On Home` : t`Add to Home`}</button>
          <button type="button" onClick={() => go(editFeedPath(feed.id))} className={ACTION}><Icon name="pencil-simple-line" size={15}/><Trans>Edit</Trans></button>
          {feed.publishedAs ? <button type="button" onClick={() => void shareLink(webAddress(feed.publishedAs!), feed.name)} className={ACTION}><Icon name="share-network" size={15}/><Trans>Share</Trans></button>
            : <button type="button" onClick={() => go(publishFeedPath(feed.id))} className={ACTION}><Icon name="globe-simple" size={15}/><Trans>Publish</Trans></button>}
        </div>
        {problem && <p role="alert" className="text-[13px] text-danger">{problem}</p>}
        <FeedTabs tabs={tabs} tab={tab} onTab={setTab}/>
      </section>
      {tab === "posts" ? <OwnFeedPosts feed={feed}/> : tab === "people" ? <PeopleIn feed={feed} people={people}/> : <Rules feed={feed} people={people}/>}
    </>}</FeedBanner>
  );
}

function PeopleIn({ feed, people }: { feed: OwnFeed; people: People }) {
  const { value, error, retry } = useKept(ownFeedPosts(feed));
  const found = peopleIn(feed.include, people, value?.posts ?? []);
  return (
    <section>
      <p className="px-[18px] pb-2 text-[13.5px] leading-relaxed text-ink2"><Trans>People you put in it, and people with posts in it lately.</Trans></p>
      <div className="divide-y divide-rule border-y border-rule empty:hidden">
        {found.map(({ id, name, handle, avatarUrl }) => (
          <button key={id} type="button" onClick={() => go(personPath(id))} data-look={lookData({ kind: "person", id })} className="flex min-h-16 w-full items-center gap-3 px-[18px] py-2.5 text-left">
            <Avatar name={name} src={avatarUrl ?? undefined} size={42}/>
            <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-semibold">{name}</span>{handle && <WholeHandle handle={`@${handle.replace(/^@/, "")}`} className="block text-[13px] text-ink2"/>}</span>
          </button>
        ))}
      </div>
      {error ? <Note onRetry={retry}>{error}</Note> : !value ? <Note><Trans>Loading…</Trans></Note> : !found.length && <Note><Trans>Nobody yet.</Trans></Note>}
    </section>
  );
}

function Rules({ feed, people }: { feed: OwnFeed; people: People }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const remove = async () => {
    setBusy(true);
    try {
      await deleteOwnFeed(feed.id);
      toast(t`${feed.name} is deleted`);
      goBackToOpener("/feeds/");
    } catch {
      setBusy(false);
      setAsking(false);
      toast(t`The feed wasn’t deleted. Try again in a moment.`);
    }
  };
  return (
    <div className="flex flex-col gap-6 px-[18px] pb-6">
      <RulesSide rules={feed} side="include" people={people}/>
      <RulesSide rules={feed} side="exclude" people={people}/>
      {feed.publishedAs && <p className="-mt-3 text-[14px] leading-[1.45] text-ink2"><Trans>Only you see what is kept out.</Trans></p>}
      <RulesOrder order={feed.order}/>
      <button type="button" onClick={() => setAsking(true)} className="flex min-h-11 items-center gap-2 self-start text-[15px] font-semibold text-danger"><Icon name="trash" size={17}/><Trans>Delete this feed</Trans></button>
      {asking && <AskFirst title={t`Delete ${feed.name}?`} detail={feed.publishedAs ? t`It goes from your Pod, and everyone who follows it loses it. The posts in it stay where they are.` : t`It goes from your Pod and from Home. The posts in it stay where they are.`} stay={t`Keep it`} leave={busy ? t`Deleting…` : t`Delete feed`} busy={busy} onStay={() => { if (!busy) setAsking(false); }} onLeave={() => void remove()}/>}
    </div>
  );
}
