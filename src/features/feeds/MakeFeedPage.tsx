import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import type { Router } from "framework7/types";
import Icon from "../../components/ui/Icon";
import Screen from "../../components/Screen";
import { MemoryApiRequestError } from "../../lib/api/client";
import { isFeedUri } from "../../lib/feedUri";
import { useKept } from "../../lib/useKept";
import { createOwnFeed, ownFeedPath, publishedFeed, publishFeedPath, publishOwnFeed, sendFeedPicture, updateOwnFeed, useOwnFeeds, type FeedPerson, type OwnFeed } from "../../lib/api/ownFeeds";
import { subscribeToSession, useSignedInUserId } from "../../lib/api/session";
import { bottomBar } from "../../lib/bottomBar";
import { entryLabel, peopleIn } from "../../lib/feedPeople";
import { addEntries, cutText, FEED_DESCRIPTION_MAX, entryKey, FEED_NAME_MAX, suggestedDescription, sourcesIn, suggestedName, textLength, typedParts, type FeedEntry, type FeedRules } from "../../lib/feedRules";
import { number } from "../../lib/i18n/format";
import { isListUri } from "../../lib/listUri";
import { goBackToOpener, goInstead } from "../../lib/nav";
import { useButtonInStrip, useSideRail } from "../../lib/sideRail";
import { toast } from "../../lib/toast";
import { useFeedNow } from "../../lib/useFeedNow";
import { AskFirst, WhoSees } from "./OwnFeedParts";
import FeedEntries from "./FeedEntries";
import FeedNow from "./FeedNow";
import FeedPictures, { type ChosenPicture, type PictureKind } from "./FeedPictures";
import { Note } from "./FeedParts";
import FeedSources from "./FeedSources";
import LeftOut from "./LeftOut";
import FeedStart from "./FeedStart";

type Step = "start" | "fill" | "list" | "pack" | "community" | "out" | "name";
/** `name` and `description` are null until they are changed by hand: until then they follow what is in the feed. */
type Draft = { step: Step; about: string; rules: FeedRules; name: string | null; description: string | null; /** Whether it is for everyone once it is saved. */ everyone: boolean; /** Missing: as the feed has it. Null: taken away. */ pictures: Partial<Record<PictureKind, ChosenPicture | null>> };

const NOTHING: FeedRules = { include: [], exclude: [], together: false, order: "newest" };
const draftOf = (feed: OwnFeed | null, about: string, publish: boolean, from: FeedRules | null): Draft => feed
  ? { step: publish ? "name" : "fill", everyone: publish || feed.publishedAs !== null, about: "", rules: { include: feed.include, exclude: feed.exclude, together: feed.together, order: feed.order }, name: feed.name, description: feed.description ?? "", pictures: {} }
  : { step: from ? "fill" : "start", about, rules: from ?? NOTHING, everyone: false, name: null, description: null, pictures: {} };

/** What was being made when the page went away, such as after opening a post from it. For as long as Paper is open. */
const kept = new Map<string, { draft: Draft; people: [string, FeedPerson][] }>();
/** Why a feed that was just made isn't public, for the page that opens to try again. */
const refused = new Map<string, string>();
if (typeof window !== "undefined") subscribeToSession(() => { kept.clear(); refused.clear(); });

const WIDE = "(min-width: 760px)";
const wideNow = () => window.matchMedia(WIDE).matches;
const onWide = (changed: () => void) => {
  const query = window.matchMedia(WIDE);
  query.addEventListener("change", changed);
  return () => query.removeEventListener("change", changed);
};

const DARK_BUTTON = "flex min-h-[46px] items-center justify-center gap-2 rounded-full bg-ink px-[18px] text-[15px] font-semibold text-bg disabled:opacity-60";
const FIELD = "w-full rounded-[14px] border border-rule bg-surface px-3.5 text-[16px] text-ink outline-offset-2 focus:outline-2 focus:outline-accent";

