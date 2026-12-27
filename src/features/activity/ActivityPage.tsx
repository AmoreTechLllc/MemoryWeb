import { plural, t } from "@lingui/core/macro";
import { Plural, Trans } from "@lingui/react/macro";
import { useCallback, useEffect, useRef, useState } from "react";
import Avatar from "../../components/ui/Avatar";
import FollowButton from "../../components/FollowButton";
import Icon from "../../components/ui/Icon";
import Screen from "../../components/Screen";
import { personPath } from "../../lib/api/accounts";
import { askRelationships, useRelationship } from "../../lib/api/follows";
import { markFeedsStale } from "../../lib/api/feed";
import { toggleFollow } from "../../lib/api/pageAuthors";
import { toast } from "../../lib/toast";
import { useShell } from "../../components/shell";
import { designAvatar } from "../../lib/designAssets";
import { go } from "../../lib/nav";
import { lookData } from "../../lib/quickLook";
import { followRequests, useFollowRequests } from "../../lib/followRequests";
import { useSettingEnabled, useStoredSetting } from "../../lib/settings";
import { MemoryApiRequestError } from "../../lib/api/client";
import { readApiSession, useSignedInUserId } from "../../lib/api/session";
import { ACTIVITY_CHANGED_EVENT, fetchActivity, markActivityRead, type ActivityKind, type LiveActivityItem } from "../../lib/api/activity";
import { useKeywordFiltersVersion } from "../../lib/api/keywordFilterSync";
import { answeredBy } from "../../lib/api/feed";
import ReplyTo from "../../components/ReplyTo";
import { foldedNames, placeReplyTo } from "../../lib/replyContext";
import { notificationFilterOf } from "../../lib/keywordFilters";
import { formatLocale } from "../../lib/i18n/format";
import { named } from "../../lib/i18n/named";

type Section = "Today" | "This week" | "Earlier";
type Person = { id?: string; name: string; handle: string | null; src?: string };

// One row as the screen draws it, from Paper's samples (signed out) or the account's live activity (signed in).
type ActivityRow = {
  id: string;
  /** The newest notification in the row: a row read on this screen shows unread again once a newer one joins. */
  latestId: string;
  section: Section;
  kind: ActivityKind;
  people: Person[];
  /** How many people or notifications the row stands for (more than people when the sample is cut). */
  total: number;
  when: string;
  unread: boolean;
  emoji?: string;
  emojiUrl?: string | null;
  reply?: string | null;
  /** Whom their post answers, when that isn't the account. */
  replyTo?: { name: string; id?: string };
  post?: string | null;
  warning?: string | null;
  via?: { type: string; name: string; by: string };
  open: () => void;
};

type SampleItem = {
  id: string;
  section: "Today" | "This week";
  kind: ActivityKind;
  people: string[];
  when: string;
  unread?: boolean;
  emoji?: string;
  reply?: string;
  post?: string;
  postId?: string;
  via?: { type: string; name: string; by: string };
};

