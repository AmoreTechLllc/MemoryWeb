import { openReport } from "../../lib/report";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { Router } from "framework7/types";
import { Translation } from "../../components/PostBody";
import { ProfileAlt, ProfileAltText, type AltOf } from "../../components/ProfileAlt";
import { ProfileNoteCard, ProfileNoteSheet } from "../../components/ProfileNote";
import { PictureFrame, ProfileBanner, ProfileCounts } from "../../components/ProfileParts";
import ProfileTabs from "../../components/ProfileTabs";
import { cssImage } from "../../lib/cssImage";
import { useProfileNote } from "../../lib/profileNotes";
import { bannerButton, bannerButtonTop, PROFILE_BUTTON } from "../../lib/profileStyle";
import FollowButton from "../../components/FollowButton";
import Icon from "../../components/ui/Icon";
import { KnownAsRow } from "../../components/Entities";
import ArticleList from "../../components/ArticleList";
import PostCard from "../../components/PostCard";
import PostList from "../../components/PostList";
import PostText from "../../components/PostText";
import { FeaturedTagStrip, PinnedPosts, TagFilterBar } from "../../components/ProfileFeatured";
import ProfileFriends from "../../components/ProfileFriends";
import ProfileLinks from "../../components/ProfileLinks";
import VerifiedBadge from "../../components/VerifiedBadge";
import Screen from "../../components/Screen";
import { closeMediaOf } from "../../lib/miniPlayer";
import { openFeedSheet } from "../../lib/feedSheet";
import { isListUri, listPath } from "../../lib/listUri";
import { go, goBackToOpener, openPost } from "../../lib/nav";
import { getPlatform } from "../../lib/platform";
import { bioText } from "../../lib/textLinks";
import { useSettingEnabled } from "../../lib/settings";
import { useSignedInUserId } from "../../lib/api/session";
import { MemoryApiRequestError, RIGHT_MISSING } from "../../lib/api/client";
import { BlockReachChoice } from "../../components/BlockReachChoice";
import type { BlockReach } from "../../lib/blockReach";
import {
  fetchAccountCollections,
  followAccount,
  hideReposts,
  packPath,
  unfollowAccount,
  type AccountProfile,
  type ProfileCollectionItem,
  type ProfileCollectionKind,
} from "../../lib/api/accounts";
import { setAlert } from "../../lib/api/alerts";
import { useAuthorTagPosts, useFeatured } from "../../lib/api/featured";
import { useFriends } from "../../lib/api/friends";
import { linkLoads } from "../../lib/api/linkConversation";
import type { AuthorArticle } from "../../lib/api/linkConversation";
import { onFollowChange } from "../../lib/api/follows";
import { fetchAuthorPage, markFeedsStale, type FeedPage } from "../../lib/api/feed";
import { dropKept, loadKept, peekKept } from "../../lib/api/kept";
import { authorOfId, LOOK_AGAIN_MS, LOOKS_AGAIN, profileLoads } from "../../lib/api/profileLoads";
import type { Post } from "../../lib/api/types";
import { feedPath, isFeedUri } from "../../lib/api/feeds";
import { savedFeedType } from "../../lib/api/savedFeeds";
import { fetchModeratedAccounts, isPrivateBlockUnsupported, moderatePerson, moderationEntries, PRIVATE_BLOCK_UNSUPPORTED, removeModeration, type ModeratedAccount, type ModerationAction } from "../../lib/api/moderation";
import { addToStarterPack, fetchOwnStarterPacks, type OwnStarterPack, type PackAddResult } from "../../lib/api/starterPacks";
import { useKeywordFiltersVersion } from "../../lib/api/keywordFilterSync";
import { leavingFor, returnPeople } from "../../lib/leaving";
import { dropsPost, matchedKeywordFilter } from "../../lib/keywordFilters";
import { moderationView } from "../../lib/moderationView";
import { takeOver } from "../../lib/quietInsert";
import { coversPost } from "../../lib/useKeywordFilter";
import { usePinnedFeeds } from "../../lib/usePinnedFeeds";
import { useQuietTimeline } from "../../lib/useQuietTimeline";
import { feedCount, memberCount, peopleCount } from "../../lib/i18n/counts";
import { number } from "../../lib/i18n/format";
import ProfilePicture from "../stories/ProfilePicture";

// Paper's design: Posts, Media, Feeds, Starter Packs, Lists (Bookmarks is your own profile's only).
// Articles, for people who write them, is Paper's own.
const PERSON_TABS = ["Posts", "Articles", "Media", "Feeds", "Starter Packs", "Lists"] as const;
/** Fewer posts than this may not fill the screen. */
const FIRST_SCREEN = 5;
type PersonTab = (typeof PERSON_TABS)[number];
const TAB_KIND: Partial<Record<PersonTab, ProfileCollectionKind>> = { Feeds: "feeds", "Starter Packs": "starter-packs", Lists: "lists" };
/** Where a profile can be opened by anyone: the fediverse actor's page, or Bluesky's for a Bluesky-only account. */
function shareUrl(profile: AccountProfile): string {
  return profile.uri ?? `https://bsky.app/profile/${encodeURIComponent(profile.did ?? profile.handle.replace(/^@/, ""))}`;
}
type Collection = { key: string; items: ProfileCollectionItem[]; cursor: string | null; loading: boolean; failed: boolean };

/**
 * Another account's profile, from Paper's design: banner, picture, name, handle, the lock for accounts that approve
 * followers, Follow, the bell and Message, the counts, the bio, your note and their posts, read from where the account lives. The bell opens the Activity
 * alerts sheet (New posts, Replies), which works once you follow them; it isn’t there if they turned off alerts about them.
 * The tabs follow the design: their posts, a grid of the posts with pictures, and their feeds, starter packs and
 * lists, read from where the account lives (a feed or curation list can be pinned, a starter pack opens).
 * The ⋯ menu (the design's profile menu) shares the profile, adds them to one of your starter packs, and mutes or
 * blocks them on your Pod. A person on both networks is muted on both; a block is made once and the Pod applies it
 * to their linked account too, and severs follows both ways.
 */