/** Makes a feed, or changes one the account made (`id` in the address). */
export default function MakeFeedPage({ f7route }: { f7route?: Router.Route }) {
  const accountId = useSignedInUserId();
  const id = f7route?.path?.startsWith("/feeds/edit/") ? f7route.query?.id ?? "" : null;
  const { from, person, list, name, handle } = f7route?.query ?? {};
  return (
    <Screen ownHeader stay contentClassName="app-own-insets feed-maker">
      {accountId === null ? <Alone><Note><Trans>Sign in to make feeds.</Trans></Note></Alone>
        : id !== null ? <Editing key={`${accountId} ${id}`} id={id} publish={f7route?.query?.publish === "1"}/>
        : from ? <BuildingOn key={`${accountId} ${from}`} uri={from}/>
        : list && isListUri(list) ? <Maker key={`${accountId} ${list}`} feed={null} about="" from={{ uri: list, rules: { ...NOTHING, include: [{ type: "list", value: list, ...(name ? { name } : {}) }] } }}/>
        : person ? <Maker key={`${accountId} ${person}`} feed={null} about="" from={{ uri: person, rules: { ...NOTHING, include: [{ type: "account", value: person, ...(handle ? { handle } : {}) }] } }} known={new Map([[person, { name: name || handle || person, handle: handle || null, avatarUrl: null }]])}/>
        : <Maker key={accountId} feed={null} about={f7route?.query?.about ?? ""}/>}
    </Screen>
  );
}

/** The page's own Close or Back, where iPhone Duo's strip doesn't have it. */
function Way({ label, icon, onClick }: { label: string; icon: string; onClick: () => void }) {
  const inStrip = useButtonInStrip({ label, icon, onClick });
  if (inStrip) return null;
  return <button type="button" aria-label={label} onClick={onClick} className="mb-1 grid h-[46px] w-[46px] shrink-0 place-items-center self-start rounded-full bg-chip text-ink"><Icon name={icon} size={20}/></button>;
}

const leave = () => goBackToOpener("/feeds/");

function Alone({ children }: { children: ReactNode }) {
  return <div className="px-4 pt-[calc(env(safe-area-inset-top)+12px)]"><Way label={t`Close`} icon="x" onClick={leave}/>{children}</div>;
}

/** A new feed that starts with what is in someone's published one. */
function BuildingOn({ uri }: { uri: string }) {
  const { value, error, retry } = useKept(publishedFeed(isFeedUri(uri) ? uri : ""));
  if (value?.rules) return <Maker feed={null} about="" from={{ uri, rules: value.rules }} known={value.people}/>;
  return <Alone>{value ? <Note><Trans>This feed no longer exists.</Trans></Note> : error ? <Note onRetry={retry}>{error}</Note> : <Note><Trans>Opening the feed…</Trans></Note>}</Alone>;
}

function Editing({ id, publish }: { id: string; publish: boolean }) {
  const { feeds, people, problem, reload } = useOwnFeeds();
  // As it was when this opened: a change saved meanwhile doesn't start what is being typed over.
  const [opened, setOpened] = useState<OwnFeed | null>(null);
  const found = feeds?.find((feed) => feed.id === id);
  if (found && !opened) setOpened(found);
  if (opened) return <Maker feed={opened} about="" publish={publish} known={people}/>;
  return <Alone>{problem ? <Note onRetry={reload}>{problem}</Note> : feeds ? <Note><Trans>This feed no longer exists.</Trans></Note> : <Note><Trans>Opening the feed…</Trans></Note>}</Alone>;
}

