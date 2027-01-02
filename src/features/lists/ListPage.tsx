import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useState, type Ref } from "react";
import type { Router } from "framework7/types";
import Avatar from "../../components/ui/Avatar";
import Icon from "../../components/ui/Icon";
import Screen from "../../components/Screen";
import { personPath } from "../../lib/api/accounts";
import { changeListPeople, deleteList, fetchList, fetchListPosts, listPosts, listView, useOwnLists, type ListPerson, type ListView, type OwnList } from "../../lib/api/lists";
import { newFeedWithListPath } from "../../lib/api/ownFeeds";
import { useSignedInUserId } from "../../lib/api/session";
import { memberCount } from "../../lib/i18n/counts";
import { number } from "../../lib/i18n/format";
import { isAtList, isListUri } from "../../lib/listUri";
import { go, goBackToOpener } from "../../lib/nav";
import { lookData } from "../../lib/quickLook";
import { shareLink, webAddress } from "../../lib/share";
import { toast } from "../../lib/toast";
import { useKept } from "../../lib/useKept";
import { usePinnedFeeds } from "../../lib/usePinnedFeeds";
import { Header, SourcePosts, type FeedPostsHandle } from "../feeds/FeedPage";
import { Note } from "../feeds/FeedParts";
import { AskFirst, FEED_ACTION as ACTION, FeedTabs, WhoSees } from "../feeds/OwnFeedParts";
import WholeHandle from "../feeds/WholeHandle";
import { ListMenu, ListPicture, ListSheet, PeopleToAdd, PersonText, type MenuItem } from "./ListParts";
import { whyNot } from "./listHelpers";

/** What the people on a list post, on its page and on Home. */
export function ListPosts({ uri, ref }: { uri: string; ref?: Ref<FeedPostsHandle> }) {
  const loads = listPosts(uri);
  return <SourcePosts key={loads.key} loads={loads} next={(cursor) => fetchListPosts(uri, cursor)} ref={ref} empty={(_, onRetry) => <Note onRetry={onRetry}><Trans>No posts yet. What the people on this list post shows here.</Trans></Note>}/>;
}

/** One list: who made it, following it, what the people on it post, and who they are. */
export default function ListPage({ f7route }: { f7route?: Router.Route }) {
  const uri = f7route?.query?.uri ?? "";
  const accountId = useSignedInUserId();
  return (
    <Screen ownHeader contentClassName="pb-[calc(68px+env(safe-area-inset-bottom))]">
      {isListUri(uri) && accountId !== null ? <OpenList key={`${accountId} ${uri}`} uri={uri} first={f7route?.query?.tab === "people" ? "people" : "posts"}/>
        : <><Header title={t`List`} back="/lists/"/><Note>{accountId === null ? <Trans>Sign in to open lists.</Trans> : <Trans>This isn’t the address of a list.</Trans>}</Note></>}
    </Screen>
  );
}

type Tab = "posts" | "people";

function OpenList({ uri, first }: { uri: string; first: Tab }) {
  const { value, error, retry } = useKept(listView(uri));
  const { lists } = useOwnLists();
  const list = value?.list;
  // The account's own copy is the newest one: it is what a change answers with.
  if (list) return <List list={list} own={lists?.find((one) => one.uri === list.uri) ?? null} first={first} uri={uri}/>;
  return <><Header title={t`List`} back="/lists/"/>{error ? <Note onRetry={retry}>{error}</Note> : value ? <Note><Trans>This list no longer exists, or only its maker can see it.</Trans></Note> : <Note><Trans>Opening the list…</Trans></Note>}</>;
}

