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
import { fetchAccount, followAccount, unfollowAccount, type AccountProfile } from "../../lib/api/accounts";
import { setAlert } from "../../lib/api/alerts";
import { fetchAuthorPage } from "../../lib/api/feed";
import type { Post } from "../../lib/api/types";

/**
 * Another account's profile, from Paper's design: banner, picture, name, handle, the lock for accounts that approve
 * followers, the bell beside Follow, the bio, counts and their posts in your timelines. The bell opens the Activity
 * alerts sheet (New posts, Replies); it shows once you follow them, unless they turned off alerts about them.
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
  const posts = feed?.key === postsKey ? feed.posts : [];
  const loadingPosts = !!postsKey && (feed?.key !== postsKey || feed.loading);
  const loadMore = () => {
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

      <h2 className="mt-6 px-5 pb-2 font-mono text-[11px] uppercase tracking-[0.05em] text-ink2">Posts</h2>
      {!showPosts ? (
        <div className="mx-5 rounded-[16px] bg-chip px-4 py-4">
          <p className="text-[14.5px] font-semibold text-ink">Only approved followers see {first}’s posts</p>
          <p className="mt-1 text-[13px] text-ink2">{requested ? `Your request is waiting. Posts appear here once ${first} accepts.` : `Follow to send a request. ${first} approves each one by hand.`}</p>
        </div>
      ) : posts.length ? (
        <div className="flex flex-col gap-px border-y border-rule bg-rule">
          {posts.map((post) => <PostCard key={post.id} post={post} filterContext="Profiles" onOpen={() => go(`/post/${post.id}/`)} />)}
        </div>
      ) : (
        <p className="px-5 py-8 text-center text-[13.5px] text-ink2">{loadingPosts ? "Loading posts…" : `No posts in your timelines from ${first} yet.`}</p>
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