const activityItems: SampleItem[] = [
  { id: "a1", section: "Today", kind: "react", emoji: "🌊", people: ["Wayne Tsai", "Priya Raman", "Ines Whitlock", "Kenji Alvarez", "Della Nwankwo", "Sam Idris", "Theo Ruiz", "Leticia Gonzales"], when: "12 min", unread: true, post: "Low water at Denge, 5:40am. The shingle still holds yesterday’s heat. #dungeness", postId: "mara-profile-1" },
  { id: "a2", section: "Today", kind: "reply", people: ["Wayne Tsai"], when: "14 min", unread: true, reply: "Age still matters past about fifteen years, cold-stored or not. The base fogs regardless.", post: "Shot a roll of 2009 Portra at box speed. Results tomorrow. #expiredfilm", postId: "p20" },
  { id: "a2b", section: "Today", kind: "accepted", people: ["Ines Whitlock"], when: "40 min", unread: true },
  { id: "a3", section: "Today", kind: "follow", people: ["Dana Ferreira", "Gus Pyle", "Kenji Alvarez"], when: "1 hr", unread: true, via: { type: "Starter Pack", name: "Coastal Film Shooters", by: "Priya Raman" } },
  { id: "a4", section: "Today", kind: "quote", people: ["Priya Raman"], when: "2 hr", unread: true, reply: "This is the wall I keep meaning to build. Proofs as a calendar.", post: "Six months of contact sheets on one wall, finally in order.", postId: "p20" },
  { id: "a5", section: "Today", kind: "repost", people: ["Leticia Gonzales", "Sam Idris", "Theo Ruiz"], when: "3 hr", unread: true, post: "Tide tables for the week. Springs on Thursday, so the far groynes are walkable before 7.", postId: "p7" },
  { id: "a6", section: "This week", kind: "reply", people: ["Sam Idris"], when: "Mon", reply: "Changed my mind on this. The harbour numbers only work if the second phase happens.", post: "The harbour plan reads better than it costs.", postId: "p21" },
  { id: "a6b", section: "This week", kind: "accepted", people: ["Leticia Gonzales"], when: "Mon" },
  { id: "a7", section: "This week", kind: "react", emoji: "👏", people: ["Sam Idris", "Theo Ruiz"], when: "Mon", post: "The power station from the shingle, nobody else out.", postId: "mara-profile-1" },
  { id: "a8", section: "This week", kind: "mention", people: ["Leticia Gonzales"], when: "Sun", reply: "@mara you were right about the tide flats. They flood from the east first.", postId: "p35" },
  { id: "a9", section: "This week", kind: "follow", people: ["Ines Whitlock"], when: "Sat", via: { type: "Collection", name: "Kent Shoreline Photographers", by: "Leticia Gonzales" } },
];

/** What they did, after the name or names; `n` is how many people did it. */
const activityCopy: Record<ActivityKind, (n: number) => string> = {
  react: (n) => plural(n, { one: "reacted to your post", other: "reacted to your post" }),
  reply: (n) => plural(n, { one: "replied to your post", other: "replied to your post" }),
  follow: (n) => plural(n, { one: "followed you", other: "followed you" }),
  accepted: (n) => plural(n, { one: "accepted your follow request", other: "accepted your follow request" }),
  quote: (n) => plural(n, { one: "quoted your post", other: "quoted your post" }),
  repost: (n) => plural(n, { one: "reposted your post", other: "reposted your post" }),
  mention: (n) => plural(n, { one: "mentioned you", other: "mentioned you" }),
  post: (n) => plural(n, { one: "posted", other: "posted" }),
};

const activityIcon: Record<ActivityKind, string> = {
  react: "hand-heart",
  reply: "chat-teardrop-text",
  follow: "user-plus",
  accepted: "user-check",
  quote: "quotes",
  repost: "repeat",
  mention: "at",
  post: "bell",
};

const activityHandles: Record<string, string> = {
  "Wayne Tsai": "@waynetsai@thelongshore.org",
  "Priya Raman": "@priyaraman.photo",
  "Ines Whitlock": "@ines@photog.social",
  "Kenji Alvarez": "@kenji.bsky.social",
  "Della Nwankwo": "@della@photog.social",
  "Sam Idris": "@sam.harbourreview.org",
  "Theo Ruiz": "@theoruiz.dev",
  "Leticia Gonzales": "@leticia.bsky.social",
  "Dana Ferreira": "@dana@writing.exposed",
  "Gus Pyle": "@guspyle.bsky.social",
};
const alertPreferenceByName: Record<string, string> = { "Ines Whitlock": "@ines@photog.social", "Wayne Tsai": "@wayne", "Priya Raman": "@priya" };

const DAY_MS = 24 * 60 * 60 * 1000;

