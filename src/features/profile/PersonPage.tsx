import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { Router } from "framework7/types";
import Avatar from "../../components/ui/Avatar";
import Icon from "../../components/ui/Icon";
import PostCard from "../../components/PostCard";
import Screen from "../../components/Screen";
import { go, goBack } from "../../lib/nav";
import { getPlatform } from "../../lib/platform";
import { useSettingEnabled } from "../../lib/settings";
import { useSignedInUserId } from "../../lib/api/session";
import { MemoryApiRequestError } from "../../lib/api/client";
import {
  fetchAccount,
  fetchAccountCollections,
  followAccount,
  packPath,
  unfollowAccount,
  type AccountProfile,
  type ProfileCollectionItem,
  type ProfileCollectionKind,
} from "../../lib/api/accounts";
import { setAlert } from "../../lib/api/alerts";
import { fetchAuthorPage } from "../../lib/api/feed";
import type { Post } from "../../lib/api/types";
import { savedFeedType } from "../../lib/api/savedFeeds";
import { moderationView } from "../../lib/moderationView";
import { usePinnedFeeds } from "../../lib/usePinnedFeeds";

// Paper's design: Posts, Media, Feeds, Starter Packs, Lists (Bookmarks is your own profile's only).
const PERSON_TABS = ["Posts", "Media", "Feeds", "Starter Packs", "Lists"] as const;
type PersonTab = (typeof PERSON_TABS)[number];
const TAB_KIND: Partial<Record<PersonTab, ProfileCollectionKind>> = { Feeds: "feeds", "Starter Packs": "starter-packs", Lists: "lists" };
type Collection = { key: string; items: ProfileCollectionItem[]; cursor: string | null; loading: boolean; failed: boolean };

/**
 * Another account's profile, from Paper's design: banner, picture, name, handle, the lock for accounts that approve
 * followers, the bell beside Follow, the bio, counts and their posts in your timelines. The bell opens the Activity
 * alerts sheet (New posts, Replies); it shows once you follow them, unless they turned off alerts about them.
 * The tabs follow the design: their posts, a grid of the posts with pictures, and their feeds, starter packs and
 * lists, read from where the account lives (a feed or curation list can be pinned, a starter pack opens).
 */
