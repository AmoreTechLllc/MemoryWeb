import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import Avatar from "../../components/ui/Avatar";
import Icon from "../../components/ui/Icon";
import Screen from "../../components/Screen";
import { useBackLayer } from "../../lib/backButton";
import { goBack } from "../../lib/nav";
import { getPlatform } from "../../lib/platform";
import { MemoryApiRequestError } from "../../lib/api/client";
import { followActor } from "../../lib/api/onboarding";
import { fetchSavedFeeds, savedFeedType, setFeedPinned } from "../../lib/api/savedFeeds";
import {
  feedLabel,
  fetchOwnStarterPacks,
  fetchPackSuggestions,
  packPeople,
  viewStarterPack,
  type OwnStarterPack,
  type PackPerson,
  type PackSuggestion,
  type StarterPackView,
} from "../../lib/api/starterPacks";

type Tab = "Posts" | "People" | "Feeds";
type ListedPack = { uri: string; name: string; description: string | null; avatar: string | null; by: string | null; members: number | null; tags: string[] };

// Pins were kept on the device before they were saved with the account.
const LEGACY_PINNED_FEEDS_KEY = "paper-pinned-feeds";
const FOLLOW_CONCURRENCY = 4;

function errorText(error: unknown) {
  if (error instanceof MemoryApiRequestError) {
    if (error.status === 404) return "This pack isn't available.";
    if (error.status === 429) return "Too many packs opened in a short time. Try again in a few minutes.";
  }
  return error instanceof Error ? error.message : "Something went wrong.";
}

/**
 * Pinned feeds, saved with the account the way Bluesky saves them, so they show on the Feeds screen and in any
 * Bluesky app signed in to the same Pod. A change shows at once and goes back if the save fails.
 */
function usePinnedFeeds() {
  const [pinned, setPinned] = useState<string[]>([]);
  const [pending, setPending] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  // A pin made before the saved list arrives wins over that (older) list.
  const changed = useRef(false);
  useEffect(() => {
    let active = true;
    localStorage.removeItem(LEGACY_PINNED_FEEDS_KEY);
    fetchSavedFeeds()
      .then((items) => {
        if (active && !changed.current) setPinned(items.filter((item) => item.pinned).map((item) => item.value));
      })
      .catch(() => {
        if (active && !changed.current) setError("Your pinned feeds couldn't be loaded.");
      });
    return () => {
      active = false;
    };
  }, []);
  // Changes go to the server one after another, and only the answer to the last one replaces the list, so an
  // older answer never undoes a pin made after it.
  const queue = useRef<Promise<void>>(Promise.resolve());
  const queued = useRef(0);
  const toggle = useCallback((uri: string, pin: boolean) => {
    changed.current = true;
    setError(null);
    setPending((current) => [...current, uri]);
    setPinned((current) => (pin ? [...new Set([...current, uri])] : current.filter((value) => value !== uri)));
    queued.current += 1;
    const run = async () => {
      try {
        const items = await setFeedPinned(uri, pin);
        if (queued.current === 1) setPinned(items.filter((item) => item.pinned).map((item) => item.value));
      } catch (failure) {
        setPinned((current) => (pin ? current.filter((value) => value !== uri) : [...new Set([...current, uri])]));
        setError(
          failure instanceof MemoryApiRequestError && failure.status === 409
            ? "Pinned feeds need the Bluesky side of your account, which isn't set up yet."
            : `That feed couldn't be ${pin ? "pinned" : "unpinned"}. Try again in a moment.`,
        );
      } finally {
        queued.current -= 1;
        setPending((current) => current.filter((value) => value !== uri));
      }
    };
    queue.current = queue.current.then(run);
    return queue.current;
  }, []);
  return { pinned, pending, error, toggle };
}

function personName(person: PackPerson | undefined, id: string) {
  return person?.displayName || person?.handle || id;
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
        <button type="button" onClick={onBack} aria-label="Back" className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-rule bg-transparent"><Icon name="arrow-left" size={16} /></button>
        {title ? <h2 className="min-w-0 flex-1 text-[15px] font-bold tracking-[-0.01em]">{title}</h2> : <span className="min-w-0 flex-1" />}
        {right}
      </div>
    </header>
  );
}