function sectionOf(at: Date, now: Date): Section {
  if (at.toDateString() === now.toDateString()) return "Today";
  return now.getTime() - at.getTime() < 7 * DAY_MS ? "This week" : "Earlier";
}

function whenOf(at: Date, now: Date): string {
  const minutes = Math.max(0, Math.round((now.getTime() - at.getTime()) / 60000));
  if (minutes < 60) return t`${Math.max(1, minutes)} min`;
  if (minutes < 24 * 60) return t`${Math.round(minutes / 60)} hr`;
  if (now.getTime() - at.getTime() < 7 * DAY_MS) return at.toLocaleDateString(formatLocale(), { weekday: "short" });
  return at.toLocaleDateString(formatLocale(), { month: "short", day: "numeric" });
}

function openThread(uri: string | null | undefined) {
  if (uri) go(`/thread/?uri=${encodeURIComponent(uri)}`);
}

/** Someone's name and handle; never their DID, which is an address and names nobody. */
function shownAs({ name, handle }: { name: string; handle: string | null }) {
  const shown = handle && !/^@?did:/.test(handle) ? handle : null;
  return { name: name && !name.startsWith("did:") ? name : shown?.replace(/^@/, "") || t`Bluesky account`, handle: shown };
}

const isLoneFollower = (row: ActivityRow) => row.kind === "follow" && row.people.length === 1 && row.total === 1;

function liveRow(item: LiveActivityItem, now: Date): ActivityRow {
  const at = new Date(item.latestAt);
  const theirs = item.kind === "reply" || item.kind === "quote" || item.kind === "mention" || item.kind === "post";
  // "Replied to your post" says it already.
  const above = item.kind === "reply" ? null : placeReplyTo(item.place);
  const answered = above && answeredBy(above);
  const grouped = item.kind === "follow" || item.kind === "react" || item.kind === "repost";
  return {
    id: item.id,
    latestId: item.latestId,
    section: sectionOf(at, now),
    kind: item.kind,
    people: item.people.map((person) => ({ id: person.id, ...shownAs(person), src: person.avatarUrl ?? undefined })),
    total: grouped ? Math.max(item.people.length, item.count) : item.people.length,
    when: whenOf(at, now),
    unread: item.unreadCount > 0,
    emoji: item.emoji?.name,
    emojiUrl: item.emoji?.url,
    reply: item.text && foldedNames(item.text, item.place),
    replyTo: answered ? { name: answered.name, id: answered.id } : undefined,
    post: item.post?.text ?? null,
    warning: item.warning,
    open: () => {
      const [person] = item.people;
      if (item.kind === "follow" || item.kind === "accepted") { if (person?.id) go(personPath(person.id)); }
      else openThread(theirs ? item.statusUri ?? item.post?.uri : item.post?.uri);
    },
  };
}

function sampleRow(item: SampleItem): ActivityRow {
  return {
    id: item.id,
    latestId: item.id,
    section: item.section,
    kind: item.kind,
    people: item.people.map((name) => ({ name, handle: activityHandles[name] ?? null, src: designAvatar(name) })),
    total: item.people.length,
    when: item.when,
    unread: item.unread === true,
    emoji: item.emoji,
    reply: item.reply,
    post: item.post,
    via: item.via,
    open: () => {
      if (item.kind === "follow" || item.kind === "accepted") go("/activity/profile/");
      else if (item.postId) go(`/activity/post/${item.postId}/`);
    },
  };
}

type LiveState = {
  status: "loading" | "ready" | "error" | "signed-out" | "unavailable";
  items: LiveActivityItem[];
  nextMaxId: string | null;
  error?: string;
};

/** Adds a page to what is shown; a group that a page edge split merges into its first part. */
function mergePage(items: LiveActivityItem[], page: LiveActivityItem[]) {
  const merged = [...items];
  for (const item of page) {
    const index = merged.findIndex((existing) => existing.id === item.id);
    if (index === -1) {
      merged.push(item);
      continue;
    }
    const first = merged[index];
    merged[index] = {
      ...first,
      count: Math.max(first.count, item.count),
      people: [...first.people, ...item.people.filter((person) => !first.people.some((known) => known.id === person.id))],
    };
  }
  return merged;
}

