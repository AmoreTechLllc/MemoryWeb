import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useState, type ReactNode } from "react";
import PageHeader from "../../components/Pageheader";
import Screen from "../../components/Screen";
import Icon from "../../components/ui/Icon";
import { searchLists, useOwnLists, type ListView } from "../../lib/api/lists";
import { findSources } from "../../lib/api/ownFeeds";
import { useSignedInUserId } from "../../lib/api/session";
import { memberCount } from "../../lib/i18n/counts";
import { isAtList, isListUri, listPath } from "../../lib/listUri";
import { go } from "../../lib/nav";
import { useListsNamed } from "../../lib/useListsNamed";
import { useKept, useLoaded } from "../../lib/useKept";
import { usePinnedFeeds } from "../../lib/usePinnedFeeds";
import { Note } from "../feeds/FeedParts";
import { ListPicture, ListRow, ListSheet, SearchField } from "./ListParts";
import { useSettled } from "./listHelpers";

const PICTURE = "h-12 w-12 shrink-0 rounded-xl";
const Rows = ({ children }: { children: ReactNode }) => <ul className="flex flex-col divide-y divide-rule border-y border-rule">{children}</ul>;
const Dot = () => <span aria-hidden="true">·</span>;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="mb-7"><h2 className="px-4 pb-2.5 font-serif text-[20px] font-semibold tracking-tight">{title}</h2>{children}</section>;
}

/** The account's lists of people, those it follows, and finding public ones by name. */
export default function ListsPage() {
  const accountId = useSignedInUserId();
  return (
    <Screen ownHeader contentClassName="pb-[calc(68px+env(safe-area-inset-bottom))]">
      <PageHeader title={t`Lists`}/>
      {accountId === null ? <Note><Trans>Sign in to make lists and follow them.</Trans></Note> : <Lists key={accountId}/>}
    </Screen>
  );
}

function Lists() {
  const [making, setMaking] = useState(false);
  const [typed, setTyped] = useState("");
  const query = typed.trim().replace(/\s+/g, " ");
  const settled = useSettled(query);
  return (
    <>
      <div className="flex items-start justify-between gap-3 px-4 pb-4 pt-5">
        <div className="min-w-0"><h1 className="font-serif text-[28px] font-semibold tracking-tight"><Trans>Your lists</Trans></h1><p className="mt-1 text-[14px] leading-[1.45] text-ink2"><Trans>Put people together, from the fediverse and ATProto, and read just their posts.</Trans></p></div>
        <button type="button" onClick={() => setMaking(true)} className="mt-0.5 flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-ink px-4 text-[14px] font-semibold text-bg"><Icon name="plus" size={16}/><Trans>New list</Trans></button>
      </div>
      <div className="px-4 pb-6"><SearchField value={typed} onChange={setTyped} label={t`Search public lists`}/></div>
      {!query ? <Kept/>
        : [...query].length < 2 ? <Note><Trans>Type at least two characters.</Trans></Note>
        : settled !== query ? <Note><Trans>Searching lists…</Trans></Note>
        : <Results key={query} query={query}/>}
      {making && <ListSheet list={null} onClose={() => setMaking(false)} onDone={({ uri }) => { setMaking(false); go(listPath(uri, "people")); }}/>}
    </>
  );
}