function Maker({ feed, about, publish = false, from, known }: { feed: OwnFeed | null; about: string; /** Opened to publish it. */ publish?: boolean; from?: { uri: string; rules: FeedRules }; known?: ReadonlyMap<string, FeedPerson> }) {
  const place = feed?.id ?? from?.uri ?? "";
  const [before] = useState(() => draftOf(feed, about, publish, from?.rules ?? null));
  const [draft, setDraft] = useState<Draft>(() => {
    const begun = kept.get(place)?.draft;
    return begun ? { ...begun, ...(publish ? { step: "name", everyone: true } : {}) } : before;
  });
  const [people, setPeople] = useState<ReadonlyMap<string, FeedPerson>>(() => new Map([...(known ?? []), ...(kept.get(place)?.people ?? [])]));
  // Words that were there when this opened mean what they meant.
  const [decided] = useState(() => new Set(draft.rules.include.map(entryKey)));
  const [busy, setBusy] = useState(false);
  const [opening, setOpening] = useState<PictureKind | null>(null);
  const [problem, setProblem] = useState(() => refused.get(place) ?? "");
  useEffect(() => { refused.delete(place); }, [place]);
  const [asking, setAsking] = useState(false);
  const done = useRef(false);
  // Kept with the draft when the page goes away, so only let go once it is saved or given up.
  const urls = useRef(Object.values(draft.pictures).flatMap((picture) => picture?.url ?? []));
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => { here.current = false; };
  }, []);
  useEffect(() => { if (!done.current) kept.set(place, { draft, people: [...people] }); }, [place, draft, people]);

  const { step, rules } = draft;
  const now = useFeedNow(rules);
  const inStrip = useSideRail() !== null;
  // iPhone Duo, open, is wide but not tall.
  const wide = useSyncExternalStore(onWide, wideNow) && !inStrip;
  const labels = rules.include.map((entry) => entryLabel(entry, people));
  const name = draft.name ?? suggestedName(labels);
  const label = (entry: FeedEntry) => entryLabel(entry, people);
  // One that Paper wrote goes on following what is in the feed, and leaves out what is kept out once others read it.
  const written = draft.description === null || (feed !== null && [false, true].some((everyone) => draft.description === suggestedDescription(before.rules, label, everyone)));
  const description = written ? suggestedDescription(rules, label, draft.everyone) : draft.description!;
  const told = draft.everyone ? rules.exclude.map(label).find((out) => description.toLocaleLowerCase().includes(out.toLocaleLowerCase())) : undefined;
  const willPublish = draft.everyone && !feed?.publishedAs;
  const set = (change: Partial<Draft>) => setDraft((current) => ({ ...current, ...change }));
  const top = useRef<HTMLDivElement>(null);
  const goTo = useCallback((next: Step) => {
    setProblem("");
    setDraft((current) => ({ ...current, step: next }));
    top.current?.closest(".page-content")?.scrollTo(0, 0);
    top.current?.scrollTo(0, 0);
  }, []);

  const begin = (words: string[]) => {
    set({ rules: addEntries(rules, "include", words.map((value) => ({ type: "word", value }))).rules });
    goTo("fill");
  };

  const changed = Object.keys(draft.pictures).length > 0 || JSON.stringify([rules, draft.name, draft.description, draft.everyone]) !== JSON.stringify([before.rules, before.name, before.description, before.everyone]);
  const finish = useCallback(() => {
    done.current = true;
    kept.delete(place);
    for (const url of urls.current) URL.revokeObjectURL(url);
  }, [place]);
  const close = useCallback(() => {
    if (busy) return;
    if (changed) {
      setAsking(true);
      return;
    }
    finish();
    leave();
  }, [busy, changed, finish]);
  const back = useCallback(() => { if (!busy) goTo("fill"); }, [busy, goTo]);

  const setPicture = (kind: PictureKind, picture: ChosenPicture | null) => setDraft((current) => ({ ...current, pictures: { ...current.pictures, [kind]: picture } }));
  const removePicture = (kind: PictureKind) => {
    // Only one the feed already has needs taking away there.
    if (feed?.[`${kind}Url`]) return setPicture(kind, null);
    setDraft((current) => ({ ...current, pictures: Object.fromEntries(Object.entries(current.pictures).filter(([other]) => other !== kind)) }));
  };
  const pictureOf = (kind: PictureKind) => {
    const picture = draft.pictures[kind];
    return picture === undefined ? feed?.[`${kind}Url`] ?? null : picture?.url ?? null;
  };
  const save = async () => {
    if (busy || opening) return;
    const wanted = { name: name.trim(), description: description.trim(), ...rules };
    if (!wanted.name) return setProblem(t`Give it a name first.`);
    setProblem("");
    setBusy(true);
    try {
      const pictures: Partial<Record<PictureKind, string | null>> = {};
      for (const kind of ["avatar", "banner"] as const) {
        const picture = draft.pictures[kind];
        if (picture === undefined) continue;
        pictures[kind] = picture && (picture.sent ?? await sendFeedPicture(picture.file));
        // On the Pod now: trying again doesn't send it twice.
        if (picture && !picture.sent) setPicture(kind, { ...picture, sent: pictures[kind]! });
      }
      // First, so that nothing changed here is public for a moment.
      if (feed?.publishedAs && !draft.everyone) await publishOwnFeed(feed.id, false);
      const saved = feed ? await updateOwnFeed(feed.id, { ...wanted, ...pictures }) : await createOwnFeed({ ...wanted, ...pictures, onHome: true });
      let why: string | null = null;
      if (draft.everyone && !saved.publishedAs) {
        // It is saved by now: its own page says that only its maker sees it, and publishes it on another try.
        try { await publishOwnFeed(saved.id, true); } catch (error) { why = error instanceof MemoryApiRequestError && error.message ? error.message : t`Try again in a moment.`; }
      }
      const notPublic = why && t`Saved, but only you can see it. ${why}`;
      if (notPublic && feed && here.current) {
        setProblem(notPublic);
        setBusy(false);
        return;
      }
      finish();
      if (notPublic && here.current) {
        // The feed exists now, so another try is a change to it.
        refused.set(saved.id, notPublic);
        return goInstead(publishFeedPath(saved.id));
      }
      toast(notPublic ?? (willPublish ? t`${saved.name} is published` : feed ? t`Saved` : t`${saved.name} is on Home and in Feeds`));
      // Someone who went on meanwhile stays where they are.
      if (!here.current) return;
      if (feed) leave();
      else goInstead(ownFeedPath(saved.id));
    } catch (error) {
      const why = error instanceof MemoryApiRequestError && error.message ? error.message : t`Your feed wasn’t saved. Try again.`;
      if (!here.current) return toast(why);
      setProblem(why);
      setBusy(false);
    }
  };

  const picking = step === "list" || step === "pack" || step === "community" ? step : null;
  const picked = sourcesIn(rules).length;
  const change = (how: (rules: FeedRules) => FeedRules) => {
    setProblem("");
    setDraft((current) => ({ ...current, rules: how(current.rules) }));
  };
  const nameOf = (address: string) => {
    const entry = rules.include.find(({ value }) => value === address);
    return entry ? entryLabel(entry, people) : address;
  };
  const withPosts = step === "fill" || (picking !== null && wide);
  const typed = typedParts(draft.about).words;
  const inIt = peopleIn(rules.include, people, now.posts?.posts ?? []);
  return (
    <div className="feed-maker-panes" data-posts={withPosts ? "" : undefined}>
      <div ref={top} className="feed-maker-form flex flex-col gap-5 px-[18px] pb-6 pt-[calc(env(safe-area-inset-top)+12px)]">
        {(step === "name" && !publish) || step === "out" || picking ? <Way label={t`Back`} icon="arrow-left" onClick={back}/> : <Way label={t`Close`} icon="x" onClick={close}/>}
        {step === "start" && <form id="feed-start" className="flex flex-col gap-5" onSubmit={(event) => { event.preventDefault(); begin(typed); }}>
          <FeedStart about={draft.about} onAbout={(value) => set({ about: value })} onTopic={(tag) => begin([tag])}/>
        </form>}
        {step === "fill" && <>
          <h1 className="text-[31px] font-bold leading-[1.1] tracking-[-0.8px]">{feed ? <Trans>Change it.</Trans> : <Trans>New feed.</Trans>}</h1>
          <FeedEntries both={wide} rules={rules} decided={decided} people={people} onSources={goTo} onChange={(how, met) => {
            if (met?.length) setPeople((current) => new Map([...current, ...met]));
            change(how);
          }}/>
        </>}
        {picking && <FeedSources type={picking} rules={rules} onType={(type) => set({ step: type })} onChange={change}/>}
        {step === "out" && <LeftOut rules={rules} decided={decided} people={people} onChange={change}/>}
        {step === "name" && <Naming pictures={<FeedPictures avatar={pictureOf("avatar")} banner={pictureOf("banner")} people={inIt} opening={opening} onOpening={setOpening} onProblem={setProblem}
          onChoose={(kind, picture) => { urls.current.push(picture.url); setPicture(kind, picture); }}
          onRemove={removePicture}/>} name={name} description={description} own={!written} onName={(value) => set({ name: value })} onDescription={(value) => set({ description: value })} busy={busy} everyone={draft.everyone} published={Boolean(feed?.publishedAs)} told={told} onEveryone={(everyone) => set({ everyone })}/>}
      </div>
      {withPosts && <div className="feed-maker-posts px-[18px] pb-6"><div className="mx-auto max-w-[620px]"><FeedNow now={now} nameOf={nameOf} order={rules.order} onOrder={(order) => change((current) => ({ ...current, order }))} onLeftOut={() => goTo("out")}/></div></div>}
      <div ref={bottomBar} className="feed-maker-bar border-t border-rule bg-bar px-[18px] pb-[max(12px,env(safe-area-inset-bottom))] pt-3">
        {problem && <p role="alert" className="pb-2.5 text-[14px] leading-[1.4] text-danger">{problem}</p>}
        {step === "start" && <button type="submit" form="feed-start" className={`${DARK_BUTTON} w-full`}><Icon name="plus" size={16} className="shrink-0"/><span className="min-w-0 truncate">{typed.length ? t`New feed about ${typed.join(", ")}` : t`New feed`}</span></button>}
        {step === "fill" && <div className="flex items-center justify-between gap-3">
          <WhoSees everyone={Boolean(feed?.publishedAs)}/>
          <button type="button" onClick={() => (rules.include.length ? goTo("name") : setProblem(t`Add at least one name or person first.`))} className={DARK_BUTTON}><Trans>Next</Trans></button>
        </div>}
        {picking && <div className="flex items-center justify-between gap-3">
          <span role="status" className="text-[14px] text-ink2">{picked ? t`${number(picked)} in this feed` : t`None in this feed yet`}</span>
          <button type="button" onClick={() => goTo("fill")} className={DARK_BUTTON}><Trans>Done</Trans></button>
        </div>}
        {step === "out" && <button type="button" onClick={() => goTo("fill")} className={`${DARK_BUTTON} w-full`}><Trans>Done</Trans></button>}
        {step === "name" && <button type="button" disabled={busy || opening !== null} aria-busy={busy} onClick={() => void save()} className={`${DARK_BUTTON} w-full text-[16px]`}>{willPublish ? (busy ? t`Publishing…` : t`Publish feed`) : feed ? (busy ? t`Saving…` : t`Save`) : busy ? t`Making it…` : t`Make feed`}</button>}
      </div>
      {asking && <AskFirst title={feed ? t`Discard your changes?` : t`Discard this feed?`} stay={t`Keep editing`} leave={t`Discard`} onStay={() => setAsking(false)} onLeave={() => { finish(); leave(); }}/>}
    </div>
  );
}