/** The account's live activity: first page on open, more on scroll, again on pull. */
function useLiveActivity(accountId: number | null) {
  const [state, setState] = useState<LiveState>({ status: "loading", items: [], nextMaxId: null });
  const busy = useRef(false);
  const nextMaxId = useRef<string | null>(null);
  // Bumped when the account changes: an answer for an earlier account is dropped, and doesn't hold up the new one.
  const generation = useRef(0);
  // The read marker this screen saved for the account: a page asked for before it was saved can arrive after, with
  // counts from before; whatever the marker covers is read.
  const savedMarker = useRef<bigint>(0n);

  // A live change that came while a page was loading: read the top again once that load is done.
  const changedMeanwhile = useRef(false);

  const load = useCallback(async (more: boolean, top = false) => {
    if (accountId === null || (more && !nextMaxId.current)) return;
    if (busy.current) {
      if (top) changedMeanwhile.current = true;
      return;
    }
    const asked = generation.current;
    busy.current = true;
    try {
      const page = await fetchActivity(more ? nextMaxId.current : null);
      if (asked !== generation.current) return;
      const items = readUpTo(page.items, savedMarker.current);
      if (top) {
        // New activity: the list starts again from the newest page. Pages read before could have a gap above them,
        // and older read counts; reading them again by scrolling gives what the Pod has now.
        nextMaxId.current = page.nextMaxId;
        setState({ status: "ready", items, nextMaxId: page.nextMaxId });
        return;
      }
      nextMaxId.current = page.nextMaxId;
      setState((current) => ({ status: "ready", items: more ? mergePage(current.items, items) : items, nextMaxId: page.nextMaxId }));
    } catch (error) {
      if (asked !== generation.current) return;
      const status: LiveState["status"] = error instanceof MemoryApiRequestError && error.status === 401 ? "signed-out"
        : error instanceof MemoryApiRequestError && error.code === "POD_NOTIFICATIONS_UNAVAILABLE" ? "unavailable" : "error";
      // A page after the first that fails leaves what is shown; the next scroll tries again.
      setState((current) => (more && current.status === "ready" ? current : { status, items: [], nextMaxId: null, error: error instanceof Error ? error.message : undefined }));
    } finally {
      if (asked === generation.current) {
        busy.current = false;
        if (changedMeanwhile.current) {
          changedMeanwhile.current = false;
          void load(false, true);
        }
      }
    }
  }, [accountId]);

  // Live word from the Pod that something changed: read the top again.
  useEffect(() => {
    if (accountId === null) return;
    const onChange = () => void load(false, true);
    window.addEventListener(ACTIVITY_CHANGED_EVENT, onChange);
    return () => window.removeEventListener(ACTIVITY_CHANGED_EVENT, onChange);
  }, [accountId, load]);

  useEffect(() => {
    if (accountId === null) return;
    generation.current += 1;
    busy.current = false;
    nextMaxId.current = null;
    savedMarker.current = 0n;
    setState({ status: "loading", items: [], nextMaxId: null });
    void load(false);
  }, [accountId, load]);

  /** After the Pod saved the read marker: what it covers reads as read, now and on pages that arrive later. */
  const markedRead = (marker: string) => {
    const id = BigInt(marker);
    if (id > savedMarker.current) savedMarker.current = id;
    setState((current) => ({ ...current, items: readUpTo(current.items, savedMarker.current) }));
  };

  return {
    state,
    markedRead,
    loadMore: () => void load(true),
    refresh: (done?: () => void) => void load(false).finally(() => done?.()),
  };
}

