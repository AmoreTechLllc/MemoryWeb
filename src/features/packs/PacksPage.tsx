import { plural, t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import type { Router } from "framework7/types";
import InYourLanguage from "../../components/InYourLanguage";
import PostBody from "../../components/PostBody";
import ReportMenu from "../../components/ReportMenu";
import Avatar from "../../components/ui/Avatar";
import { cssImage } from "../../lib/cssImage";
import Icon from "../../components/ui/Icon";
import Screen from "../../components/Screen";
import { go, goBack } from "../../lib/nav";
import { getPlatform } from "../../lib/platform";
import { MemoryApiRequestError } from "../../lib/api/client";
import { followAccount } from "../../lib/api/accounts";
import { isFeedUri } from "../../lib/api/feeds";
import { savedFeedType } from "../../lib/api/savedFeeds";
import { PackFeed } from "../feeds/FeedParts";
import { usePinnedFeeds } from "../../lib/usePinnedFeeds";
import {
  feedLabel,
  fetchOwnStarterPacks,
  fetchPackSuggestions,
  leaveStarterPack,
  linkedPack,
  packPeople,
  packShareUrl,
  searchStarterPacks,
  viewStarterPack,
  type OwnStarterPack,
  type PackPerson,
  type PackSuggestion,
  type StarterPackView,
} from "../../lib/api/starterPacks";
import { accountCount, feedCount } from "../../lib/i18n/counts";
import { named } from "../../lib/i18n/named";
import { toast } from "../../lib/toast";
import PackEditor from "./PackEditor";
import PackPosts from "./PackPosts";
import { packPostsKey } from "../../lib/api/feed";
import { dropKept } from "../../lib/api/kept";
import PacksWithMe from "./PacksWithMe";
import { shownName } from "../../lib/shownName";
import { madeReport } from "../../lib/report";

type Tab = "Posts" | "People" | "Feeds";
type ListedPack = { uri: string; name: string; description: string | null; avatar: string | null; by: string | null; members: number | null; tags: string[] };

// Pins were kept on the device before they were saved with the account.
const FOLLOW_CONCURRENCY = 4;
const SEARCH_AFTER_MS = 350;

function errorText(error: unknown) {
  if (error instanceof MemoryApiRequestError) {
    if (error.status === 404) return t`This pack isn't available.`;
    if (error.status === 429) return t`Too many packs opened in a short time. Try again in a few minutes.`;
  }
  return error instanceof Error ? error.message : t`Something went wrong.`;
}


function personName(person: PackPerson | undefined, id: string) {
  return shownName(person?.displayName ?? "") || person?.handle || id;
}

function handleText(handle: string | null) {
  if (!handle) return null;
  return handle.startsWith("@") ? handle : `@${handle}`;
}

function Notice({ icon, title, detail, action }: { icon: string; title: string; detail: string; action?: ReactNode }) {
  return (
    <div className="mx-5 my-8 flex flex-col items-center rounded-2xl border border-rule bg-surface px-6 py-8 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-full bg-chip text-ink2"><Icon name={icon} size={24} /></span>
      <h2 className="mt-4 font-serif text-xl font-semibold">{title}</h2>
      <p className="mt-1 max-w-70 text-sm leading-relaxed text-ink2">{detail}</p>
      {action}
    </div>
  );
}

function Header({ onBack, title, right }: { onBack: () => void; title?: string; right?: ReactNode }) {
  const ios = getPlatform() === "ios";
  return (
    <header className="sticky top-0 z-20 bg-bg px-3.5 pb-2.5">
      <div aria-hidden="true" className={ios ? "h-12.5" : "h-8.5"} />
      <div className="flex items-center gap-2">
        <button type="button" onClick={onBack} aria-label={t`Back`} className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-rule bg-transparent"><Icon name="arrow-left" size={16} /></button>
        {title ? <h2 className="min-w-0 flex-1 text-[15px] font-bold tracking-[-0.01em]">{title}</h2> : <span className="min-w-0 flex-1" />}
        {right}
      </div>
    </header>
  );
}

function PackDetail({ uri, onBack, onEdit }: { uri: string; onBack: () => void; /** For the account's own pack. */ onEdit?: () => void }) {
  const [pack, setPack] = useState<StarterPackView | null>(null);
  const [people, setPeople] = useState<Map<string, PackPerson>>(new Map());
  const [missing, setMissing] = useState<string[]>([]);
  const [retrying, setRetrying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("People");
  const [followed, setFollowed] = useState<Set<string>>(new Set());
  const [following, setFollowing] = useState<Set<string>>(new Set());
  // Set once Follow all has gone through; from then on a person it followed shows no button of their own.
  const [followAllDone, setFollowAllDone] = useState(false);
  const [followAllBusy, setFollowAllBusy] = useState(false);
  const [followError, setFollowError] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<"asking" | "busy" | "left" | null>(null);
  const [leaveError, setLeaveError] = useState<string | null>(null);
  const { pinned, pending: pinPending, error: pinError, pin: togglePin } = usePinnedFeeds();

  useEffect(() => {
    // One pack per mount (the list keys this view by its address), so nothing needs resetting here.
    let live = true;
    viewStarterPack(uri)
      .then(async (view) => {
        if (!live) return;
        setPack(view);
        const shown = await packPeople([view.curator, ...view.members.map((member) => member.id)]);
        if (!live) return;
        setPeople(new Map(shown.people.map((person) => [person.id, person])));
        setMissing(shown.missing);
      })
      .catch((reason) => { if (live) setError(errorText(reason)); });
    return () => { live = false; };
  }, [uri]);

  // Ask again only for the people who couldn't be shown; the ones already shown stay.
  const retryMissing = async () => {
    setRetrying(true);
    const shown = await packPeople(missing);
    setPeople((current) => {
      const next = new Map(current);
      for (const person of shown.people) next.set(person.id, person);
      return next;
    });
    setMissing(shown.missing);
    setRetrying(false);
  };

  // The order Paper's design and Bluesky use; Feeds shows only when the pack bundles feeds.
  const tabs: Tab[] = pack?.feeds.length ? ["People", "Feeds", "Posts"] : ["People", "Posts"];
  const curator = pack ? people.get(pack.curator) : undefined;
  const followable = useMemo(
    () => (pack?.members ?? []).map((member) => people.get(member.id)).filter((person): person is PackPerson => person !== undefined),
    [pack, people],
  );
  // Worked out each time, so people who load later (Try again) can still be followed, one by one or all together.
  const followedAll = followable.length > 0 && followable.every((person) => followed.has(person.id));

  const follow = async (person: PackPerson) => {
    setFollowing((current) => new Set(current).add(person.id));
    try {
      await followAccount(person.id);
      setFollowed((current) => new Set(current).add(person.id));
      return true;
    } catch {
      return false;
    } finally {
      setFollowing((current) => { const next = new Set(current); next.delete(person.id); return next; });
    }
  };

  const followAll = async () => {
    setFollowAllBusy(true);
    setFollowError(null);
    const queue = followable.filter((person) => !followed.has(person.id));
    let failed = 0;
    let next = 0;
    await Promise.all(Array.from({ length: Math.min(FOLLOW_CONCURRENCY, queue.length) }, async () => {
      while (next < queue.length) {
        const person = queue[next++]!;
        if (!(await follow(person))) failed += 1;
      }
    }));
    setFollowAllBusy(false);
    if (failed) setFollowError(plural(failed, { one: "# follow didn't go through. Follow all again to retry.", other: "# follows didn't go through. Follow all again to retry." }));
    else setFollowAllDone(true);
  };

  // Leaving a Bluesky pack can be taken back; elsewhere the curator is told and would have to ask again.
  const leavesBluesky = pack?.uri.startsWith("at://") === true;
  const leave = async (undo: boolean) => {
    if (!pack) return;
    setLeaving("busy");
    setLeaveError(null);
    try {
      await leaveStarterPack(pack.uri, undo);
      setLeaving(undo ? null : "left");
    } catch (reason) {
      setLeaving(undo ? "left" : null);
      setLeaveError(reason instanceof Error ? reason.message : t`Something went wrong.`);
    }
  };
  const share = async () => {
    if (!pack) return;
    const url = packShareUrl(pack.uri);
    try {
      if (navigator.share) await navigator.share({ title: pack.name, url });
      else {
        await navigator.clipboard.writeText(url);
        toast(t`Link copied`);
      }
    } catch {
      // The share sheet was closed; nothing to do.
    }
  };

  if (error) return <Screen ownHeader><Header onBack={onBack} /><Notice icon="warning" title={t`Can't open this pack`} detail={error} action={uri.startsWith("https:") && <a href={uri} target="_blank" rel="noopener noreferrer" className="mt-4 font-semibold text-accent"><Trans>Open its web page</Trans></a>} /></Screen>;
  if (!pack) return <Screen ownHeader><Header onBack={onBack} /><p className="px-5 py-10 text-center text-sm text-ink2"><Trans>Loading the pack…</Trans></p></Screen>;

  const curatorHandle = handleText(curator?.handle ?? null);
  const report = pack.viewer.isCurator ? null : madeReport("pack", pack.uri, { name: curator ? personName(curator, pack.curator) : t`The person who made it`, handle: curatorHandle ?? undefined, ids: [pack.curator] });
  return (
    <Screen ownHeader>
      <Header
        onBack={onBack}
        right={<>
          <button type="button" onClick={() => void share()} aria-label={t`Share pack`} className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-rule"><Icon name="export" size={15} /></button>
          {pack.viewer.isCurator && onEdit && <button type="button" onClick={onEdit} className="rounded-full border border-accent bg-accent px-3.25 py-1.5 text-[12px] font-semibold text-white"><Trans>Edit</Trans></button>}
          {!pack.viewer.isCurator && followable.length > 0 && <button
            type="button"
            disabled={followAllBusy || followedAll}
            onClick={() => void followAll()}
            className={`rounded-full border px-3.25 py-1.5 text-[12px] font-semibold ${followedAll ? "border-rule bg-transparent text-ink2" : "border-accent bg-accent text-white"} disabled:opacity-70`}
          >
            {followedAll ? t`Following all` : followAllBusy ? t`Following…` : t`Follow all`}
          </button>}
          {report && <ReportMenu target={report} />}
        </>}
      />
      {pack.banner && <div className="mx-3.5 h-28 rounded-[14px] border border-rule bg-cover bg-center" style={{ backgroundImage: cssImage(pack.banner) }} role="img" aria-label={t`Pack banner`} />}
      <div className="px-5 pb-4 pt-3">
        <div className="flex items-end gap-3.5">
          {pack.avatar
            ? <div className="h-16 w-16 shrink-0 rounded-[15px] border border-rule bg-cover bg-center shadow-lg" style={{ backgroundImage: cssImage(pack.avatar) }} role="img" aria-label={t`Pack picture`} />
            : <span className="grid h-16 w-16 shrink-0 place-items-center rounded-[15px] border border-rule bg-chip text-ink2"><Icon name="users-three" size={26} /></span>}
          <h1 className="min-w-0 flex-1 pb-0.5 font-serif text-[26px] font-bold leading-[1.1] tracking-[-0.022em]"><InYourLanguage text={pack.name} hint={pack.description}/></h1>
        </div>
        <div className="mt-3 flex items-center gap-2">
          <Avatar name={personName(curator, pack.curator)} src={curator?.avatarUrl ?? undefined} size={22} />
          <span className="min-w-0 truncate font-mono text-[11px] uppercase tracking-[0.041em] text-ink2"><Trans>Starter pack by {curatorHandle ?? personName(curator, pack.curator)}</Trans></span>
        </div>
        {pack.description && <PostBody text={pack.description} translatable brief inset="mx-0" className="mt-3 whitespace-pre-line text-[13.5px] leading-normal text-ink/90"/>}
        {(pack.viewer.isMember || leaving) && !pack.viewer.isCurator && (
          <div className="mt-3 rounded-xl border border-rule bg-surface px-3.5 py-3 text-[13px]">
            {leaving === "left"
              ? <p role="status" className="flex items-center gap-3"><span className="min-w-0 flex-1"><Trans>You left this pack.</Trans></span>{leavesBluesky && <button type="button" onClick={() => void leave(true)} className="font-semibold text-accent"><Trans>Undo</Trans></button>}</p>
              : leaving === "asking"
                ? <>
                  <p>{leavesBluesky ? t`Bluesky will stop showing you in it. That you left is public there, and you can undo it.` : t`You’ll be taken out, and whoever made it is told. They can’t add you again unless you agree.`}</p>
                  <div className="mt-2.5 flex gap-2">
                    <button type="button" onClick={() => setLeaving(null)} className="min-h-10 flex-1 rounded-full border border-rule font-semibold"><Trans>Stay</Trans></button>
                    <button type="button" onClick={() => void leave(false)} className="min-h-10 flex-1 rounded-full bg-danger font-semibold text-white"><Trans>Leave pack</Trans></button>
                  </div>
                </>
                : <p className="flex items-center gap-3"><span className="min-w-0 flex-1"><Trans>You’re in this pack.</Trans></span><button type="button" disabled={leaving === "busy"} onClick={() => setLeaving("asking")} className="font-semibold text-accent disabled:opacity-60">{leaving === "busy" ? t`One moment…` : t`Leave`}</button></p>}
            {leaveError && <p role="alert" className="mt-2 text-danger">{leaveError}</p>}
          </div>
        )}
        {followError && <p role="alert" className="mt-3 text-[12.5px] text-danger">{followError}</p>}
      </div>
      <div role="tablist" aria-label={t`Starter pack contents`} className="flex gap-2 border-b border-rule px-5">
        {tabs.map((item) => <button key={item} type="button" role="tab" aria-selected={tab === item} onClick={() => setTab(item)} className={`flex-1 border-b-2 py-2.75 font-mono text-[11px] uppercase tracking-[0.045em] ${tab === item ? "border-ink font-semibold text-ink" : "border-transparent font-medium text-ink2"}`}>{named(item)}</button>)}
      </div>
      {tab === "People" && missing.length > 0 && (
        <div role="status" className="flex items-center gap-3 border-b border-rule bg-surface px-5 py-3 text-[12.5px] text-ink2">
          <span className="min-w-0 flex-1">{plural(missing.length, { one: "# person couldn't be loaded.", other: "# people couldn't be loaded." })}</span>
          <button type="button" disabled={retrying} onClick={() => void retryMissing()} className="shrink-0 rounded-full border border-rule px-3 py-1 font-semibold text-ink disabled:opacity-70">{retrying ? t`Trying…` : t`Try again`}</button>
        </div>
      )}
      {tab === "People" && (
        <div className="flex flex-col gap-px border-b border-rule bg-rule">
          {pack.members.map(({ id }) => {
            const person = people.get(id);
            const isFollowed = followed.has(id);
            const canFollow = person !== undefined && !pack.viewer.isCurator;
            return (
              <article key={id} className="bg-surface px-5 py-3.5">
                <div className="flex items-start gap-3">
                  <Avatar name={personName(person, id)} src={person?.avatarUrl ?? undefined} size={42} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14.5px] font-semibold">{personName(person, id)}</p>
                    {person?.handle && <p className="truncate text-[12.5px] text-ink2">{handleText(person.handle)}</p>}
                    {person?.summary && <PostBody text={person.summary} translatable brief inset="mx-0" className="mt-1.5 line-clamp-3 text-[13px] leading-snug text-ink/90"/>}
                  </div>
                  {/* The single follow button goes away for everyone Follow all followed. */}
                  {canFollow && !(followAllDone && isFollowed) && (
                    <button
                      type="button"
                      aria-label={isFollowed ? t`Following ${personName(person, id)}` : t`Follow ${personName(person, id)}`}
                      disabled={isFollowed || following.has(id) || followAllBusy}
                      onClick={() => {
                        if (!person) return;
                        setFollowError(null);
                        void follow(person).then((ok) => {
                          if (!ok) setFollowError(t`Following ${personName(person, id)} didn't go through. Try again.`);
                        });
                      }}
                      className={`grid h-8 w-8 shrink-0 place-items-center rounded-full border ${isFollowed ? "border-rule text-ink2" : "border-accent bg-accent text-white"} disabled:opacity-70`}
                    >
                      <Icon name={isFollowed ? "check" : "user-plus"} size={15} />
                    </button>
                  )}
                </div>
              </article>
            );
          })}
          {pack.members.length === 0 && <p className="bg-surface px-5 py-8 text-center text-sm text-ink2"><Trans>Nobody in this pack can be shown to you.</Trans></p>}
        </div>
      )}
      {tab === "Feeds" && (
        <div className="flex flex-col">
          {pinError && <p role="alert" className="border-b border-hair bg-surface px-5 py-3 text-[13px] text-ink2">{pinError}</p>}
          {pack.feeds.map((feed) => {
            const isPinned = pinned.includes(feed);
            const canPin = savedFeedType(feed) !== null;
            return (
              <article key={feed} className="flex items-center gap-3 border-b border-hair bg-surface px-5 py-3.5">
                {isFeedUri(feed)
                  ? <PackFeed uri={feed} fallback={feedLabel(feed)} />
                  : <>
                    <span className="grid h-10.5 w-10.5 flex-none place-items-center rounded-[11px] border border-rule bg-chip text-ink2"><Icon name="rss" size={18} /></span>
                    <p className="min-w-0 flex-1 truncate text-[14px] font-semibold capitalize">{feedLabel(feed)}</p>
                  </>}
                {canPin && (
                  <button type="button" aria-pressed={isPinned} disabled={pinPending.includes(feed)} onClick={() => void togglePin(feed, !isPinned)} className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-semibold disabled:opacity-60 ${isPinned ? "border-rule text-ink2" : "border-accent bg-accent text-white"}`}>
                    <Icon name="push-pin" size={13} />{isPinned ? t`Unpin` : t`Pin`}
                  </button>
                )}
              </article>
            );
          })}
        </div>
      )}
      {tab === "Posts" && <PackPosts uri={pack.uri} />}
      <div className="px-5 pb-8 pt-4.5 font-mono text-[11px] uppercase tracking-[0.045em] text-ink2">
        {accountCount(pack.memberCount)}{pack.feeds.length ? ` · ${feedCount(pack.feeds.length)}` : ""}{pack.complete ? "" : t` · some people couldn't be checked just now`}
      </div>
    </Screen>
  );
}

function PackRow({ pack, onOpen }: { pack: ListedPack; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className="block w-full border-b border-rule px-5 py-4 text-left">
      <span className="flex items-start gap-3.25">
        {pack.avatar
          ? <span className="h-13 w-13 flex-none rounded-[13px] border border-rule bg-cover bg-center" style={{ backgroundImage: cssImage(pack.avatar) }} />
          : <span className="grid h-13 w-13 flex-none place-items-center rounded-[13px] border border-rule bg-chip text-ink2"><Icon name="users-three" size={22} /></span>}
        <span className="min-w-0 flex-1">
          <span className="block font-serif text-[20px] font-semibold leading-[1.15] tracking-[-0.018em]"><InYourLanguage text={pack.name} hint={pack.description}/></span>
          {pack.by && <span className="mt-1 block truncate font-mono text-[11px] uppercase tracking-[0.041em] text-ink2"><Trans>Starter pack by {pack.by}</Trans></span>}
        </span>
      </span>
      {pack.description && <span className="mt-2.5 line-clamp-3 block text-[13.5px] leading-normal text-ink/90"><InYourLanguage text={pack.description}/></span>}
      <span className="mt-2.5 block text-[12px] text-ink2">
        {pack.members !== null ? accountCount(pack.members) : t`Starter pack`}{pack.tags.length ? ` · #${pack.tags.slice(0, 3).join(" #")}` : ""}
      </span>
    </button>
  );
}

export function PacksPage({ f7route }: { f7route?: Router.Route } = {}) {
  // Opened from a profile's Starter Packs tab: the pack itself, and Back returns to the profile.
  const linked = linkedPack(f7route?.query?.uri);
  const [openUri, setOpenUri] = useState<string | null>(linked);
  const [suggested, setSuggested] = useState<PackSuggestion[] | null>(null);
  /** What the last search of every network found, and for which words. */
  const [found, setFound] = useState<{ words: string; packs: PackSuggestion[]; problem?: string } | null>(null);
  const [own, setOwn] = useState<OwnStarterPack[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  /** The own pack that is edited, or a new one. */
  const [editing, setEditing] = useState<OwnStarterPack | "new" | null>(f7route?.query?.new === "1" ? "new" : null);
  // Counts the saves, so that a pack that was open is read again.
  const [saves, setSaves] = useState(0);

  useEffect(() => {
    let live = true;
    fetchPackSuggestions().then((packs) => { if (live) setSuggested(packs); }).catch((error) => { if (live) { setSuggested([]); setProblem(errorText(error)); } });
    fetchOwnStarterPacks().then((packs) => { if (live) setOwn(packs); }).catch(() => { if (live) setOwn([]); });
    return () => { live = false; };
  }, []);

  // Every network is searched once typing rests; what is already listed is narrowed at once.
  const words = linkedPack(query) ? "" : query.trim();
  useEffect(() => {
    if (words.length < 2) return;
    let live = true;
    const timer = setTimeout(() => {
      searchStarterPacks(words)
        .then((packs) => { if (live) setFound({ words, packs }); })
        .catch((error) => { if (live) setFound({ words, packs: [], problem: errorText(error) }); });
    }, SEARCH_AFTER_MS);
    return () => { live = false; clearTimeout(timer); };
  }, [words]);
  const searching = words.length >= 2 && found?.words !== words;

  const lists = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const matches = (pack: ListedPack) => !needle || `${pack.name} ${pack.description ?? ""} ${pack.by ?? ""} ${pack.tags.join(" ")}`.toLowerCase().includes(needle);
    const yours: ListedPack[] = (own ?? []).filter((pack): pack is OwnStarterPack & { uri: string } => Boolean(pack.uri)).map((pack) => ({
      uri: pack.uri, name: pack.name, description: pack.description, avatar: pack.avatar, by: null,
      members: pack.memberCount ?? null, tags: [],
    }));
    const listed = (packs: PackSuggestion[] | null): ListedPack[] => (packs ?? []).map((pack) => ({
      uri: pack.uri, name: pack.name, description: pack.description, avatar: pack.avatar ?? null, by: handleText(pack.curatorHandle), members: pack.members, tags: pack.tags,
    }));
    const forYou = listed(suggested).filter(matches);
    const known = new Set([...yours, ...forYou].map(({ uri }) => uri));
    const answered = needle && found?.words === words ? listed(found.packs) : [];
    const others = answered.filter((pack) => !known.has(pack.uri));
    // The search also finds packs by words apart or in tags, so one of yours it found stays under yours.
    const foundUris = new Set(answered.map(({ uri }) => uri));
    return { yours: yours.filter((pack) => matches(pack) || foundUris.has(pack.uri)), others: [...forYou, ...others] };
  }, [own, suggested, found, words, query]);

  if (editing) {
    return (
      <PackEditor
        pack={editing === "new" ? null : editing}
        onClose={() => setEditing(null)}
        onSaved={(saved) => {
          // Its people may be others now.
          if (saved.uri) dropKept(packPostsKey(saved.uri));
          setOwn((now) => [saved, ...(now ?? []).filter(({ uri }) => uri !== saved.uri)]);
          setSaves((count) => count + 1);
          setEditing(null);
          if (saved.uri) setOpenUri(saved.uri);
        }}
        onDeleted={() => {
          setOwn((now) => (now ?? []).filter(({ uri }) => editing === "new" || uri !== editing.uri));
          setEditing(null);
          setOpenUri(null);
          toast(t`Starter pack deleted`);
        }}
      />
    );
  }
  const mine = own?.find(({ uri }) => uri === openUri);
  // Someone who was asked may have answered since the packs were read.
  const edit = async (pack: OwnStarterPack) => {
    const now = await fetchOwnStarterPacks().catch(() => null);
    if (now) setOwn(now);
    setEditing(now?.find(({ uri }) => uri === pack.uri) ?? pack);
  };
  if (openUri) return <PackDetail key={`${openUri}|${saves}`} uri={openUri} onEdit={mine?.id ? () => void edit(mine) : undefined} onBack={() => (linked && openUri === linked ? goBack("/starter-packs/") : setOpenUri(null))} />;

  const loading = suggested === null || own === null;
  const pasted = linkedPack(query);
  return (
    <Screen ownHeader>
      <Header onBack={() => go("/")} title={t`Starter packs`} right={<button type="button" onClick={() => setEditing("new")} className="flex items-center gap-1.5 rounded-full border border-accent bg-accent px-3.25 py-1.5 text-[12px] font-semibold text-white"><Icon name="plus" size={13} /><Trans>New pack</Trans></button>} />
      <div className="border-b border-rule px-5 pb-4 pt-0.5">
        <h1 className="font-serif text-[31px] font-semibold leading-tight tracking-tight"><Trans>Starter packs</Trans></h1>
        <p className="mt-2 text-[13.5px] leading-relaxed"><Trans>A pack is a list someone keeps by hand: the accounts and feeds they would hand a newcomer. Follow the whole thing, or open it and take what you want.</Trans></p>
        <label className="mt-3.5 flex h-9.5 items-center gap-2 rounded-full bg-chip px-3.25 text-ink2"><Icon name="magnifying-glass" size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t`Search packs, or paste a link to one`} className="min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-ink2" /></label>
        {pasted && <button type="button" onClick={() => { setQuery(""); setOpenUri(pasted); }} className="mt-3 min-h-11 w-full rounded-full bg-accent text-[14px] font-semibold text-white"><Trans>Open this pack</Trans></button>}
      </div>
      {loading && <p className="px-5 py-10 text-center text-sm text-ink2"><Trans>Loading packs…</Trans></p>}
      {!query && <PacksWithMe onOpen={setOpenUri} own={own} />}
      {!loading && lists.yours.length > 0 && <>
        <h2 className="mt-5 px-5 pb-2 font-mono text-[11px] uppercase tracking-[0.054em] text-ink2"><Trans>Your packs</Trans></h2>
        <div>{lists.yours.map((pack) => <PackRow key={pack.uri} pack={pack} onOpen={() => setOpenUri(pack.uri)} />)}</div>
      </>}
      {!loading && <>
        <h2 className="mt-5 px-5 pb-2 font-mono text-[11px] uppercase tracking-[0.054em] text-ink2">{query ? t`Results` : t`For your interests`}</h2>
        {lists.others.length
          ? <div>{lists.others.map((pack) => <PackRow key={pack.uri} pack={pack} onOpen={() => setOpenUri(pack.uri)} />)}</div>
          : <p className="px-5 py-6 text-center text-sm text-ink2">{searching ? t`Searching…` : (query ? found?.words === words && found.problem : problem) || (query ? t`No starter packs match that search.` : t`No packs match your interests yet. Packs show up here as people publish them.`)}</p>}
      </>}
    </Screen>
  );
}

export default PacksPage;