function Kept() {
  const { lists, problem, reload } = useOwnLists();
  // Those the account made in another app have their own place on ATProto, and are changed there.
  const elsewhere = useKept({ key: "lists-elsewhere", load: () => findSources("list", "") }).value?.filter(({ value }) => isAtList(value) && !lists?.some(({ uri, atprotoUri }) => uri === value || atprotoUri === value)) ?? [];
  const { followed, loaded, unread, reload: reloadFollowed } = usePinnedFeeds();
  const own = new Set([...(lists ?? []).map(({ atprotoUri }) => atprotoUri), ...elsewhere.map(({ value }) => value)]);
  const following = followed.filter((uri) => isAtList(uri) && !own.has(uri));
  const { lists: named, value, error, retry } = useListsNamed(following);
  return (
    <>
      <div className="mb-7">
        {problem ? <Note onRetry={reload}>{problem}</Note>
          : !lists ? <Note><Trans>Loading your lists…</Trans></Note>
          : !lists.length && !elsewhere.length ? <Note><Trans>You haven’t made a list yet. Start one with New list, or from the ⋯ menu of a post or profile.</Trans></Note>
          : lists.length > 0 && <Rows>{lists.map(({ uri, name, description, isPublic, memberCount: members, people }) => (
            <ListRow key={uri} uri={uri} name={name} description={description} picture={<ListPicture people={people} className={PICTURE}/>} facts={<>
              <span>{memberCount(members)}</span><Dot/>
              <span className="inline-flex items-center gap-1"><Icon name={isPublic ? "globe-simple" : "lock-key"} size={12}/>{isPublic ? <Trans>Everyone</Trans> : <Trans>Only you</Trans>}</span>
            </>}/>
          ))}</Rows>}
      </div>
      {elsewhere.length > 0 && <Section title={t`Made in other apps`}><Rows>{elsewhere.map(({ value: uri, name, avatar, members }) => <ListRow key={uri} uri={uri} name={name} picture={<ListPicture avatarUrl={avatar} className={PICTURE}/>} facts={members === null ? t`List by you` : memberCount(members)}/>)}</Rows></Section>}
      <Section title={t`Lists you follow`}>
        {named.length > 0 ? <Rows>{named.map((list) => <FollowedRow key={list.uri} list={list}/>)}</Rows>
          : unread ? <Note onRetry={reloadFollowed}><Trans>The lists you follow couldn’t be loaded.</Trans></Note>
          : !loaded || (following.length > 0 && !value && !error) ? <Note><Trans>Loading…</Trans></Note>
          : following.length ? <Note onRetry={retry}>{error ?? t`These lists can’t be read right now.`}</Note>
          : <Note><Trans>Lists other people made show here once you follow them. Search above to find some.</Trans></Note>}
      </Section>
    </>
  );
}

const FollowedRow = ({ list: { uri, atprotoUri, name, description, avatarUrl, people, members, creator } }: { list: ListView }) => (
  <ListRow uri={atprotoUri ?? uri} name={name} description={description} picture={<ListPicture avatarUrl={avatarUrl} people={people} className={PICTURE}/>} facts={<><span className="w-full">{t`by ${creator.name}`}</span><span>{memberCount(members)}</span></>}/>
);

function Results({ query }: { query: string }) {
  const { value, error, retry } = useLoaded(query, (signal) => searchLists(query, signal));
  const { followed, pending, error: unsaved, follow } = usePinnedFeeds();
  if (!value) return <Note onRetry={error ? retry : undefined}>{error ?? t`Searching lists…`}</Note>;
  const found = value.filter(({ uri }) => isListUri(uri));
  if (!found.length) return <Note><Trans>No public list has those words in its name or description.</Trans></Note>;
  return (
    <>
      {unsaved && <p role="alert" className="px-4 pb-3 text-[13px] text-danger">{unsaved}</p>}
      <Rows>{found.map(({ uri, name, description, by, avatarUrl, members }) => {
        const on = followed.includes(uri);
        return <ListRow key={uri} uri={uri} name={name} description={description} picture={<ListPicture avatarUrl={avatarUrl} className={PICTURE}/>} facts={<>{by && <span className="w-full">{t`by ${by}`}</span>}{members !== null && <span>{memberCount(members)}</span>}</>}
          // One made in Paper is followed on its own page, by the address it has on ATProto.
          action={isAtList(uri) ? <button type="button" aria-pressed={on} aria-label={on ? t`Unfollow ${name}` : t`Follow ${name}`} disabled={pending.includes(uri)} onClick={() => void follow(uri, !on)} className={`grid h-11 w-11 shrink-0 place-items-center rounded-full disabled:opacity-60 ${on ? "bg-follow-bg text-follow" : "bg-chip text-ink"}`}><Icon name={on ? "check" : "plus"} size={17}/></button> : undefined}/>;
      })}</Rows>
    </>
  );
}