/** Groups whose newest notification the read marker covers are read. */
function readUpTo(items: LiveActivityItem[], marker: bigint) {
  if (marker === 0n) return items;
  return items.map((item) => (BigInt(item.latestId) <= marker ? { ...item, unreadCount: 0 } : item));
}

function Notice({ icon, title, detail, action }: { icon: string; title: string; detail: string; action?: { label: string; onClick: () => void } }) {
  return (
    <div className="mx-5 my-8 flex flex-col items-center rounded-2xl border border-rule bg-surface px-6 py-8 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-full bg-chip text-ink2"><Icon name={icon} size={24} /></span>
      <h2 className="mt-4 font-serif text-xl font-semibold">{title}</h2>
      <p className="mt-1 max-w-70 text-sm leading-relaxed text-ink2">{detail}</p>
      {action && <button type="button" onClick={action.onClick} className="mt-4 rounded-full border border-rule px-4 py-2 text-[13px] font-semibold text-ink">{action.label}</button>}
    </div>
  );
}

/** The follow button for a real account: nothing until it is known whether the account follows them. */
function LiveFollowButton({ id, name, back }: { id: string | undefined; name: string; back: boolean }) {
  const state = useRelationship(id);
  const [busy, setBusy] = useState(false);
  if (!id || !state) return <span className="h-9.5 w-9.5 flex-none" />;
  if (state.isSelf) return null;
  const press = async () => {
    setBusy(true);
    try {
      await toggleFollow({ id }, state);
      markFeedsStale();
    } catch (error) {
      toast(error instanceof MemoryApiRequestError && error.message ? error.message : state.following ? t`Couldn’t unfollow. Try again.` : t`Couldn’t follow. Try again.`);
    } finally {
      setBusy(false);
    }
  };
  return <FollowButton name={name} state={state} back={back} busy={busy} onPress={() => void press()} />;
}