function List({ list, own, first, uri }: { list: ListView; own: OwnList | null; first: Tab; uri: string }) {
  const { name, description, isPublic, atprotoUri } = own ?? list;
  const members = own?.memberCount ?? list.members;
  const [tab, setTab] = useState<Tab>(first);
  const [open, setOpen] = useState<"menu" | "edit" | "delete" | null>(null);
  const [deleting, setDeleting] = useState(false);
  const { followed: feeds, pinned, pending, error, follow, pin } = usePinnedFeeds();
  // Followed by the address it has on ATProto, so that other apps know it too.
  const followed = atprotoUri !== null && feeds.includes(atprotoUri);
  const onHome = atprotoUri !== null && pinned.includes(atprotoUri);
  const saving = atprotoUri !== null && pending.includes(atprotoUri);
  const { creator } = list;
  const mine = own !== null || list.isMine;
  const share = () => void shareLink(webAddress(atprotoUri ?? list.uri), name);
  const makeFeed = () => go(newFeedWithListPath({ uri: list.uri, name }));

  const remove = async () => {
    if (!own) return;
    setDeleting(true);
    try {
      await deleteList(own);
      // A list that is gone would leave a tab without posts on Home.
      if (followed && atprotoUri) void follow(atprotoUri, false);
      toast(t`${name} is deleted`);
      goBackToOpener("/lists/");
    } catch (problem) {
      setDeleting(false);
      setOpen(null);
      toast(whyNot(problem));
    }
  };
  // Report goes last on a list of someone else's.
  const items: MenuItem[] = [
    { icon: "plus", label: t`Make a feed with it`, tap: makeFeed },
    ...(atprotoUri ? [{ icon: "share-network", label: t`Share`, tap: share }] : []),
    ...(own ? [
      { icon: "pencil-simple-line", label: t`Edit list`, tap: () => setOpen("edit") },
      { icon: "trash", label: t`Delete list`, danger: true, tap: () => setOpen("delete") },
    ] : []),
  ];
  const homeButton = <button type="button" aria-pressed={onHome} disabled={saving} onClick={() => void (mine && onHome ? follow(atprotoUri!, false) : pin(atprotoUri!, !onHome))} className={ACTION}><Icon name={onHome ? "check" : "plus"} size={15}/>{onHome ? t`On Home` : t`Add to Home`}</button>;
  return (
    <>
      <Header title={name} back="/lists/" action={<button type="button" aria-label={t`More`} aria-haspopup="menu" aria-expanded={open === "menu"} onClick={() => setOpen("menu")} className="-my-1.5 grid h-11 w-11 place-items-center rounded-full"><Icon name="dots-three" size={22}/></button>}/>
      <section className="flex flex-col gap-[11px] px-[18px] pb-4 pt-5">
        <div className="flex items-center gap-3.5">
          <ListPicture avatarUrl={list.avatarUrl} people={own?.people ?? list.people} className="h-17 w-17 shrink-0 rounded-2xl" iconSize={28}/>
          <div className="min-w-0 flex-1">
            <h1 className="break-words font-serif text-[25px] font-semibold leading-[1.12] tracking-[-0.3px]">{name}</h1>
            <p className="mt-1.5 text-[14px] text-ink2">{mine ? <WhoSees everyone={isPublic}/> : memberCount(members)}</p>
          </div>
        </div>
        {description && <p className="whitespace-pre-line break-words text-[15px] leading-[1.45]">{description}</p>}
        <button type="button" onClick={() => go(personPath(creator.id))} data-look={lookData({ kind: "person", id: creator.id })} className="flex min-h-11 min-w-0 items-center gap-2.5 text-left">
          <Avatar name={creator.name} src={creator.avatarUrl ?? undefined} size={36}/>
          <span className="min-w-0 flex-1"><span className="block text-[14px] text-ink2 [overflow-wrap:anywhere]">{mine ? <Trans>Created by <strong className="font-semibold text-ink">you</strong></Trans> : <Trans>Created by <strong className="font-semibold text-ink">{creator.name}</strong></Trans>}</span>{creator.handle && creator.handle !== creator.name && <WholeHandle handle={`@${creator.handle}`} className="block text-[13px] text-ink2"/>}</span>
        </button>
        <div className="flex gap-[7px]">
          {!mine && atprotoUri && <button type="button" aria-pressed={followed} disabled={saving} onClick={() => void follow(atprotoUri, !followed)} className={`${ACTION} ${followed ? "" : "border-transparent! bg-accent! text-white"}`}>{followed ? t`Following` : t`Follow list`}</button>}
          {atprotoUri && (mine || followed) ? homeButton : null}
          {own && <button type="button" onClick={() => setOpen("edit")} className={ACTION}><Icon name="pencil-simple-line" size={15}/><Trans>Edit</Trans></button>}
          {!atprotoUri || (!mine && !followed) ? <button type="button" onClick={makeFeed} className={ACTION}><Icon name="plus" size={15}/><Trans>Make a feed</Trans></button>
            : <button type="button" onClick={share} className={ACTION}><Icon name="share-network" size={15}/><Trans>Share</Trans></button>}
        </div>
        {error && <p role="alert" className="text-[13px] text-danger">{error}</p>}
        {list.isMine && !own && isAtList(list.uri) && <p className="text-[14px] leading-[1.45] text-ink2"><Trans>You made this list in another app, so it is changed there.</Trans></p>}
        {own?.isPublic && members < 5 && <p className="text-[14px] leading-[1.45] text-ink2"><Trans>It comes up in searches once 5 people are on it. Until then, share it by its link.</Trans></p>}
        <FeedTabs tabs={[["posts", t`Posts`], ["people", `${t`People`} ${number(members)}`]]} tab={tab} onTab={setTab}/>
      </section>
      {tab === "posts" ? <ListPosts uri={list.uri}/> : <PeopleTab uri={uri} own={own}/>}
      {open === "menu" && <ListMenu items={items} onClose={() => setOpen(null)}/>}
      {open === "edit" && own && <ListSheet list={own} onClose={() => setOpen(null)} onDone={() => setOpen(null)}/>}
      {open === "delete" && <AskFirst title={t`Delete ${name}?`} detail={isPublic ? t`It goes from your Pod and from ATProto, and everyone who follows it loses it. Feeds with it in them lose its people.` : t`It goes from your Pod. Feeds with it in them lose its people.`} stay={t`Keep it`} leave={deleting ? t`Deleting…` : t`Delete list`} busy={deleting} onStay={() => { if (!deleting) setOpen(null); }} onLeave={() => void remove()}/>}
    </>
  );
}