function PackDetail({ uri, onBack }: { uri: string; onBack: () => void }) {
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
  const { pinned, pending: pinPending, error: pinError, toggle: togglePin } = usePinnedFeeds();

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
  // Only accounts with an ActivityPub address can be followed from Memory for now.
  const followable = useMemo(
    () => (pack?.members ?? []).map((member) => people.get(member.id)).filter((person): person is PackPerson => person?.protocol === "ap"),
    [pack, people],
  );
  // Worked out each time, so people who load later (Try again) can still be followed, one by one or all together.
  const followedAll = followable.length > 0 && followable.every((person) => followed.has(person.id));

  const follow = async (person: PackPerson) => {
    setFollowing((current) => new Set(current).add(person.id));
    try {
      await followActor(person.id);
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
    if (failed) setFollowError(`${failed} ${failed === 1 ? "follow" : "follows"} didn't go through. Follow all again to retry.`);
    else setFollowAllDone(true);
  };

  if (error) return <><Header onBack={onBack} /><Notice icon="warning" title="Can't open this pack" detail={error} /></>;
  if (!pack) return <><Header onBack={onBack} /><p className="px-5 py-10 text-center text-sm text-ink2">Loading the pack…</p></>;

  const curatorHandle = handleText(curator?.handle ?? null);
  return (
    <>
      <Header
        onBack={onBack}
        right={!pack.viewer.isCurator && followable.length > 0 && (
          <button
            type="button"
            disabled={followAllBusy || followedAll}
            onClick={() => void followAll()}
            className={`rounded-full border px-3.25 py-1.5 text-[12px] font-semibold ${followedAll ? "border-rule bg-transparent text-ink2" : "border-accent bg-accent text-white"} disabled:opacity-70`}
          >
            {followedAll ? "Following all" : followAllBusy ? "Following…" : "Follow all"}
          </button>
        )}
      />
      {pack.banner && <div className="mx-3.5 h-28 rounded-[14px] border border-rule bg-cover bg-center" style={{ backgroundImage: `url("${pack.banner}")` }} role="img" aria-label="Pack banner" />}
      <div className="px-5 pb-4 pt-3">
        <div className="flex items-end gap-3.5">
          {pack.avatar
            ? <div className="h-16 w-16 shrink-0 rounded-[15px] border border-rule bg-cover bg-center shadow-lg" style={{ backgroundImage: `url("${pack.avatar}")` }} role="img" aria-label="Pack picture" />
            : <span className="grid h-16 w-16 shrink-0 place-items-center rounded-[15px] border border-rule bg-chip text-ink2"><Icon name="users-three" size={26} /></span>}
          <h1 className="min-w-0 flex-1 pb-0.5 font-serif text-[26px] font-bold leading-[1.1] tracking-[-0.022em]">{pack.name}</h1>
        </div>
        <div className="mt-3 flex items-center gap-2">
          <Avatar name={personName(curator, pack.curator)} src={curator?.avatarUrl ?? undefined} size={22} />
          <span className="min-w-0 truncate font-mono text-[11px] uppercase tracking-[0.041em] text-ink2">Starter pack by {curatorHandle ?? personName(curator, pack.curator)}</span>
        </div>
        {pack.description && <p className="mt-3 whitespace-pre-line text-[13.5px] leading-normal text-ink/90">{pack.description}</p>}
        {followError && <p role="alert" className="mt-3 text-[12.5px] text-danger">{followError}</p>}
      </div>
      <div role="tablist" aria-label="Starter pack contents" className="flex gap-2 border-b border-rule px-5">
        {tabs.map((item) => <button key={item} type="button" role="tab" aria-selected={tab === item} onClick={() => setTab(item)} className={`flex-1 border-b-2 py-2.75 font-mono text-[11px] uppercase tracking-[0.045em] ${tab === item ? "border-ink font-semibold text-ink" : "border-transparent font-medium text-ink2"}`}>{item}</button>)}
      </div>
      {tab === "People" && missing.length > 0 && (
        <div role="status" className="flex items-center gap-3 border-b border-rule bg-surface px-5 py-3 text-[12.5px] text-ink2">
          <span className="min-w-0 flex-1">{missing.length === 1 ? "1 person couldn't be loaded." : `${missing.length} people couldn't be loaded.`}</span>
          <button type="button" disabled={retrying} onClick={() => void retryMissing()} className="shrink-0 rounded-full border border-rule px-3 py-1 font-semibold text-ink disabled:opacity-70">{retrying ? "Trying…" : "Try again"}</button>
        </div>
      )}
      {tab === "People" && (
        <div className="flex flex-col gap-px border-b border-rule bg-rule">
          {pack.members.map(({ id }) => {
            const person = people.get(id);
            const isFollowed = followed.has(id);
            const canFollow = person?.protocol === "ap" && !pack.viewer.isCurator;
            return (
              <article key={id} className="bg-surface px-5 py-3.5">
                <div className="flex items-start gap-3">
                  <Avatar name={personName(person, id)} src={person?.avatarUrl ?? undefined} size={42} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14.5px] font-semibold">{personName(person, id)}</p>
                    {person?.handle && <p className="truncate text-[12.5px] text-ink2">{handleText(person.handle)}</p>}
                    {person?.summary && <p className="mt-1.5 line-clamp-3 text-[13px] leading-snug text-ink/90">{person.summary}</p>}
                  </div>
                  {/* The single follow button goes away for everyone Follow all followed. */}
                  {canFollow && !(followAllDone && isFollowed) && (
                    <button
                      type="button"
                      aria-label={isFollowed ? `Following ${personName(person, id)}` : `Follow ${personName(person, id)}`}
                      disabled={isFollowed || following.has(id) || followAllBusy}
                      onClick={() => {
                        if (!person) return;
                        setFollowError(null);
                        void follow(person).then((ok) => {
                          if (!ok) setFollowError(`Following ${personName(person, id)} didn't go through. Try again.`);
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
          {pack.members.length === 0 && <p className="bg-surface px-5 py-8 text-center text-sm text-ink2">Nobody in this pack can be shown to you.</p>}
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
                <span className="grid h-10.5 w-10.5 flex-none place-items-center rounded-[11px] border border-rule bg-chip text-ink2"><Icon name="rss" size={18} /></span>
                <p className="min-w-0 flex-1 truncate text-[14px] font-semibold capitalize">{feedLabel(feed)}</p>
                {canPin && (
                  <button type="button" aria-pressed={isPinned} disabled={pinPending.includes(feed)} onClick={() => void togglePin(feed, !isPinned)} className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-semibold disabled:opacity-60 ${isPinned ? "border-rule text-ink2" : "border-accent bg-accent text-white"}`}>
                    <Icon name="push-pin" size={13} />{isPinned ? "Unpin" : "Pin"}
                  </button>
                )}
              </article>
            );
          })}
        </div>
      )}
      {tab === "Posts" && <Notice icon="chat-teardrop-text" title="Posts are coming" detail="Recent posts from this pack's people will show here once Memory can read them." />}
      <div className="px-5 pb-8 pt-4.5 font-mono text-[11px] uppercase tracking-[0.045em] text-ink2">
        {pack.memberCount} accounts{pack.feeds.length ? ` · ${pack.feeds.length} feeds` : ""}{pack.complete ? "" : " · some people couldn't be checked just now"}
      </div>
    </>
  );
}

function PackRow({ pack, onOpen }: { pack: ListedPack; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className="block w-full border-b border-rule px-5 py-4 text-left">
      <span className="flex items-start gap-3.25">
        {pack.avatar
          ? <span className="h-13 w-13 flex-none rounded-[13px] border border-rule bg-cover bg-center" style={{ backgroundImage: `url("${pack.avatar}")` }} />
          : <span className="grid h-13 w-13 flex-none place-items-center rounded-[13px] border border-rule bg-chip text-ink2"><Icon name="users-three" size={22} /></span>}
        <span className="min-w-0 flex-1">
          <span className="block font-serif text-[20px] font-semibold leading-[1.15] tracking-[-0.018em]">{pack.name}</span>
          {pack.by && <span className="mt-1 block truncate font-mono text-[11px] uppercase tracking-[0.041em] text-ink2">Starter pack by {pack.by}</span>}
        </span>
      </span>
      {pack.description && <span className="mt-2.5 line-clamp-3 block text-[13.5px] leading-normal text-ink/90">{pack.description}</span>}
      <span className="mt-2.5 block text-[12px] text-ink2">
        {pack.members !== null ? `${pack.members} accounts` : "Starter pack"}{pack.tags.length ? ` · #${pack.tags.slice(0, 3).join(" #")}` : ""}
      </span>
    </button>
  );
}

export function PacksPage() {
  const [openUri, setOpenUri] = useState<string | null>(null);
  const [suggested, setSuggested] = useState<PackSuggestion[] | null>(null);
  const [own, setOwn] = useState<OwnStarterPack[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    let live = true;
    fetchPackSuggestions().then((packs) => { if (live) setSuggested(packs); }).catch((error) => { if (live) { setSuggested([]); setProblem(errorText(error)); } });
    fetchOwnStarterPacks().then((packs) => { if (live) setOwn(packs); }).catch(() => { if (live) setOwn([]); });
    return () => { live = false; };
  }, []);

  const lists = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const matches = (pack: ListedPack) => !needle || `${pack.name} ${pack.description ?? ""} ${pack.by ?? ""} ${pack.tags.join(" ")}`.toLowerCase().includes(needle);
    const yours: ListedPack[] = (own ?? []).filter((pack): pack is OwnStarterPack & { uri: string } => Boolean(pack.uri)).map((pack) => ({
      uri: pack.uri, name: pack.name, description: pack.description, avatar: pack.avatar, by: null,
      members: Array.isArray(pack.members) ? pack.members.length : null, tags: [],
    }));
    const forYou: ListedPack[] = (suggested ?? []).map((pack) => ({
      uri: pack.uri, name: pack.name, description: pack.description, avatar: null, by: handleText(pack.curatorHandle), members: pack.members, tags: pack.tags,
    }));
    return { yours: yours.filter(matches), forYou: forYou.filter(matches) };
  }, [own, suggested, query]);

  useBackLayer(openUri !== null, () => setOpenUri(null));

  // One Screen for the list and an open pack. Framework7 loses track of the
  // page if its element is replaced while it's open.
  if (openUri) return <Screen ownHeader><PackDetail key={openUri} uri={openUri} onBack={() => setOpenUri(null)} /></Screen>;

  const loading = suggested === null || own === null;
  return (
    <Screen ownHeader>
      <Header onBack={() => goBack("/")} title="Starter packs" />
      <div className="border-b border-rule px-5 pb-4 pt-0.5">
        <h1 className="font-serif text-[31px] font-semibold leading-tight tracking-tight">Starter packs</h1>
        <p className="mt-2 text-[13.5px] leading-relaxed">A pack is a list someone keeps by hand: the accounts and feeds they would hand a newcomer. Follow the whole thing, or open it and take what you want.</p>
        <label className="mt-3.5 flex h-9.5 items-center gap-2 rounded-full bg-chip px-3.25 text-ink2"><Icon name="magnifying-glass" size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search packs by topic or person" className="min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-ink2" /></label>
      </div>
      {loading && <p className="px-5 py-10 text-center text-sm text-ink2">Loading packs…</p>}
      {!loading && lists.yours.length > 0 && <>
        <h2 className="mt-5 px-5 pb-2 font-mono text-[11px] uppercase tracking-[0.054em] text-ink2">Your packs</h2>
        <div>{lists.yours.map((pack) => <PackRow key={pack.uri} pack={pack} onOpen={() => setOpenUri(pack.uri)} />)}</div>
      </>}
      {!loading && <>
        <h2 className="mt-5 px-5 pb-2 font-mono text-[11px] uppercase tracking-[0.054em] text-ink2">For your interests</h2>
        {lists.forYou.length
          ? <div>{lists.forYou.map((pack) => <PackRow key={pack.uri} pack={pack} onOpen={() => setOpenUri(pack.uri)} />)}</div>
          : <p className="px-5 py-6 text-center text-sm text-ink2">{problem ?? (query ? "No starter packs match that search." : "No packs match your interests yet. Packs show up here as people publish them.")}</p>}
      </>}
    </Screen>
  );
}

export default PacksPage;