export default function ActivityPage() {
  const { openDrawer } = useShell();
  // Signed in, Activity shows the account's live activity; signed out, Paper's samples (as Home does).
  const accountId = useSignedInUserId();
  const live = accountId !== null;
  const { state, markedRead, loadMore, refresh } = useLiveActivity(accountId);
  // Rows read on this screen, by row and the newest notification it held then, for this account only.
  const [readState, setReadState] = useState<{ account: number | null; rows: Record<string, string> }>({ account: accountId, rows: {} });
  const read = readState.account === accountId ? readState.rows : {};
  const markRowsRead = (rows: ActivityRow[]) =>
    setReadState((current) => ({ account: accountId, rows: { ...(current.account === accountId ? current.rows : {}), ...Object.fromEntries(rows.map((row) => [row.id, row.latestId])) } }));
  // Filtered replies shown on this screen, by row, its newest notification and the warning shown: a new warning or a
  // newer notification in the row covers it again.
  const [revealed, setRevealed] = useState<string[]>([]);
  const revealKey = (row: ActivityRow) => `${accountId ?? ""} ${row.id} ${row.latestId} ${row.warning ?? ""}`;
  const [expanded, setExpanded] = useState<string[]>([]);
  const [following, setFollowing] = useState<string[]>(["Kenji Alvarez", "Theo Ruiz"]);
  const toggleSample = (name: string) => setFollowing((current) => (current.includes(name) ? current.filter((one) => one !== name) : [...current, name]));
  const { states: requestStates, pending: pendingRequests } = useFollowRequests();
  const requestsEnabled = useSettingEnabled("approve-followers", true);
  const alertAccountSnapshot = useStoredSetting("paper-alert-accounts", "");
  let alertPreferences: Record<string, boolean> = {};
  try {
    const parsed: unknown = JSON.parse(alertAccountSnapshot);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) alertPreferences = parsed as Record<string, boolean>;
  } catch { /* Unconfigured alert preferences leave the activity list unchanged. */ }

  const now = new Date();
  // The account's keyword filters, applied here on the device (the Pod can't read private ones): a hide filter
  // leaves someone's words out, any other puts them behind a warning.
  useKeywordFiltersVersion();
  const rows: ActivityRow[] = live
    ? state.items.flatMap((item) => {
      const match = notificationFilterOf(item.text);
      if (match?.hide) return [];
      return [liveRow(match && !item.warning ? { ...item, warning: match.title } : item, now)];
    })
    : activityItems.map(sampleRow);
  // People whose alerts are turned off in Settings are left out of their rows.
  const visibleRows = rows.map((row) => ({
    ...row,
    people: row.people.filter((person) => {
      // Signed in, the bell's list lives on the Pod; the sample switches only shape the sample list.
      if (live) return true;
      const handle = alertPreferenceByName[person.name];
      return !handle || alertPreferences[handle] !== false;
    }),
  })).filter((row) => row.people.length > 0);
  const sections = (["Today", "This week", "Earlier"] as const).filter((section) => visibleRows.some((row) => row.section === section));

  // Who has a follow button on screen: a lone new follower, and everyone in an opened row.
  const buttonIds = live ? visibleRows.flatMap((row) => (isLoneFollower(row) || expanded.includes(row.id) ? row.people.flatMap(({ id }) => id ?? []) : [])) : [];
  const buttonKey = buttonIds.join("\n");
  useEffect(() => {
    if (buttonKey) void askRelationships(buttonKey.split("\n"));
  }, [buttonKey, state.items]);

  const markAllRead = () => {
    markRowsRead(visibleRows.filter((row) => row.unread));
    if (!live || state.items.length === 0) return;
    // The Pod keeps one marker: read up to the newest notification shown.
    const newest = state.items.reduce((max, item) => (BigInt(item.latestId) > BigInt(max) ? item.latestId : max), state.items[0].latestId);
    const askedFor = accountId;
    markActivityRead(newest)
      .then(() => {
        // Only what the marker covers is read (now and on pages still on their way), and only for the account that
        // asked: a refresh in between can have brought newer notifications, and the account can have changed.
        if ((readApiSession()?.user.id ?? null) !== askedFor) return;
        markedRead(newest);
      })
      .catch(() => setReadState({ account: askedFor, rows: {} }));
  };

  const openActivity = (row: ActivityRow) => {
    markRowsRead([row]);
    row.open();
  };

  const liveStatus = live && state.status !== "ready" ? state.status : null;

  return (
    <Screen
      ownHeader
      contentClassName="p-0 pb-[calc(68px+env(safe-area-inset-bottom))]"
      // Always on: Framework7 sets these up once, and signing in can come later. Both do nothing while signed out.
      onPullRefresh={(done) => { if (live) refresh(done); else done(); }}
      onReachEnd={() => { if (live) loadMore(); }}
    >
      <header className="flex items-center justify-between gap-3 px-5 pb-3 pt-[calc(env(safe-area-inset-top)+6px)]">
        <button type="button" aria-label={t`Open menu`} onClick={openDrawer} className="grid h-8.5 w-8.5 place-items-center rounded-full bg-chip"><Icon name="sidebar-simple" size={17}/></button>
        <h1 className="font-serif text-[28px] font-semibold tracking-[-0.02em]"><Trans>Activity.</Trans></h1>
        <button type="button" onClick={markAllRead} className="rounded-full border border-rule bg-surface px-3.5 py-2 text-[12px] font-semibold text-ink"><Trans>Mark all read</Trans></button>
      </header>

      {!live && requestsEnabled && pendingRequests > 0 && <button type="button" onClick={() => go("/requests/")} className="flex w-full items-center gap-3 border-y border-rule bg-surface px-5 py-3 text-left transition-colors active:bg-chip">
        <span className="flex shrink-0 pl-2">{followRequests.filter((request) => !requestStates[request.id]).slice(0, 3).map((request, index) => <span key={request.id} className={`relative rounded-full border-2 border-surface ${index ? "-ml-2" : ""}`} style={{ zIndex: 3 - index }}><Avatar name={request.name} src={designAvatar(request.name)} size={30}/></span>)}</span>
        <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold"><Trans>Follow requests</Trans></span><span className="block truncate text-[13px] text-ink2"><Plural value={pendingRequests} one="# person wants to follow you" other="# people want to follow you"/>{followRequests.some((request) => request.alreadyFollowing && !requestStates[request.id]) ? t` · 1 you follow` : ""}</span></span>
        <Icon name="caret-right" size={16} className="shrink-0 text-ink2"/>
      </button>}

      {liveStatus === "loading" && <p className="px-5 py-10 text-center text-sm text-ink2"><Trans>Loading activity…</Trans></p>}
      {liveStatus === "signed-out" && <Notice icon="lock-key" title={t`You're signed out`} detail={t`Your session ended. Sign in again to see your activity.`} action={{ label: t`Sign in`, onClick: () => window.dispatchEvent(new Event("paper:sign-in")) }} />}
      {liveStatus === "unavailable" && <Notice icon="bell-slash" title={t`No activity list yet`} detail={t`Your Pod provider doesn't keep a notification list yet.`} />}
      {liveStatus === "error" && <Notice icon="warning" title={t`Can't load your activity`} detail={state.error ?? t`Something went wrong.`} action={{ label: t`Try again`, onClick: () => refresh() }} />}
      {live && state.status === "ready" && visibleRows.length === 0 && <Notice icon="bell" title={t`Nothing yet`} detail={t`Likes, replies, follows and mentions from the fediverse and Bluesky show up here.`} />}

      {sections.map((section) => <section key={section}>
        <h2 className="border-b border-rule px-5 pb-2 pt-4 font-mono text-[11px] uppercase tracking-wider text-ink2">{named(section)}</h2>
        <div>
          {visibleRows.filter((row) => row.section === section).map((row) => {
            const grouped = row.kind === "react" || row.kind === "repost" || row.kind === "follow";
            const isExpanded = expanded.includes(row.id);
            const total = Math.max(row.total, row.people.length);
            const others = total - 1;
            const hidden = Boolean(row.warning) && !revealed.includes(revealKey(row));
            const kindColor = row.kind === "reply" || row.kind === "quote" || row.kind === "mention" || row.kind === "post" ? "text-ink2" : row.kind === "repost" || row.kind === "accepted" ? "text-[#43815f]" : "text-accent";
            return <article key={row.id} onClick={() => openActivity(row)} className="flex cursor-pointer items-start gap-2 border-b border-hair bg-surface py-3 pl-0 pr-5">
              <div className="flex w-5.5 flex-none justify-center pt-3"><span className={`h-1.75 w-1.75 rounded-full ${row.unread && read[row.id] !== row.latestId ? "bg-accent" : "bg-transparent"}`}/></div>
              <div className={`flex h-7.5 w-6.5 flex-none items-center justify-center ${kindColor}`}>
                {row.emojiUrl ? <img src={row.emojiUrl} alt={row.emoji ?? ""} className="h-[17px] w-[17px] object-contain"/> : row.emoji ? <span className="text-[17px] leading-none">{row.emoji}</span> : <Icon name={activityIcon[row.kind]} size={18} filled={row.kind === "follow"}/>}
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-1.75">
                {grouped && <div className="flex items-center">
                  {row.people.slice(0, 5).map((person, index) => <button key={`${person.name}-${index}`} type="button" aria-label={t`Open ${person.name}`} onClick={(event) => { event.stopPropagation(); go(live && person.id ? personPath(person.id) : "/profile/"); }} data-look={live && person.id ? lookData({ kind: "person", id: person.id }) : undefined} className={`relative h-7.5 w-7.5 shrink-0 overflow-hidden rounded-full border-2 border-surface ${index ? "-ml-1.75" : ""}`}><Avatar name={person.name} src={person.src} size={30}/></button>)}
                  {row.people.length > 1 && <button type="button" aria-label={isExpanded ? t`Hide people` : t`Show all ${total} people`} aria-expanded={isExpanded} onClick={(event) => { event.stopPropagation(); setExpanded((current) => isExpanded ? current.filter((id) => id !== row.id) : [...current, row.id]); }} className="ml-1 flex h-11 min-w-11 items-center gap-1 text-ink2"><Icon name={isExpanded ? "arrow-up" : "caret-down"} size={15}/>{total > 5 && !isExpanded && <span className="font-mono text-xs">+{total - 5}</span>}</button>}
                </div>}

                {isExpanded && grouped && <div className="-mt-1 mb-1 flex flex-col">
                  {row.people.map((person, index) => <div key={`${person.name}-${index}`} className="flex items-center gap-2.75 py-1.5" onClick={(event) => event.stopPropagation()}>
                    <Avatar name={person.name} src={person.src} size={34}/><div className="min-w-0 flex-1"><span className="block truncate text-[14px] font-semibold">{person.name}</span>{person.handle && <span className="block truncate font-mono text-[10px] text-ink2">{person.handle}</span>}</div>
                    {live
                      ? <LiveFollowButton id={person.id} name={person.name} back={row.kind === "follow"} />
                      : <FollowButton name={person.name} state={{ following: following.includes(person.name), requested: false }} back={row.kind === "follow"} onPress={() => toggleSample(person.name)} />}
                  </div>)}
                </div>}

                <p className="text-[13.5px] leading-[1.4] text-ink"><strong className="font-bold">{row.people[0].name}</strong>{live && row.people.length === 1 && row.people[0].handle && row.people[0].handle.replace(/^@/, "") !== row.people[0].name && <span className="break-all font-mono text-[11px] text-ink2"> {row.people[0].handle}</span>}{grouped && others > 0 ? ` ${plural(others, { one: "and # other", other: "and # others" })} ` : " "}{activityCopy[row.kind](grouped && others > 0 ? others + 1 : 1)} <span className="whitespace-nowrap font-mono text-[11px] text-ink2">· {row.when}</span></p>
                {row.via && <div className="-mt-1 flex flex-wrap items-center gap-x-1.5 text-[12.5px] leading-[1.4] text-ink2"><span><Trans>via {named(row.via.type)}</Trans></span><button type="button" onClick={(event) => { event.stopPropagation(); go(row.via?.type === "Starter Pack" ? "/starter-packs/" : "/lists/"); }} className="flex min-h-11 items-center gap-1 font-semibold text-ink"><Icon name={row.via.type === "Starter Pack" ? "users-three" : "list-bullets"} size={14} className="text-accent"/>{row.via.name}</button></div>}
                {hidden && <button type="button" onClick={(event) => { event.stopPropagation(); setRevealed((current) => [...current, revealKey(row)]); }} className="flex min-h-11 items-center gap-1.5 self-start text-[12.5px] font-semibold text-ink2"><Icon name="warning" size={14}/><Trans>Filtered: {row.warning} · Show</Trans></button>}
                {row.replyTo && !hidden && <ReplyTo name={row.replyTo.name} id={row.replyTo.id} />}
                {row.reply && !hidden && <p className="font-serif text-[16px] leading-[1.35]">{row.reply}</p>}
                {row.post && <p className="font-mono text-[11px] leading-[1.45] text-ink2">“{row.post}”</p>}
              </div>
              {isLoneFollower(row) && <div className="self-center">
                {live
                  ? <LiveFollowButton id={row.people[0].id} name={row.people[0].name} back />
                  : <FollowButton name={row.people[0].name} state={{ following: following.includes(row.people[0].name), requested: false }} back onPress={() => toggleSample(row.people[0].name)} />}
              </div>}
            </article>;
          })}
        </div>
      </section>)}
    </Screen>
  );
}