/** Who is on it, asked for again when that changed since: a change drops what was kept. */
function PeopleTab({ uri, own }: { uri: string; own: OwnList | null }) {
  const { value, error, retry } = useKept(listView(uri));
  if (value?.list) return <People list={value.list} own={own}/>;
  return error ? <Note onRetry={retry}>{error}</Note> : value ? <Note><Trans>This list no longer exists, or only its maker can see it.</Trans></Note> : <Note><Trans>Opening the list…</Trans></Note>;
}

function People({ list, own }: { list: ListView; own: OwnList | null }) {
  const [shown, setShown] = useState<{ people: ListPerson[]; next: number | null }>({ people: list.people, next: list.next });
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set());
  const [problem, setProblem] = useState("");
  const [removed, setRemoved] = useState<ListPerson | null>(null);
  const [more, setMore] = useState<"idle" | "busy" | "failed">("idle");
  const on = new Set(shown.people.map(({ id }) => id));

  const change = async (person: ListPerson, add: boolean) => {
    // Where the next page starts depends on who is on the list, so taking someone off waits for it.
    if (!own || busy.has(person.id) || (!add && more === "busy")) return;
    setBusy((now) => new Set(now).add(person.id));
    setProblem("");
    try {
      await changeListPeople(own.id, add ? { add: [person] } : { remove: [person] });
      setShown(({ people, next }) => {
        const rest = people.filter(({ id }) => id !== person.id);
        // What follows moves up by one when someone before it goes.
        return { people: add ? [person, ...rest] : rest, next: next === null || add ? next : Math.max(0, next - 1) };
      });
      setRemoved(add ? null : person);
    } catch (error) {
      setProblem(whyNot(error));
    } finally {
      setBusy((now) => new Set([...now].filter((id) => id !== person.id)));
    }
  };
  const loadMore = async () => {
    if (shown.next === null || more === "busy" || busy.size) return;
    setMore("busy");
    try {
      const page = await fetchList(list.uri, shown.next);
      setShown(({ people }) => {
        const known = new Set(people.map(({ id }) => id));
        return { people: [...people, ...(page?.people ?? []).filter(({ id }) => !known.has(id))], next: page?.next ?? null };
      });
      setMore("idle");
    } catch {
      setMore("failed");
    }
  };
  return (
    <section>
      {own && <div className="px-[18px] pb-4"><PeopleToAdd has={(id) => on.has(id)} busy={busy} onAdd={(person) => void change(person, true)}/></div>}
      <p role="alert" className="px-[18px] pb-3 text-[14px] text-danger empty:hidden">{problem}</p>
      {removed && <p role="status" className="px-[18px] pb-2 text-[14px] text-follow">{t`${removed.name} is off the list.`}<button type="button" onClick={() => void change(removed, true)} className="-my-3 ml-1 min-h-11 px-2 font-semibold text-accent"><Trans>Undo</Trans></button></p>}
      <ul className="divide-y divide-rule border-y border-rule empty:hidden">
        {shown.people.map((person) => (
          <li key={person.id} className="flex items-center gap-2 pr-[18px]">
            <button type="button" onClick={() => go(personPath(person.id))} data-look={lookData({ kind: "person", id: person.id })} className="flex min-h-16 min-w-0 flex-1 items-center gap-3 py-2.5 pl-[18px] text-left"><Avatar name={person.name} src={person.avatarUrl ?? undefined} size={42}/><PersonText person={person}/></button>
            {own && <button type="button" aria-label={t`Take ${person.name} off the list`} disabled={busy.has(person.id) || more === "busy"} onClick={() => void change(person, false)} className="min-h-11 shrink-0 rounded-full border border-rule bg-surface px-3.5 text-[13px] font-semibold disabled:opacity-60"><Trans>Remove</Trans></button>}
          </li>
        ))}
      </ul>
      {!shown.people.length && <Note>{own ? <Trans>Nobody yet. Search above to add the first person.</Trans> : <Trans>Nobody yet.</Trans>}</Note>}
      {shown.next !== null && <div className="py-4 text-center"><button type="button" disabled={more === "busy" || busy.size > 0} onClick={() => void loadMore()} className="min-h-11 px-4 text-[14px] font-semibold text-accent disabled:opacity-60">{more === "busy" ? t`Loading…` : more === "failed" ? t`Didn’t load. Try again` : t`Show more`}</button></div>}
    </section>
  );
}