function Naming({ pictures, name, description, own, busy, everyone, published, told, onName, onDescription, onEveryone }: { pictures: ReactNode; name: string; description: string; own: boolean; busy: boolean; onName: (name: string) => void; onDescription: (description: string) => void; everyone: boolean; published: boolean; /** Something kept out that the description names. */ told?: string; onEveryone: (everyone: boolean) => void }) {
  const id = useId();
  const count = (text: string, most: number) => <span className="font-mono text-[12px] text-ink2">{t`${textLength(text)} of ${most}`}</span>;
  return (
    <div inert={busy} className="mx-auto flex w-full max-w-[560px] flex-col gap-5">
      <h1 className="text-[31px] font-bold leading-[1.1] tracking-[-0.8px]"><Trans>Name it.</Trans></h1>
      {pictures}
      <div className="flex flex-col gap-[7px]">
        <div className="flex items-baseline justify-between"><label htmlFor={`${id}-name`} className="text-[15px] font-semibold"><Trans>Name</Trans></label>{count(name, FEED_NAME_MAX)}</div>
        <input id={`${id}-name`} value={name} onChange={(event) => onName(textLength(event.target.value) > FEED_NAME_MAX ? cutText(event.target.value, FEED_NAME_MAX) : event.target.value)} autoComplete="off" className={`${FIELD} min-h-12`}/>
      </div>
      <div className="flex flex-col gap-[7px]">
        <div className="flex items-baseline justify-between"><label htmlFor={`${id}-about`} className="text-[15px] font-semibold"><Trans>Description</Trans></label>{count(description, FEED_DESCRIPTION_MAX)}</div>
        <textarea id={`${id}-about`} rows={4} value={description} onChange={(event) => onDescription(textLength(event.target.value) > FEED_DESCRIPTION_MAX ? cutText(event.target.value, FEED_DESCRIPTION_MAX) : event.target.value)} className={`${FIELD} resize-none py-[11px] leading-[1.42]`}/>
        {!own && <p className="text-[13px] text-ink2"><Trans>Written from what’s in the feed. Change it as you like.</Trans></p>}
      </div>
      <fieldset className="flex flex-col">
        <legend className="mb-[9px] text-[15px] font-semibold"><Trans>Who can see it</Trans></legend>
        <div className="flex flex-col gap-2.5">
          {([[false, t`Only me`, t`It stays on your Pod. You can publish it later.`], [true, t`Everyone`, t`Anyone can find and follow it, on Paper and in other ATProto apps.`]] as const).map(([value, title, detail]) => (
            <label key={title} className={`flex cursor-pointer items-start gap-3 rounded-[16px] bg-surface px-3.5 py-[13px] ${everyone === value ? "shadow-[inset_0_0_0_2px_var(--ink)]" : "shadow-[inset_0_0_0_1px_var(--rule)]"}`}>
              <input type="radio" name={`${id}-who`} checked={everyone === value} onChange={() => onEveryone(value)} className="mt-px h-5 w-5 shrink-0 appearance-none rounded-full border-[1.5px] border-ink2 bg-surface outline-offset-2 checked:border-[6px] checked:border-ink focus-visible:outline-2 focus-visible:outline-accent"/>
              <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold">{title}</span><span className="mt-[3px] block text-[14px] leading-[1.45] text-ink2">{detail}</span></span>
            </label>
          ))}
        </div>
        <div aria-live="polite" className="text-[14px] leading-[1.45] text-ink2">
          {everyone && !published && <p className="mt-3"><Trans>Anyone will see its name, description, pictures and what’s in it, and that you made it. What you keep out isn’t shown.</Trans></p>}
          {everyone && !published && <p className="mt-2"><Trans>On Paper it has posts from both networks. Other ATProto apps show only the posts that are on ATProto, and no banner.</Trans></p>}
          {!everyone && published && <p className="mt-3"><Trans>Everyone who follows it loses it.</Trans></p>}
          {told && <p className="mt-2 flex items-start gap-2"><Icon name="warning" size={17} className="mt-px shrink-0"/><span><Trans>Your description names something you keep out: {told}.</Trans></span></p>}
        </div>
      </fieldset>
    </div>
  );
}