export default function PersonPage({ f7route }: { f7route: Router.Route }) {
  const id = String(f7route.query?.id ?? "");
  const ios = getPlatform() === "ios";
  const session = useSignedInUserId();
  const storiesOn = useSettingEnabled("story-home", true);
  const showProfileAlt = useSettingEnabled("alt-profile", false);
  const showNotes = useSettingEnabled("show-notes", true);
  const [noteOpen, setNoteOpen] = useState(false);
  const [altOpen, setAltOpen] = useState<AltOf | null>(null);
  const toggleAlt = (of: AltOf) => setAltOpen((open) => (open === of ? null : of));
  const key = `${session ?? ""}|${id}`;
  // Results are kept with the id (and account) they were read for, so a late answer never shows on another profile.
  // Opened again soon after, the page has them from the start.
  const [loaded, setLoaded] = useState<{ key: string; profile: AccountProfile | null; failed: "missing" | "error" | null } | null>(() => {
    const kept = session ? peekKept<AccountProfile>(profileLoads.account(id).key)?.value : null;
    return kept && !kept.isSelf ? { key, profile: kept, failed: null } : null;
  });
  const [busy, setBusy] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [feed, setFeed] = useState<{ key: string; posts: Post[]; cursor: string | null; loading: boolean; unread?: boolean } | null>(() => {
    const kept = loaded?.profile ? peekKept<FeedPage>(profileLoads.posts(loaded.profile).key)?.value : null;
    return kept ? { key, posts: kept.posts, cursor: kept.nextCursor, loading: false, unread: kept.unread } : null;
  });
  // A newer first page than the kept one that is shown.
  const [newer, setNewer] = useState<FeedPage | null>(null);
  // How often more posts were looked for, null when none are on their way.
  const [looks, setLooks] = useState<number | null>(null);
  const [tab, setTab] = useState<PersonTab>("Posts");
  const [collection, setCollection] = useState<Collection | null>(null);
  const { pinned, pending: pinPending, error: pinError, pin: togglePin } = usePinnedFeeds();
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmBlock, setConfirmBlock] = useState(false);
  const [blockReach, setBlockReach] = useState<BlockReach>("everywhere");
  const [packsOpen, setPacksOpen] = useState<{ packs: OwnStarterPack[] | null; added: Record<string, PackAddResult> } | null>(null);
  // The Pod's blocks and mutes, read once per account; null until read, "error" when they couldn't be.
  const [moderation, setModeration] = useState<{ key: string; blocks: ModeratedAccount[]; mutes: ModeratedAccount[] } | "error" | null>(null);
  /** The block or mute being asked for or taken back, a new one shown as done until the Pod says otherwise. */
  const [moderating, setModerating] = useState<{ action: ModerationAction; on: boolean } | null>(null);
  const [hidingReposts, setHidingReposts] = useState(false);
  const profile = loaded?.key === key ? loaded.profile : null;
  const failed = loaded?.key === key ? loaded.failed : null;

  const showNotice = (message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 2200);
  };
  const setProfile = (next: AccountProfile) => setLoaded({ key, profile: next, failed: null });

  // Every follow and unfollow of this person, made here or on another screen such as Activity while this one is open.
  useEffect(() => onFollowChange((changed, { following, requested }) => {
    setLoaded((current) => {
      const shown = current?.profile;
      if (!shown || ![shown.id, shown.uri, shown.did].includes(changed)) return current;
      return { ...current, profile: { ...shown, following, requested, ...(following ? {} : { alerts: { posts: false, replies: false } }) } };
    });
  }), []);

  useEffect(() => {
    if (!session || !id) return;
    let left = false;
    const account = profileLoads.account(id);
    const kept = peekKept<AccountProfile>(account.key);
    // The posts are asked for along with the profile where the id is enough to: the page has both sooner.
    const author = kept ? null : authorOfId(id);
    if (author) {
      const posts = profileLoads.posts(author);
      loadKept(posts.key, posts.load).catch(() => undefined);
    }
    (kept?.fresh ? Promise.resolve(kept.value) : loadKept(account.key, account.load))
      .then((found) => {
        if (left) return;
        if (found.isSelf) {
          go("/profile/");
          return;
        }
        setLoaded({ key, profile: found, failed: null });
      })
      .catch((error: unknown) => {
        if (left) return;
        const failed = error instanceof MemoryApiRequestError && error.status === 404 ? "missing" : "error";
        // A kept profile stays when only reading it again failed.
        setLoaded((now) => (failed === "error" && now?.key === key && now.profile ? now : { key, profile: null, failed }));
      });
    return () => { left = true; };
  }, [id, session, key]);

  useEffect(() => {
    if (!session) return;
    let live = true;
    fetchModeratedAccounts()
      .then((lists) => { if (live) setModeration({ key: String(session), ...lists }); })
      .catch(() => { if (live) setModeration("error"); });
    return () => { live = false; };
  }, [session]);
  const modLists = moderation && moderation !== "error" && moderation.key === String(session) ? moderation : null;
  const note = useProfileNote(session, profile?.id ?? null);
  const blockedEntries = profile && modLists ? moderationEntries(modLists.blocks, profile) : [];
  const mutedEntries = profile && modLists ? moderationEntries(modLists.mutes, profile) : [];
  const asked = (action: ModerationAction) => (moderating?.action === action && moderating.on ? true : undefined);
  const blocked = asked("block") ?? blockedEntries.length > 0;
  const muted = asked("mute") ?? mutedEntries.length > 0;

  const postsKey = profile && !blocked && (!profile.locked || profile.following) ? key : null;
  const authorUri = profile?.uri ?? null;
  const authorDid = profile?.did ?? null;
  useEffect(() => {
    if (!postsKey) return;
    const controller = new AbortController();
    const author = { uri: authorUri, did: authorDid };
    const read = async () => {
      const { key: keptAs, load } = profileLoads.posts(author);
      const kept = peekKept<FeedPage>(keptAs);
      const first = kept?.fresh ? kept.value : await loadKept(keptAs, load);
      if (controller.signal.aborted) return;
      setLooks(first.arriving ? 0 : null);
      if (kept && !kept.fresh && kept.value.posts.length) {
        // The kept page is on screen: what is new goes in without moving it.
        setFeed((now) => (now?.key === postsKey ? now : { key: postsKey, posts: kept.value.posts, cursor: kept.value.nextCursor, loading: false, unread: kept.value.unread }));
        setNewer(first);
        return;
      }
      let { posts, nextCursor: cursor } = first;
      // Too few posts to scroll would never reach the end of the page, so older ones are asked for right away.
      while (cursor && posts.length < FIRST_SCREEN) {
        setFeed({ key: postsKey, posts, cursor, loading: true });
        const older: FeedPage | null = await fetchAuthorPage(author, cursor, controller.signal).catch(() => null);
        if (controller.signal.aborted) return;
        posts = [...posts, ...(older?.posts ?? [])];
        cursor = older?.nextCursor ?? null;
      }
      setFeed({ key: postsKey, posts, cursor, loading: false, unread: first.unread });
    };
    read().catch(() => { if (!controller.signal.aborted) setFeed((now) => (now?.key === postsKey ? { ...now, loading: false } : { key: postsKey, posts: [], cursor: null, loading: false, unread: true })); });
    return () => controller.abort();
  }, [postsKey, authorUri, authorDid]);
  // Read once the profile shows, and only when its posts may be seen.
  const featured = useFeatured(postsKey && profile ? profile.id : null, session);
  const friends = useFriends(profile?.id ?? null, profile && !profile.isSelf ? session : null);
  const [picked, setPicked] = useState<{ key: string; tag: string } | null>(null);
  const pickedTag = picked?.key === key ? picked.tag : null;
  const tagged = useAuthorTagPosts({ uri: authorUri, did: authorDid }, postsKey ? pickedTag : null);
  const pickTag = (tag: string | null) => {
    setPicked(tag ? { key, tag } : null);
    if (tag) setTab("Posts");
  };
  const kind = TAB_KIND[tab] ?? null;
  const profileId = profile?.id ?? null;
  const [written, setWritten] = useState<{ key: string; articles: AuthorArticle[] } | null>(null);
  const articlesKey = profileId && !blocked ? `${key}|${profileId}` : null;
  useEffect(() => {
    if (!articlesKey || !profileId) return;
    let left = false;
    const { key: kept, load } = linkLoads.articles(profileId);
    // Without them the profile just has no such tab.
    loadKept(kept, load).then((articles) => { if (!left) setWritten({ key: articlesKey, articles }); }).catch(() => undefined);
    return () => { left = true; };
  }, [articlesKey, profileId]);
  const collectionKey = kind && profileId && !blocked ? `${key}|${profileId}|${kind}` : null;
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
  // The device's keyword filters (Memory only knows shared ones): a hide filter leaves the post out of the profile.
  useKeywordFiltersVersion();
  const hidden = (post: Post) => dropsPost(post, "Profiles");
  const posts = feed?.key === postsKey ? feed.posts.filter((post) => !hidden(post)) : [];
  const articles = (written?.key === articlesKey ? written.articles : [])
    .filter((article) => !matchedKeywordFilter({ text: `${article.title} ${article.description ?? ""}` }, "Profiles"));
  const shownTab = tab === "Articles" && articles.length === 0 ? "Posts" : tab;
  const taggedPosts = tagged.posts.filter((post) => !hidden(post));
  const pinnedPosts = (featured?.pinned ?? []).filter((post) => !hidden(post));
  const timeline = useQuietTimeline({
    key: shownTab === "Posts" && !pickedTag && feed?.key === postsKey ? postsKey : null,
    rows: posts,
    load: async (cursor) => {
      if (cursor) return fetchAuthorPage({ uri: authorUri, did: authorDid }, cursor);
      const { key: keptAs, load } = profileLoads.posts({ uri: authorUri, did: authorDid });
      const page = await loadKept(keptAs, load);
      setLooks((count) => (page.arriving && count !== null ? count + 1 : null));
      return page;
    },
    given: newer,
    soonMs: looks !== null && looks < LOOKS_AGAIN ? LOOK_AGAIN_MS * (looks + 1) : undefined,
    news: shownTab === "Posts" && !pickedTag && (authorUri || authorDid) ? { authorUri, authorDid } : undefined,
    hides: hidden,
    onInsert: (rows) => setFeed((now) => (now?.key === postsKey ? { ...now, posts: takeOver(now.posts, rows) } : now)),
  });
  const mediaPosts = posts.filter((post) => post.images?.length || post.video);
  const loadingPosts = !!postsKey && (feed?.key !== postsKey || feed.loading);
  const unread = feed?.key === postsKey && feed.unread === true;
  const loadMore = () => {
    if (kind) {
      moreCollection();
      return;
    }
    if (tab === "Posts" && pickedTag) {
      tagged.more();
      return;
    }
    if (!feed || feed.key !== postsKey || !feed.cursor || feed.loading) return;
    const from = feed.cursor;
    const forKey = feed.key;
    setFeed({ ...feed, loading: true });
    fetchAuthorPage({ uri: authorUri, did: authorDid }, from)
      .then((page) => setFeed((now) => (now?.key === forKey ? { key: forKey, posts: [...now.posts, ...page.posts.filter((post) => !now.posts.some(({ id }) => id === post.id))], cursor: page.nextCursor, loading: false } : now)))
      .catch(() => setFeed((now) => (now?.key === forKey ? { ...now, cursor: null, loading: false } : now)));
  };

  // Framework7 listens for the end of a page only if it could be reached when the page opened, so these have it too.
  if (!session) {
    return (
      <Screen onReachEnd={loadMore}>
        <p className="px-5 py-10 text-center text-[14px] text-ink2"><Trans>Sign in to see this profile.</Trans></p>
      </Screen>
    );
  }
  if (failed || !profile) {
    return (
      <Screen onReachEnd={loadMore}>
        <p role="status" className="px-5 py-10 text-center text-[14px] text-ink2">
          {failed === "missing" ? t`That account couldn’t be found.` : failed === "error" ? t`This profile couldn’t be loaded. Try again in a moment.` : t`Loading profile…`}
        </p>
      </Screen>
    );
  }

  const requested = !profile.following && profile.requested === true;
  const first = profile.name.split(/\s+/)[0] || profile.name;
  const bellOn = profile.alerts.posts || profile.alerts.replies;
  const bellShown = profile.alertsAllow !== "none";
  const showPosts = !profile.locked || profile.following;

  const toggleFollow = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (profile.following || requested) {
        await unfollowAccount(profile.id, [profile.uri, profile.did]);
        markFeedsStale();
      } else {
        await followAccount(profile.id, [profile.uri, profile.did]);
        markFeedsStale();
      }
    } catch (error) {
      if (error instanceof MemoryApiRequestError && error.code === RIGHT_MISSING) showNotice(error.message);
      else showNotice(profile.following ? t`Couldn’t unfollow. Try again.` : t`Couldn’t follow. Try again.`);
    } finally {
      setBusy(false);
    }
  };

  const reloadModeration = async () => {
    try {
      const lists = await fetchModeratedAccounts();
      setModeration({ key: String(session), ...lists });
    } catch {
      setModeration("error");
    }
  };

  /** Mutes both sides of a person on both networks; a block goes once, and the Pod blocks the linked account. */
  const setModerated = async (action: ModerationAction, on: boolean, reach: BlockReach = "everywhere") => {
    if (moderating) return;
    const by = leavingFor();
    setModerating({ action, on });
    setMenuOpen(false);
    setConfirmBlock(false);
    try {
      if (on) {
        const subjects = action === "mute"
          ? [profile.uri && { subjectId: profile.uri, protocol: "activitypub" as const }, profile.did && { subjectId: profile.did, protocol: "atproto" as const }]
          : [profile.uri ? { subjectId: profile.uri, protocol: "activitypub" as const } : profile.did ? { subjectId: profile.did, protocol: "atproto" as const } : null];
        closeMediaOf({ authors: [profile.uri, profile.did] });
        await moderatePerson(action,
          subjects.flatMap((subject) => (subject ? [{ ...subject, private: action === "block" && reach === "private" }] : [])),
          [profile.uri, profile.did].filter((one): one is string => Boolean(one)));
        if (action === "block") {
          // The Pod ends a fediverse follow with the block; one made on Bluesky stays in the account's repository.
          setProfile({ ...profile, following: profile.protocol === "atproto" && profile.following, requested: false, alerts: { posts: false, replies: false } });
        }
      } else {
        for (const entry of action === "block" ? blockedEntries : mutedEntries) {
          // Removing a block on one network removes the Pod's linked entry too, so a later entry can already be gone.
          await removeModeration(action, entry.id).catch((error: unknown) => {
            if (!(error instanceof MemoryApiRequestError && error.status === 404)) throw error;
          });
        }
        returnPeople(action, [profile.uri, profile.did], by);
      }
      await reloadModeration();
      showNotice(on ? (action === "block" ? reach === "private" ? t`Blocked ${first} privately` : t`Blocked ${first}` : t`Muted ${first}`) : (action === "block" ? t`Unblocked ${first}` : t`Unmuted ${first}`));
    } catch (error) {
      await reloadModeration();
      showNotice(on && action === "block" && isPrivateBlockUnsupported(error)
        ? PRIVATE_BLOCK_UNSUPPORTED
        : error instanceof MemoryApiRequestError && error.status === 403
        ? t`Your Pod hasn’t let Paper change blocks and mutes yet.`
        : action === "block"
          ? on ? t`Couldn’t block ${first}. Try again.` : t`Couldn’t unblock ${first}. Try again.`
          : on ? t`Couldn’t mute ${first}. Try again.` : t`Couldn’t unmute ${first}. Try again.`);
    } finally {
      setModerating(null);
    }
  };

  const toggleReposts = async () => {
    const hidden = !profile.repostsHidden;
    setMenuOpen(false);
    setHidingReposts(true);
    try {
      await hideReposts(profile.id, hidden);
      dropKept(profileLoads.account(id).key);
      setLoaded((current) => (current?.key === key && current.profile ? { ...current, profile: { ...current.profile, repostsHidden: hidden } } : current));
      markFeedsStale();
      showNotice(hidden ? t`${first}’s reposts stay out of your feeds` : t`${first}’s reposts are back in your feeds`);
    } catch {
      showNotice(hidden ? t`Couldn’t hide reposts. Try again.` : t`Couldn’t show reposts. Try again.`);
    } finally {
      setHidingReposts(false);
    }
  };

  const share = async () => {
    setMenuOpen(false);
    const url = shareUrl(profile);
    try {
      if (navigator.share) await navigator.share({ title: profile.name, url });
      else {
        await navigator.clipboard.writeText(url);
        showNotice(t`Link copied`);
      }
    } catch {
      // The share sheet was closed; nothing to do.
    }
  };

  const openPacks = () => {
    setMenuOpen(false);
    setPacksOpen({ packs: null, added: {} });
    fetchOwnStarterPacks()
      .then((packs) => setPacksOpen((now) => (now ? { ...now, packs } : now)))
      .catch(() => setPacksOpen((now) => (now ? { ...now, packs: [] } : now)));
  };
  const addToPack = async (pack: OwnStarterPack) => {
    if (!pack.id) return;
    const packId = pack.id;
    try {
      const result = await addToStarterPack(packId, profile.id);
      setPacksOpen((now) => (now ? { ...now, added: { ...now.added, [packId]: result } } : now));
    } catch {
      setPacksOpen((now) => (now ? { ...now, added: { ...now.added, [packId]: "refused" } } : now));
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
        ? t`${first} only allows alerts from people they follow back.`
        : t`Couldn’t change alerts. Try again.`);
    }
  };

  const bellNote = profile.following
    ? storiesOn
      ? t`New posts from ${first} appear in your Stories. Only you can see that you set alerts.`
      : t`Alerts arrive in Notifications and as pushes, and only you can see that you set them.`
    : profile.locked && requested
      ? t`Alerts turn on once this account approves your follow request.`
      : t`Follow this account to turn alerts on.`;
  const counts = [
    { value: profile.counts.posts, label: t`posts` },
    { value: profile.counts.followers, label: t`followers` },
    { value: profile.counts.following, label: t`following` },
  ].flatMap(({ value, label }) => (value === null ? [] : [{ value, label }]));

  return (
    <Screen ownHeader edgeToEdge onBackground contentClassName="p-0 pb-[calc(68px+env(safe-area-inset-bottom))]" onReachEnd={loadMore}>
      <ProfileBanner src={profile.bannerUrl}>
        {showProfileAlt && profile.bannerUrl && <ProfileAlt of="banner" alt={profile.bannerAlt} open={altOpen === "banner"} onToggle={() => toggleAlt("banner")} />}
        <button type="button" aria-label={t`Back`} onClick={() => goBackToOpener()} className={`absolute left-4 ${bannerButton()}`} style={{ top: bannerButtonTop() }}>
          <Icon name="caret-left" size={18} />
        </button>
        <button type="button" aria-label={t`More`} aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)} className={`absolute right-4 ${bannerButton()}`} style={{ top: bannerButtonTop() }}>
          <Icon name="dots-three" size={17} filled />
        </button>
      </ProfileBanner>

      <section className="relative px-5">
        <div className="-mt-[42px] flex items-end justify-between">
          <PictureFrame locked={profile.locked}>
            <ProfilePicture who={blocked ? null : profile} name={profile.name} handle={profile.handle} src={profile.avatarUrl ?? undefined} />
            {showProfileAlt && profile.avatarUrl && <ProfileAlt of="avatar" alt={profile.avatarAlt} open={altOpen === "avatar"} onToggle={() => toggleAlt("avatar")} />}
          </PictureFrame>
          <div className="mb-[5px] flex items-center gap-2">
            {blocked ? (
              <button type="button" disabled={moderating !== null} onClick={() => void setModerated("block", false)} className="flex h-[38px] items-center gap-1.5 rounded-full border border-rule bg-surface px-4 text-[14px] font-semibold text-ink disabled:opacity-60">
                <Icon name="prohibit" size={15} /><Trans>Unblock</Trans>
              </button>
            ) : (
              <FollowButton name={profile.name || profile.handle} state={{ following: profile.following, requested }} busy={busy} onPress={() => void toggleFollow()}/>
            )}
            {bellShown && !blocked && (
              <button type="button" aria-label={bellOn ? t`Change alerts` : t`Turn on alerts`} aria-haspopup="dialog" onClick={() => setBellOpen(true)} className={bellOn ? "grid h-[38px] w-[38px] flex-none place-items-center rounded-full border border-accent-ico bg-accent/12 text-accent-ico dark:bg-accent/25" : PROFILE_BUTTON}>
                <Icon name={bellOn ? "bell-ringing" : "bell"} size={16} filled={bellOn} />
              </button>
            )}
            {!blocked && !profile.isSelf && (profile.uri || profile.did) && (
              // A fediverse address gets encrypted Chat (people on both networks too); Bluesky only gets Bluesky chat.
              <button type="button" aria-label={t`Message ${profile.name || profile.handle}`} onClick={() => go(`/messages/?${new URLSearchParams({ with: (profile.uri || profile.did)! })}`)} className={PROFILE_BUTTON}>
                <Icon name="envelope-simple" size={16} />
              </button>
            )}
          </div>
        </div>

        <div className="mt-[13px] flex items-center gap-2">
          <h1 className="min-w-0 font-serif text-[26px] font-semibold leading-[1.08] tracking-[-0.022em] [overflow-wrap:anywhere]">{profile.name}</h1>
          <VerifiedBadge by={profile.verifiedBy} />
        </div>
        <div className="mt-[5px] font-mono text-[11px] tracking-[0.023em] text-ink2 [overflow-wrap:anywhere]">{profile.handle}</div>
        <ProfileCounts counts={counts} />
        {requested && (
          <p className="mt-[9px] inline-flex items-center gap-[7px] rounded-full border border-pending/45 bg-pending-bg px-[11px] py-[5px] text-pending">
            <Icon name="hourglass" size={12} /><span className="font-mono text-[11px] uppercase tracking-[0.041em]"><Trans>Follow request pending</Trans></span>
          </p>
        )}
        {muted && !blocked && (
          <p className="mt-1 flex items-center gap-1.5 text-[13.5px] text-ink2"><Icon name="speaker-simple-x" size={14} /><Trans>Muted. Their posts stay out of your feeds.</Trans></p>
        )}
        {showProfileAlt && altOpen && <ProfileAltText of={altOpen} alt={altOpen === "banner" ? profile.bannerAlt : profile.avatarAlt} onClose={() => setAltOpen(null)} />}
        {profile.bio && <p className="mt-3 whitespace-pre-line font-serif text-[16.5px] leading-[1.52] text-ink/90"><PostText {...bioText(profile)}/></p>}
        {profile.bio && <Translation text={profile.bio} brief inset="mx-0" className="font-serif text-[16.5px] leading-[1.52] text-ink/90" />}
        {note && showNotes && <ProfileNoteCard note={note} onEdit={() => setNoteOpen(true)} />}
        <ProfileLinks accountId={profile.id} links={profile.links ?? []} facts={profile.facts ?? []} joinedAt={profile.joinedAt ?? null} />
        {session && !blocked && <KnownAsRow key={`${session} ${profile.id}`} account={profile.id} />}
      </section>

      {blocked ? (
        <div className="mx-5 mt-6 rounded-[16px] bg-chip px-4 py-4">
          <p className="text-[14.5px] font-semibold text-ink"><Trans>You blocked {first}</Trans></p>
          <p className="mt-1 text-[13px] text-ink2"><Trans>You won’t see each other’s posts, and neither of you can follow the other. Unblock to see their profile again.</Trans></p>
        </div>
      ) : (<>
      {showPosts && featured && <>
        <FeaturedTagStrip tags={featured.tags} picked={pickedTag} onPick={pickTag} />
        {/* Filtered to a hashtag, its posts come right below, where the tap can be seen to have done something. */}
        {!pickedTag && <PinnedPosts posts={pinnedPosts} />}
      </>}
      {!pickedTag && <ProfileFriends key={profile.id} page={blocked ? null : friends} account={profile.id} first={first} />}
      <ProfileTabs tabs={PERSON_TABS.filter((label) => label !== "Articles" || articles.length > 0)} active={shownTab} onPick={setTab} />

      {(shownTab === "Posts" || tab === "Media") && !showPosts ? (
        <div className="mx-5 mt-4 rounded-[16px] bg-chip px-4 py-4">
          <p className="text-[14.5px] font-semibold text-ink"><Trans>Only approved followers see {first}’s posts</Trans></p>
          <p className="mt-1 text-[13px] text-ink2">{requested ? t`Your request is waiting. Posts appear here once ${first} accepts.` : t`Follow to send a request. ${first} approves each one by hand.`}</p>
        </div>
      ) : shownTab === "Posts" && pickedTag ? (<>
        <TagFilterBar tag={pickedTag} posts={featured?.tags.find(({ name }) => name === pickedTag)?.posts ?? null} onClear={() => pickTag(null)} />
        {taggedPosts.length ? (
          <PostList flat>
            {taggedPosts.map((post) => <PostCard key={post.id} post={post} filterContext="Profiles" onOpen={() => openPost(post)} />)}
          </PostList>
        ) : <p className="px-5 py-8 text-center text-[13.5px] text-ink2">{tagged.loading ? t`Loading posts…` : tagged.failed ? t`${first}’s posts couldn’t be loaded. Try again in a moment.` : t`No posts tagged #${pickedTag} have loaded yet.`}</p>}
      </>) : shownTab === "Posts" ? (posts.length ? (
        <div ref={timeline}>
        <PostList flat>
          {posts.map((post) => <div key={post.id} data-post-row><PostCard post={post} filterContext="Profiles" onOpen={() => openPost(post)} /></div>)}
        </PostList>
        </div>
      ) : (
        <p className="px-5 py-8 text-center text-[13.5px] text-ink2">{loadingPosts ? t`Loading posts…` : unread ? t`${first}’s posts couldn’t be loaded. Try again in a moment.` : t`No posts from ${first} yet.`}</p>
      )) : shownTab === "Articles" ? <ArticleList articles={articles}/>
      : tab === "Media" ? (
        <div className="grid grid-cols-3 gap-px border-y border-rule bg-rule">
          {mediaPosts.map((post) => {
            const view = moderationView(post);
            // A post behind a warning, a label or the sensitive veil shows its veil here, never the picture.
            const filter = matchedKeywordFilter(post, "Profiles");
            const gated = Boolean(post.cw) || post.sensitive === true || view.cover !== null || view.media !== null || view.keyword !== null || coversPost(filter) || filter?.action === "blur";
            const image = post.images?.[0];
            return (
              <button key={post.id} type="button" aria-label={gated ? t`Open hidden post by ${post.author.name}` : t`Open post by ${post.author.name}`} onClick={() => openPost(post)} className="relative aspect-square overflow-hidden bg-chip">
                {gated || !image
                  ? <span className="absolute inset-0 grid place-items-center text-ink2"><Icon name={gated ? "eye-slash" : "play"} size={20} /></span>
                  : <img src={image.src} alt={image.alt ?? ""} loading="lazy" className="h-full w-full object-cover" />}
              </button>
            );
          })}
          {!mediaPosts.length && <p className="col-span-3 bg-surface px-5 py-8 text-center text-[13.5px] text-ink2">{loadingPosts ? t`Loading posts…` : unread ? t`${first}’s posts couldn’t be loaded. Try again in a moment.` : t`No photos or videos from ${first} yet.`}</p>}
        </div>
      ) : (
        <div className="flex flex-col">
          {pinError && tab !== "Starter Packs" && <p role="alert" className="border-b border-hair px-5 py-3 text-[13px] text-ink2">{pinError}</p>}
          {(shownCollection?.items ?? []).map((row) => {
            const isPack = tab === "Starter Packs";
            const canPin = !isPack && row.purpose !== "moderation" && savedFeedType(row.uri) !== null;
            const isPinned = pinned.includes(row.uri);
            const meta = isPack
              ? [t`Starter pack by ${first}`, row.members !== null ? peopleCount(row.members) : null, row.feeds ? feedCount(row.feeds) : null]
              : tab === "Feeds"
                ? [t`Feed by ${first}`, row.likes !== null ? t`liked by ${number(row.likes)}` : null]
                : [row.purpose === "moderation" ? t`Moderation list by ${first}` : t`List by ${first}`, row.members !== null ? memberCount(row.members) : null];
            const body = (
              <>
                {row.avatarUrl
                  ? <span className="h-11 w-11 flex-none rounded-[11px] bg-chip bg-cover bg-center" style={{ backgroundImage: cssImage(row.avatarUrl) }} />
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
                {(tab === "Feeds" && isFeedUri(row.uri)) || (tab === "Lists" && row.purpose !== "moderation" && isListUri(row.uri)) ? <button type="button" onClick={() => go(tab === "Lists" ? listPath(row.uri) : feedPath(row.uri))} className="flex min-w-0 flex-1 items-start gap-[13px]">{body}</button> : body}
                {canPin && (
                  <button type="button" aria-pressed={isPinned} disabled={pinPending.includes(row.uri)} onClick={() => void togglePin(row.uri, !isPinned)} className={`flex shrink-0 items-center gap-1.5 self-center rounded-full border px-3 py-1.5 text-[12px] font-semibold disabled:opacity-60 ${isPinned ? "border-rule text-ink2" : "border-accent bg-accent text-white"}`}>
                    <Icon name="push-pin" size={13} />{isPinned ? t`Unpin` : t`Pin`}
                  </button>
                )}
              </div>
            );
          })}
          {(!shownCollection || shownCollection.items.length === 0) && (
            <p role="status" className="px-5 py-8 text-center text-[13.5px] text-ink2">
              {!shownCollection
                ? t`Loading…`
                : shownCollection.failed
                  ? t`These couldn’t be loaded. Try again in a moment.`
                  : tab === "Feeds" ? t`${first} hasn’t made any feeds.` : tab === "Lists" ? t`${first} hasn’t made any lists.` : t`${first} hasn’t made any starter packs.`}
            </p>
          )}
        </div>
      )}
      </>)}

      {noteOpen && <ProfileNoteSheet account={profile.id} first={first} note={note} onClose={() => setNoteOpen(false)} />}
      {bellOpen && createPortal(
        <div className="fixed inset-0 z-[10000] flex items-end bg-black/45" onClick={() => setBellOpen(false)}>
          <section role="dialog" aria-modal="true" aria-label={t`Activity alerts`} onClick={(event) => event.stopPropagation()} className={`mx-auto w-full max-w-[480px] bg-surface px-5 pb-[max(24px,env(safe-area-inset-bottom))] pt-4 text-ink ${ios ? "rounded-t-[30px]" : "rounded-t-[28px]"}`}>
            <div className="mx-auto mb-4 h-[5px] w-9 rounded-full bg-rule" />
            <div className="flex items-center justify-between">
              <h2 className="font-mono text-[11px] uppercase tracking-[0.05em] text-ink2"><Trans>Activity alerts</Trans></h2>
              <button type="button" aria-label={t`Close`} onClick={() => setBellOpen(false)} className="grid h-9 w-9 place-items-center rounded-full bg-chip"><Icon name="x" size={16} /></button>
            </div>
            <p className="pb-3 text-[15px] font-semibold tracking-[-0.01em]">{profile.name} · {profile.handle}</p>
            {[
              { key: "posts" as const, label: t`New posts`, hint: t`Every post, as it lands` },
              { key: "replies" as const, label: t`Replies`, hint: t`Their replies to other people as well` },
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
      {menuOpen && (
        <>
          <div className="fixed inset-0 z-[9998]" onClick={() => setMenuOpen(false)} />
          <div role="menu" aria-label={t`Profile actions`} className="fixed right-4 z-[9999] w-[238px] overflow-hidden rounded-[22px] bg-surface shadow-[0_18px_50px_rgba(12,10,8,0.22)]" style={{ top: ios ? "calc(env(safe-area-inset-top) + 98px)" : "calc(env(safe-area-inset-top) + 82px)" }}>
            {[
              [
                { label: t`Share Profile`, icon: "share-network", tap: () => void share(), danger: false, off: false },
                { label: !note ? t`Add Note` : showNotes ? t`Edit Note` : t`View Note`, icon: "note-pencil", tap: () => { setMenuOpen(false); setNoteOpen(true); }, danger: false, off: false },
                { label: t`Add to Starter Packs`, icon: "users-three", tap: openPacks, danger: false, off: blocked },
                { label: t`Add to a feed`, icon: "plus", tap: () => { setMenuOpen(false); openFeedSheet({ kind: "add", person: { id: profile.id, name: profile.name, handle: profile.handle }, tags: [] }); }, danger: false, off: blocked },
                { label: t`Add to a list`, icon: "list-bullets", tap: () => { setMenuOpen(false); openFeedSheet({ kind: "list", person: { id: profile.id, name: profile.name, handle: profile.handle } }); }, danger: false, off: blocked },
              ],
              [
                ...(profile.repostsHidden === undefined || profile.isSelf ? [] : [{ label: profile.repostsHidden ? t`Show reposts` : t`Hide reposts`, icon: "repeat", tap: () => void toggleReposts(), danger: false, off: hidingReposts }]),
                { label: muted ? t`Unmute` : t`Mute`, icon: "speaker-simple-x", tap: () => void setModerated("mute", !muted), danger: false, off: moderating !== null || !modLists },
                { label: blocked ? t`Unblock` : t`Block`, icon: "prohibit", tap: () => (blocked ? void setModerated("block", false) : (setMenuOpen(false), setBlockReach("everywhere"), setConfirmBlock(true))), danger: !blocked, off: moderating !== null || !modLists },
                ...(profile.isSelf ? [] : [{ label: t`Report`, icon: "flag", tap: () => { setMenuOpen(false); openReport({ what: "account", people: [{ name: profile.name, handle: profile.handle, ids: (profile.protocol === "atproto" ? [profile.did, profile.uri] : [profile.uri, profile.did]).filter((one): one is string => Boolean(one)) }] }); }, danger: true, off: false }]),
              ],
            ].map((group, index) => (
              <div key={index} className={`flex flex-col py-1.5 ${index ? "border-t border-rule" : ""}`}>
                {group.map((item) => (
                  <button key={item.label} type="button" role="menuitem" disabled={item.off} onClick={item.tap} className={`flex min-h-[46px] items-center gap-3 px-[18px] text-[15px] tracking-[-0.01em] disabled:opacity-50 ${item.danger ? "text-red-600" : "text-ink"}`}>
                    <span className="flex-1 text-left">{item.label}</span><Icon name={item.icon} size={18} />
                  </button>
                ))}
              </div>
            ))}
          </div>
        </>
      )}
      {confirmBlock && createPortal(
        <div className="fixed inset-0 z-[10000] flex items-end bg-black/45" onClick={() => setConfirmBlock(false)}>
          <section role="alertdialog" aria-modal="true" aria-label={t`Block ${first}?`} onClick={(event) => event.stopPropagation()} className={`mx-auto w-full max-w-[480px] bg-surface px-5 pb-[max(24px,env(safe-area-inset-bottom))] pt-5 ${ios ? "rounded-t-[28px]" : "rounded-t-[20px]"}`}>
            <h2 className="text-[17px] font-semibold"><Trans>Block {first}?</Trans></h2>
            <p className="mt-2 text-[14px] leading-[1.45] text-ink2"><Trans>{profile.protocol === "atproto" ? t`Neither of you will see the other’s posts in Paper.` : t`You stop following each other, and neither of you will see the other’s posts in Paper.`} You can unblock any time.</Trans></p>
            <BlockReachChoice value={blockReach} onChange={setBlockReach} network={profile.protocol} disabled={moderating !== null}/>
            <div className="mt-5 flex gap-3">
              <button type="button" onClick={() => setConfirmBlock(false)} className="h-11 flex-1 rounded-full bg-chip text-[15px] font-semibold"><Trans>Cancel</Trans></button>
              <button type="button" disabled={moderating !== null} onClick={() => void setModerated("block", true, blockReach)} className="h-11 flex-1 rounded-full bg-red-600 text-[15px] font-semibold text-white disabled:opacity-60"><Trans>Block</Trans></button>
            </div>
          </section>
        </div>,
        document.body,
      )}
      {packsOpen && createPortal(
        <div className="fixed inset-0 z-[10000] flex items-end bg-black/45" onClick={() => setPacksOpen(null)}>
          <section role="dialog" aria-modal="true" aria-label={t`Add to Starter Packs`} onClick={(event) => event.stopPropagation()} className={`mx-auto max-h-[70vh] w-full max-w-[480px] overflow-y-auto bg-surface px-5 pb-[max(24px,env(safe-area-inset-bottom))] pt-5 ${ios ? "rounded-t-[28px]" : "rounded-t-[20px]"}`}>
            <div className="flex items-center justify-between">
              <h2 className="font-mono text-[11px] uppercase tracking-[0.05em] text-ink2"><Trans>Add {first} to a starter pack</Trans></h2>
              <button type="button" aria-label={t`Close`} onClick={() => setPacksOpen(null)} className="grid h-9 w-9 place-items-center rounded-full bg-chip"><Icon name="x" size={16} /></button>
            </div>
            {packsOpen.packs === null && <p role="status" className="py-6 text-center text-[13.5px] text-ink2"><Trans>Loading your packs…</Trans></p>}
            {packsOpen.packs?.length === 0 && <p className="py-6 text-center text-[13.5px] text-ink2"><Trans>You haven’t made any starter packs yet.</Trans></p>}
            {packsOpen.packs?.length === 0 && <button type="button" onClick={() => { setPacksOpen(null); go("/starter-packs/?new=1"); }} className="mb-3 min-h-11 w-full rounded-full bg-accent text-[14px] font-semibold text-white"><Trans>Make one</Trans></button>}
            {packsOpen.packs?.filter((pack) => pack.id).map((pack) => {
              const added = packsOpen.added[pack.id as string];
              const label = added === "accepted" || added === "already_member" ? t`Added` : added === "pending" ? t`Asked` : added === "refused" ? t`Couldn’t add` : t`Add`;
              return (
                <div key={pack.id} className="flex min-h-[56px] items-center gap-3 border-t border-hair py-2">
                  <span className="min-w-0 flex-1 truncate text-[15.5px] font-semibold">{pack.name}</span>
                  <button type="button" disabled={!!added} onClick={() => void addToPack(pack)} className={`shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-semibold disabled:opacity-80 ${added ? "bg-chip text-ink2" : "bg-accent text-white"}`}>{label}</button>
                </div>
              );
            })}
            <p className="mt-2 text-[12.5px] leading-[1.45] text-ink2"><Trans>Someone who approves features by hand is asked first. People who blocked you, or asked not to be featured, can’t be added.</Trans></p>
          </section>
        </div>,
        document.body,
      )}
      {notice && <div role="status" className="fixed bottom-[calc(82px+env(safe-area-inset-bottom))] left-1/2 z-40 -translate-x-1/2 rounded-full bg-ink px-4 py-2 text-xs font-medium text-bg shadow-lg">{notice}</div>}
    </Screen>
  );
}