export default function PersonPage({ f7route }: { f7route: Router.Route }) {
  const id = String(f7route.query?.id ?? "");
  const ios = getPlatform() === "ios";
  const session = useSignedInUserId();
  const storiesOn = useSettingEnabled("story-home", true);
  // Results are kept with the id (and account) they were read for, so a late answer never shows on another profile.
  const [loaded, setLoaded] = useState<{ key: string; profile: AccountProfile | null; failed: "missing" | "error" | null } | null>(null);
  // A request made on this page; the profile says whether one was already waiting.
  const [requestedHere, setRequested] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [feed, setFeed] = useState<{ key: string; posts: Post[]; cursor: string | null; loading: boolean } | null>(null);
  const [tab, setTab] = useState<PersonTab>("Posts");
  const [collection, setCollection] = useState<Collection | null>(null);
  const { pinned, pending: pinPending, error: pinError, toggle: togglePin } = usePinnedFeeds();
  const key = `${session ?? ""}|${id}`;
  const profile = loaded?.key === key ? loaded.profile : null;
  const failed = loaded?.key === key ? loaded.failed : null;

  const showNotice = (message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 2200);
  };
  const setProfile = (next: AccountProfile) => setLoaded({ key, profile: next, failed: null });

  useEffect(() => {
    if (!session || !id) return;
    const controller = new AbortController();
    fetchAccount(id, controller.signal)
      .then((found) => {
        if (found.isSelf) {
          go("/profile/");
          return;
        }
        setLoaded({ key, profile: found, failed: null });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setLoaded({ key, profile: null, failed: error instanceof MemoryApiRequestError && error.status === 404 ? "missing" : "error" });
      });
    return () => controller.abort();
  }, [id, session, key]);

  const postsKey = profile && (!profile.locked || profile.following) ? `${key}|${profile.following}` : null;
  const authorUri = profile?.uri ?? null;
  const authorDid = profile?.did ?? null;
  useEffect(() => {
    if (!postsKey) return;
    const controller = new AbortController();
    fetchAuthorPage({ uri: authorUri, did: authorDid }, "start", controller.signal)
      .then((page) => setFeed({ key: postsKey, posts: page.posts, cursor: page.nextCursor, loading: false }))
      .catch(() => { if (!controller.signal.aborted) setFeed({ key: postsKey, posts: [], cursor: null, loading: false }); });
    return () => controller.abort();
  }, [postsKey, authorUri, authorDid]);
  const kind = TAB_KIND[tab] ?? null;
  const profileId = profile?.id ?? null;
  const collectionKey = kind && profileId ? `${key}|${profileId}|${kind}` : null;
  useEffect(() => {
    if (!collectionKey || !kind || !profileId) return;
    const controller = new AbortController();
    fetchAccountCollections(profileId, kind, null, controller.signal)
      .then((page) => setCollection({ key: collectionKey, items: page.items, cursor: page.cursor, loading: false, failed: false }))
      .catch(() => { if (!controller.signal.aborted) setCollection({ key: collectionKey, items: [], cursor: null, loading: false, failed: true }); });
    return () => controller.abort();
  }, [collectionKey, kind, profileId]);
  const shownCollection = collection?.key === collectionKey ? collection : null;
  const moreCollection = () => {
    const now = shownCollection;
    if (!now || !now.cursor || now.loading || !kind || !profileId) return;
    const forKey = now.key;
    setCollection({ ...now, loading: true });
    fetchAccountCollections(profileId, kind, now.cursor)
      .then((page) => setCollection((cur) => (cur?.key === forKey ? { ...cur, items: [...cur.items, ...page.items], cursor: page.cursor, loading: false } : cur)))
      .catch(() => setCollection((cur) => (cur?.key === forKey ? { ...cur, cursor: null, loading: false } : cur)));
  };
  const posts = feed?.key === postsKey ? feed.posts : [];
  const mediaPosts = posts.filter((post) => post.images?.length);
  const loadingPosts = !!postsKey && (feed?.key !== postsKey || feed.loading);
  const loadMore = () => {
    if (kind) {
      moreCollection();
      return;
    }
    if (!feed || feed.key !== postsKey || !feed.cursor || feed.loading) return;
    const from = feed.cursor;
    const forKey = feed.key;
    setFeed({ ...feed, loading: true });
    fetchAuthorPage({ uri: authorUri, did: authorDid }, from)
      .then((page) => setFeed((now) => (now?.key === forKey ? { key: forKey, posts: [...now.posts, ...page.posts], cursor: page.nextCursor, loading: false } : now)))
      .catch(() => setFeed((now) => (now?.key === forKey ? { ...now, cursor: null, loading: false } : now)));
  };

  if (!session) {
    return (
      <Screen>
        <p className="px-5 py-10 text-center text-[14px] text-ink2">Sign in to see this profile.</p>
      </Screen>
    );
  }
  if (failed || !profile) {
    return (
      <Screen>
        <p role="status" className="px-5 py-10 text-center text-[14px] text-ink2">
          {failed === "missing" ? "That account couldn’t be found." : failed === "error" ? "This profile couldn’t be loaded. Try again in a moment." : "Loading profile…"}
        </p>
      </Screen>
    );
  }

  const requested = !profile.following && (requestedHere ?? profile.requested === true);
  const first = profile.name.split(/\s+/)[0] || profile.name;
  const bellOn = profile.alerts.posts || profile.alerts.replies;
  const bellShown = profile.following && profile.alertsAllow !== "none";
  const showPosts = !profile.locked || profile.following;

  const toggleFollow = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (profile.following || requested) {
        await unfollowAccount(profile.id);
        setRequested(false);
        setProfile({ ...profile, following: false, alerts: { posts: false, replies: false } });
      } else {
        const result = await followAccount(profile.id);
        setRequested(result.requested);
        setProfile({ ...profile, following: result.following });
      }
    } catch {
      showNotice(profile.following ? "Couldn’t unfollow. Try again." : "Couldn’t follow. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const changeAlerts = async (next: { posts: boolean; replies: boolean }) => {
    const before = profile.alerts;
    setProfile({ ...profile, alerts: next });
    try {
      setProfile({ ...profile, alerts: await setAlert({ uri: profile.uri, did: profile.did }, next) });
    } catch (error) {
      setProfile({ ...profile, alerts: before });
      showNotice(error instanceof MemoryApiRequestError && error.status === 403
        ? `${first} only allows alerts from people they follow back.`
        : "Couldn’t change alerts. Try again.");
    }
  };

  const followLabel = profile.following ? "Following" : requested ? "Requested" : "Follow";
  const followNote = requested
    ? `Request sent. ${first} approves followers by hand.`
    : profile.following ? "Following" : "";
  const bellNote = profile.following
    ? storiesOn
      ? `New posts from ${first} appear in your Stories. Only you can see that you set alerts.`
      : "Alerts arrive in Notifications and as pushes, and only you can see that you set them."
    : profile.locked && requested
      ? "Alerts turn on once this account approves your follow request."
      : "Follow this account to turn alerts on.";
  const counts = [
    { value: profile.counts.posts, label: "posts" },
    { value: profile.counts.followers, label: "followers" },
    { value: profile.counts.following, label: "following" },
  ].filter((item) => item.value !== null);

  return (
    <Screen ownHeader edgeToEdge contentClassName="p-0 pb-[calc(68px+env(safe-area-inset-bottom))]" onReachEnd={loadMore}>
      <div className={`relative h-[186px] bg-cover bg-center ${profile.bannerUrl ? "" : "bg-chip"}`} style={profile.bannerUrl ? { backgroundImage: `url("${encodeURI(profile.bannerUrl)}")` } : undefined}>
        {profile.bannerUrl && <div className="absolute inset-0 bg-gradient-to-b from-black/35 via-transparent to-black/25" />}
        <button type="button" aria-label="Back" onClick={() => goBack("/")} className="absolute left-4 grid h-9 w-9 place-items-center rounded-full bg-black/25 text-white drop-shadow" style={{ top: ios ? "calc(env(safe-area-inset-top) + 54px)" : "calc(env(safe-area-inset-top) + 38px)" }}>
          <Icon name="caret-left" size={18} />
        </button>
      </div>

      <section className="relative px-5">
        <div className="-mt-[42px] flex items-end justify-between">
          <Avatar name={profile.name} src={profile.avatarUrl ?? undefined} size={88} />
          <div className="mb-1 flex items-center gap-2.5">
            {bellShown && (
              <button type="button" aria-label={bellOn ? "Change alerts" : "Turn on alerts"} aria-haspopup="dialog" onClick={() => setBellOpen(true)} className={`grid h-[38px] w-[38px] place-items-center rounded-full ${bellOn ? "bg-accent text-white" : "bg-chip text-ink"}`}>
                <Icon name="bell" size={18} filled={bellOn} />
              </button>
            )}
            <button type="button" disabled={busy} aria-pressed={profile.following || requested} onClick={() => void toggleFollow()} className={`flex h-[38px] items-center gap-1.5 rounded-full px-4 text-[14px] font-semibold disabled:opacity-60 ${profile.following || requested ? "bg-chip text-ink" : "bg-accent text-white"}`}>
              <Icon name={profile.following ? "check" : requested ? "lock" : "plus"} size={15} />
              {followLabel}
            </button>
          </div>
        </div>

        <div className="mt-3 flex items-center gap-2">
          <h1 className="font-serif text-[26px] font-semibold leading-[1.08] tracking-[-0.022em]">{profile.name}</h1>
          {profile.locked && <span aria-label="Locked account" className="text-ink2"><Icon name="lock" size={17} /></span>}
        </div>
        <div className="mt-[5px] font-mono text-[11px] tracking-[0.023em] text-ink2">{profile.handle}</div>
        {followNote && <p className={`mt-1 text-[13.5px] font-semibold ${requested ? "text-amber-600" : "text-emerald-600"}`}>{followNote}</p>}
        {bellOn && profile.following && (
          <p className="mt-1 flex items-center gap-1.5 text-[13.5px] text-accent"><Icon name="bell" size={14} filled />Alerts on for {first}</p>
        )}
        {profile.bio && <p className="mt-3 whitespace-pre-line font-serif text-[16.5px] leading-[1.52] text-ink/90">{profile.bio}</p>}
        {counts.length > 0 && (
          <div className="mt-[14px] flex gap-[22px]">
            {counts.map((item) => (
              <span key={item.label}>
                <span className="text-[15px] font-bold tabular-nums text-accent">{item.value!.toLocaleString()}</span>
                <span className="ml-1.5 font-mono text-[11px] uppercase tracking-[0.045em] text-ink2">{item.label}</span>
              </span>
            ))}
          </div>
        )}
      </section>

      <div role="tablist" aria-label="Profile" className={`mt-6 flex gap-2 overflow-x-auto scrollbar-none ${ios ? "mx-4 bg-chip p-[3px]" : "border-b border-rule px-4"}`} style={ios ? { borderRadius: 11 } : undefined}>
        {PERSON_TABS.map((label) => (
          <button key={label} role="tab" aria-selected={tab === label} type="button" onClick={() => setTab(label)} className={ios
            ? `min-h-[38px] shrink-0 rounded-[9px] px-3 text-[13px] font-medium ${tab === label ? "bg-surface text-ink shadow-sm" : "text-ink2"}`
            : `shrink-0 border-b-[3px] px-1 pb-[11px] pt-3 text-[14px] ${tab === label ? "border-accent font-bold text-ink" : "border-transparent font-medium text-ink2"}`}>{label}</button>
        ))}
      </div>

      {(tab === "Posts" || tab === "Media") && !showPosts ? (
        <div className="mx-5 mt-4 rounded-[16px] bg-chip px-4 py-4">
          <p className="text-[14.5px] font-semibold text-ink">Only approved followers see {first}’s posts</p>
          <p className="mt-1 text-[13px] text-ink2">{requested ? `Your request is waiting. Posts appear here once ${first} accepts.` : `Follow to send a request. ${first} approves each one by hand.`}</p>
        </div>
      ) : tab === "Posts" ? (posts.length ? (
        <div className="flex flex-col gap-px border-y border-rule bg-rule">
          {posts.map((post) => <PostCard key={post.id} post={post} filterContext="Profiles" onOpen={() => go(`/post/${post.id}/`)} />)}
        </div>
      ) : (
        <p className="px-5 py-8 text-center text-[13.5px] text-ink2">{loadingPosts ? "Loading posts…" : `No posts in your timelines from ${first} yet.`}</p>
      )) : tab === "Media" ? (
        <div className="grid grid-cols-3 gap-px border-y border-rule bg-rule">
          {mediaPosts.map((post) => {
            const view = moderationView(post);
            // A post behind a warning, a label or the sensitive veil shows its veil here, never the picture.
            const gated = Boolean(post.cw) || post.sensitive === true || view.cover !== null || view.media !== null;
            const image = post.images?.[0];
            return (
              <button key={post.id} type="button" aria-label={gated ? `Open hidden post by ${post.author.name}` : `Open post by ${post.author.name}`} onClick={() => go(`/post/${post.id}/`)} className="relative aspect-square overflow-hidden bg-chip">
                {gated || !image
                  ? <span className="absolute inset-0 grid place-items-center text-ink2"><Icon name="eye-slash" size={20} /></span>
                  : <img src={image.src} alt={image.alt ?? ""} loading="lazy" className="h-full w-full object-cover" />}
              </button>
            );
          })}
          {!mediaPosts.length && <p className="col-span-3 bg-surface px-5 py-8 text-center text-[13.5px] text-ink2">{loadingPosts ? "Loading posts…" : `No photos or videos from ${first} in your timelines yet.`}</p>}
        </div>
      ) : (
        <div className="flex flex-col">
          {pinError && tab !== "Starter Packs" && <p role="alert" className="border-b border-hair px-5 py-3 text-[13px] text-ink2">{pinError}</p>}
          {(shownCollection?.items ?? []).map((row) => {
            const isPack = tab === "Starter Packs";
            const canPin = !isPack && row.purpose !== "moderation" && savedFeedType(row.uri) !== null;
            const isPinned = pinned.includes(row.uri);
            const meta = isPack
              ? [`Starter pack by ${first}`, row.members !== null ? `${row.members.toLocaleString()} ${row.members === 1 ? "person" : "people"}` : null, row.feeds ? `${row.feeds} ${row.feeds === 1 ? "feed" : "feeds"}` : null]
              : tab === "Feeds"
                ? [`Feed by ${first}`, row.likes !== null ? `liked by ${row.likes.toLocaleString()}` : null]
                : [`${row.purpose === "moderation" ? "Moderation list" : "List"} by ${first}`, row.members !== null ? `${row.members.toLocaleString()} ${row.members === 1 ? "member" : "members"}` : null];
            const body = (
              <>
                {row.avatarUrl
                  ? <span className="h-11 w-11 flex-none rounded-[11px] bg-chip bg-cover bg-center" style={{ backgroundImage: `url("${encodeURI(row.avatarUrl)}")` }} />
                  : <span className="grid h-11 w-11 flex-none place-items-center rounded-[11px] bg-chip text-ink2"><Icon name={isPack ? "users-three" : tab === "Feeds" ? "rss" : "list-dashes"} size={20} /></span>}
                <span className="min-w-0 flex-1 text-left">
                  <span className="block text-[15px] font-semibold tracking-[-0.01em]">{row.name}</span>
                  <span className="block text-[12.5px] text-ink2">{meta.filter(Boolean).join(" · ")}</span>
                  {row.description && <span className="mt-[3px] block text-[13.5px] leading-[1.4]">{row.description}</span>}
                </span>
              </>
            );
            return isPack ? (
              <button key={row.uri} type="button" onClick={() => go(packPath(row.uri))} className="flex items-start gap-[13px] border-b border-rule px-[18px] py-[15px]">{body}</button>
            ) : (
              <div key={row.uri} className="flex items-start gap-[13px] border-b border-rule px-[18px] py-[15px]">
                {body}
                {canPin && (
                  <button type="button" aria-pressed={isPinned} disabled={pinPending.includes(row.uri)} onClick={() => void togglePin(row.uri, !isPinned)} className={`flex shrink-0 items-center gap-1.5 self-center rounded-full border px-3 py-1.5 text-[12px] font-semibold disabled:opacity-60 ${isPinned ? "border-rule text-ink2" : "border-accent bg-accent text-white"}`}>
                    <Icon name="push-pin" size={13} />{isPinned ? "Unpin" : "Pin"}
                  </button>
                )}
              </div>
            );
          })}
          {(!shownCollection || shownCollection.items.length === 0) && (
            <p role="status" className="px-5 py-8 text-center text-[13.5px] text-ink2">
              {!shownCollection
                ? "Loading…"
                : shownCollection.failed
                  ? "These couldn’t be loaded. Try again in a moment."
                  : tab === "Feeds" ? `${first} hasn’t made any feeds.` : tab === "Lists" ? `${first} hasn’t made any lists.` : `${first} hasn’t made any starter packs.`}
            </p>
          )}
        </div>
      )}

      {bellOpen && createPortal(
        <div className="fixed inset-0 z-[10000] flex items-end bg-black/45" onClick={() => setBellOpen(false)}>
          <section role="dialog" aria-modal="true" aria-label="Activity alerts" onClick={(event) => event.stopPropagation()} className={`mx-auto w-full max-w-[480px] bg-surface px-5 pb-[max(24px,env(safe-area-inset-bottom))] pt-4 text-ink ${ios ? "rounded-t-[30px]" : "rounded-t-[28px]"}`}>
            <div className="mx-auto mb-4 h-[5px] w-9 rounded-full bg-rule" />
            <div className="flex items-center justify-between">
              <h2 className="font-mono text-[11px] uppercase tracking-[0.05em] text-ink2">Activity alerts</h2>
              <button type="button" aria-label="Close" onClick={() => setBellOpen(false)} className="grid h-9 w-9 place-items-center rounded-full bg-chip"><Icon name="x" size={16} /></button>
            </div>
            <p className="pb-3 text-[15px] font-semibold tracking-[-0.01em]">{profile.name} · {profile.handle}</p>
            {[
              { key: "posts" as const, label: "New posts", hint: "Every post, as it lands" },
              { key: "replies" as const, label: "Replies", hint: "Their replies to other people as well" },
            ].map((row) => {
              const checked = profile.alerts[row.key];
              const next = row.key === "posts"
                ? { posts: !checked, replies: !checked ? profile.alerts.replies : false }
                : { posts: !checked ? true : profile.alerts.posts, replies: !checked };
              return (
                <div key={row.key} className="flex min-h-[56px] items-center gap-3 border-t border-hair py-2">
                  <div className="min-w-0 flex-1">
                    <div className="text-[16px]">{row.label}</div>
                    <div className="text-[13px] text-ink2">{row.hint}</div>
                  </div>
                  <button type="button" role="switch" aria-checked={checked} aria-label={row.label} disabled={!profile.following} onClick={() => void changeAlerts(next)} className={`flex h-[26px] w-11 shrink-0 items-center rounded-full p-[3px] disabled:opacity-40 ${checked ? "justify-end bg-accent" : "justify-start bg-rule"}`}>
                    <span className="h-5 w-5 rounded-full bg-white shadow-sm" />
                  </button>
                </div>
              );
            })}
            <p className="mt-2 text-[13px] leading-[1.45] text-ink2">{bellNote}</p>
          </section>
        </div>,
        document.body,
      )}
      {notice && <div role="status" className="fixed bottom-[calc(82px+env(safe-area-inset-bottom))] left-1/2 z-40 -translate-x-1/2 rounded-full bg-ink px-4 py-2 text-xs font-medium text-bg shadow-lg">{notice}</div>}
    </Screen>
  );
}
