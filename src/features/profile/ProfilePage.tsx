import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { feedPath, isFeedUri } from "../../lib/api/feeds";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import ComposeFab from "../../components/ComposeFab";
import { ProfileAlt, ProfileAltText, type AltOf } from "../../components/ProfileAlt";
import { PictureFrame, ProfileBanner, ProfileCounts } from "../../components/ProfileParts";
import ProfileFriends from "../../components/ProfileFriends";
import ProfileTabs from "../../components/ProfileTabs";
import Avatar from "../../components/ui/Avatar";
import { PROFILE_BUTTON, bannerButtonTop } from "../../lib/profileStyle";
import Icon from "../../components/ui/Icon";
import PostCard from "../../components/PostCard";
import PostList from "../../components/PostList";
import PostText from "../../components/PostText";
import { FeaturedTagStrip, PinnedPosts, TagFilterBar } from "../../components/ProfileFeatured";
import ProfileLinks from "../../components/ProfileLinks";
import VerifiedBadge from "../../components/VerifiedBadge";
import Screen from "../../components/Screen";
import { isListUri, listPath } from "../../lib/listUri";
import { go, openPost } from "../../lib/nav";
import { posts } from "../../mocks/posts";
import { useSavedPosts } from "../../lib/savedPosts";
import { toggleLiveBookmark, useLiveSavedPosts } from "../../lib/api/bookmarks";
import { useKeywordFiltersVersion } from "../../lib/api/keywordFilterSync";
import { matchedKeywordFilter } from "../../lib/keywordFilters";
import { coversPost } from "../../lib/useKeywordFilter";
import { moderationView } from "../../lib/moderationView";

import { getPlatform } from "../../lib/platform";
import { designAvatar } from "../../lib/designAssets";
import type { Router } from "framework7/types";
import { goBack } from "../../lib/nav";
import { fetchAccount, packPath, personPath, type ProfileCollectionKind } from "../../lib/api/accounts";
import { useOwnCollection, useOwnPosts } from "./useOwnPosts";
import { useLoaded } from "../../lib/useKept";
import { getLivePulseSources, subscribeLivePulse } from "../../lib/livePulse";
import { notifySettingsChanged, useSettingEnabled, useStoredSetting } from "../../lib/settings";
import { uploadProfileImage } from "../../lib/api/onboarding";
import { fetchOwnDetails, saveOwnLinks, type ProfileDetails } from "../../lib/api/profileLinks";
import { useFriends } from "../../lib/api/friends";
import { fetchOwnFeaturedTags, saveOwnFeaturedTags, useAuthorTagPosts, useFeatured } from "../../lib/api/featured";
import TagFields from "./TagFields";
import LinkFields, { type LinkDraft } from "./LinkFields";
import { lineOf } from "../../lib/replyContext";
import { profilePermissionPage } from "../../lib/api/memoryApp";
import { usePrompt } from "../../lib/closedPrompts";
import { actorCount, actorImageAlt, actorImageUrl, actorText, currentProfileName, fullProfileHandle, invalidateCurrentProfile, updateCurrentProfile, useCurrentProfile, withImageAlt } from "../../lib/api/profile";
import { memberCount, peopleCount, postCount } from "../../lib/i18n/counts";
import { number } from "../../lib/i18n/format";
import ProfilePicture from "../stories/ProfilePicture";
import { useAllChecked } from "../../lib/mediaChecks";

type ProfilePicture = "icon" | "image";
const PICTURE_TYPES = "image/avif,image/gif,image/jpeg,image/png,image/webp";
const MAX_PICTURE_BYTES = 10 * 1024 * 1024;

const profileTabs = ["Posts", "Media", "Bookmarks", "Feeds", "Starter Packs", "Lists"] as const;
type ProfileTab = (typeof profileTabs)[number];
const COLLECTIONS: Partial<Record<ProfileTab, { kind: ProfileCollectionKind; icon: string; empty: string }>> = {
  Feeds: { kind: "feeds", icon: "rss", empty: t`No feeds yet.` },
  "Starter Packs": { kind: "starter-packs", icon: "users-three", empty: t`No starter packs yet.` },
  Lists: { kind: "lists", icon: "list-dashes", empty: t`No lists yet.` },
};

const demoProfileHandle = "@dame.papersns.social";
const demoProfileAvatar = designAvatar("Damon Outlaw", 180);
const demoProfileBanner = "/assets/banners/paper-studio.avif";
const profileBio = "Founder of Paper. Daddy. Husband. Lover of sports. #Apple #CFB #NBA #NFL #Portugal";

const profileFeeds = [
  { name: "Harbour Watch", meta: "Feed by you · liked by 412", description: "Seawall, planning committee, tide gauge and the people who read the council papers so you do not have to.", icon: "waves" },
  { name: "Expired Film", meta: "Feed by you · liked by 1.2K", description: "Out-of-date stock, stand development, contact sheets and the occasional mystery canister.", icon: "camera" },
  { name: "Quiet Posters", meta: "Feed by you · liked by 286", description: "People who post once a day or less. Nothing trending, nothing loud.", icon: "feather" },
];

const profilePacks = [
  { name: "The coast at 5am", meta: "Starter pack · 18 accounts", description: "Tide tables, shingle, and the people who are already out there when the light arrives." },
  { name: "Film, developed at home", meta: "Starter pack · 24 accounts", description: "Darkroom people who post process, not gear." },
];

const pinnedStories = [
  { tag: "#dungeness", title: "One shoreline, four hundred frames", meta: "Pinned · 12 min read" },
  { tag: "#coldwater", title: "Swimming through February without a wetsuit", meta: "Pinned · 6 min read" },
  { tag: "#expiredfilm", title: "What twelve-year-old Portra actually does", meta: "Pinned · 8 min read" },
];

const SAMPLE_VERIFIED = [{ did: "did:plc:z72i7hdynmk6r22z27h6tvur", name: "Bluesky", trusted: false, at: "2026-02-03T00:00:00.000Z" }];

export default function ProfilePage({ f7route }: { f7route: Router.Route }) {
  const openedFromActivity = f7route.url.includes("/activity/profile/");
  const ios = getPlatform() === "ios";
  const { session, profile: apiProfile, setProfile: setApiProfile, loading: profileLoading, error: profileError, counts: profileCounts } = useCurrentProfile();
  const liveAccount = Boolean(session);
  const profileHandle = session ? fullProfileHandle(apiProfile, session) : demoProfileHandle;
  const profileAvatar = liveAccount ? actorImageUrl(apiProfile?.icon) : demoProfileAvatar;
  const profileBanner = liveAccount ? actorImageUrl(apiProfile?.image) : demoProfileBanner;
  const [activeTab, setActiveTab] = useState<ProfileTab>(() => f7route.url.includes("/saved/") ? "Bookmarks" : "Posts");
  const [menuOpen, setMenuOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [displayName, setDisplayName] = useState(() => session ? currentProfileName(null, session) : "Damon Outlaw");
  const [bio, setBio] = useState(() => session ? "" : profileBio);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileProblem, setProfileProblem] = useState("");
  /** The Pod's page where the person can let Memory change their profile, once the Pod has refused a change. */
  const [permissionUrl, setPermissionUrl] = useState<string | null>(null);
  /** A new photo and banner, picked and not saved yet. */
  const [pictures, setPictures] = useState<Partial<Record<ProfilePicture, { file: File; url: string }>>>({});
  /** How the photo and banner are described, as edited; left out while they are as the Pod has them. */
  const [pictureAlts, setPictureAlts] = useState<Partial<Record<ProfilePicture, string>>>({});
  const pickPicture = (kind: ProfilePicture, picked: { file: File; url: string } | undefined) => {
    if (pictures[kind]) URL.revokeObjectURL(pictures[kind].url);
    setPictures((current) => ({ ...current, [kind]: picked }));
  };
  const choosePicture = (kind: ProfilePicture, file: File | undefined) => {
    if (!file) return;
    if (!PICTURE_TYPES.split(",").includes(file.type)) setProfileProblem(t`Use an AVIF, GIF, JPEG, PNG or WebP picture.`);
    else if (file.size > MAX_PICTURE_BYTES) setProfileProblem(t`Pictures can be up to 10 MB.`);
    else {
      setProfileProblem("");
      pickPicture(kind, { file, url: URL.createObjectURL(file) });
      // The old description is of the old picture.
      setPictureAlts((current) => ({ ...current, [kind]: "" }));
    }
  };
  /** Your links and other fields as the Pod has them; null until read. */
  const [details, setDetails] = useState<{ token: string; value: ProfileDetails } | null>(null);
  const token = session?.token ?? null;
  const ownDetails = token && details?.token === token ? details.value : null;
  /** The links as edited; null while they are as the Pod has them, which can arrive after the editor opens. */
  const [linkDrafts, setLinkDrafts] = useState<LinkDraft[] | null>(null);
  const editedLinks = linkDrafts ?? ownDetails?.links.map(({ title, url }, key) => ({ key, title, url })) ?? null;
  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    fetchOwnDetails(controller.signal)
      .then((value) => setDetails({ token, value }))
      .catch(() => {
        // Without them the profile shows no links, and they can't be edited, so none are lost.
      });
    return () => controller.abort();
  }, [token]);
  /** Your featured hashtags as the Pod had them when editing began, and as edited; null when they couldn't be read. */
  const [tagDrafts, setTagDrafts] = useState<{ saved: string[]; now: string[] } | null>(null);
  const openEdit = () => {
    setTagDrafts(null);
    if (token) void fetchOwnFeaturedTags().then((saved) => setTagDrafts((current) => current ?? { saved, now: saved })).catch(() => undefined);
    setLinkDrafts(null);
    setPictureAlts({});
    setProfileProblem("");
    setPermissionUrl(null);
    setEditOpen(true);
  };
  const closeEdit = () => {
    if (profileSaving) return;
    pickPicture("icon", undefined);
    pickPicture("image", undefined);
    setDisplayName(session ? currentProfileName(apiProfile, session) : displayName);
    setBio(session ? actorText(apiProfile?.summary) : bio);
    setEditOpen(false);
  };
  const saveProfile = async () => {
    setProfileSaving(true);
    setProfileProblem("");
    setPermissionUrl(null);
    let saved = apiProfile;
    try {
      // One after the other: each answer is the whole profile, and the next change is made to it.
      for (const kind of ["icon", "image"] as const) {
        const picture = pictures[kind];
        if (!picture) continue;
        saved = await uploadProfileImage(kind, picture.file);
        pickPicture(kind, undefined);
      }
      const name = displayName.trim();
      const summary = bio.trim();
      const described = (["icon", "image"] as const).filter((kind) => pictureAlts[kind] !== undefined && pictureAlts[kind].trim() !== actorImageAlt(saved?.[kind]));
      if (!session || !saved || name !== currentProfileName(saved, session) || summary !== actorText(saved.summary) || described.length > 0) {
        // Only what was changed here: the rest, such as a photo set on another device, stays as the Pod has it now.
        saved = await updateCurrentProfile((current) => ({
          name,
          summary,
          ...Object.fromEntries(described.map((kind) => [kind, withImageAlt(current[kind], pictureAlts[kind]!)])),
        }));
      }
      if (token && ownDetails && linkDrafts) {
        const links = linkDrafts.map(({ title, url }) => ({ title: title.trim(), url: url.trim() })).filter(({ title, url }) => title || url);
        if (JSON.stringify(links) !== JSON.stringify(ownDetails.links.map(({ title, url }) => ({ title, url })))) {
          if (links.some(({ url }) => !url)) throw new Error(t`Add an address to each link, or remove it.`);
          setDetails({ token, value: await saveOwnLinks(links) });
          invalidateCurrentProfile();
        }
      }
      if (token && tagDrafts && JSON.stringify(tagDrafts.now) !== JSON.stringify(tagDrafts.saved)) {
        const kept = await saveOwnFeaturedTags(tagDrafts.now);
        setTagDrafts({ saved: kept, now: kept });
      }
      setEditOpen(false);
      showNotice(t`Profile updated`);
    } catch (error) {
      setProfileProblem(error instanceof Error && error.message ? error.message : t`Couldn’t save profile. Try again.`);
      void profilePermissionPage(error).then(setPermissionUrl);
    } finally {
      // What was saved before a failure stays saved, so it shows too.
      if (saved !== apiProfile) {
        invalidateCurrentProfile();
        setApiProfile(saved);
      }
      setProfileSaving(false);
    }
  };
  const [notice, setNotice] = useState("");
  const [noteEditorOpen, setNoteEditorOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState("");
  const showProfileAlt = useSettingEnabled("alt-profile", false);
  const profileNote = useStoredSetting("paper-profile-private-note", "");
  const [connectedSources, setConnectedSources] = useState<string[]>(getLivePulseSources);
  const presencePrompt = usePrompt("presence");
  const [altOpen, setAltOpen] = useState<AltOf | null>(null);
  const toggleAlt = (of: AltOf) => setAltOpen((open) => (open === of ? null : of));
  const bannerAlt = liveAccount ? actorImageAlt(apiProfile?.image) : t`Paper studio artwork.`;
  const avatarAlt = liveAccount ? actorImageAlt(apiProfile?.icon) : t`Profile portrait illustration.`;
  const { savedIds, toggleSaved } = useSavedPosts();
  const own = useOwnPosts(session);
  const collectionTab = COLLECTIONS[activeTab];
  const collection = useOwnCollection(session, collectionTab?.kind ?? null);
  const samplePosts = useMemo(() => posts.filter((post) => post.author.handle === demoProfileHandle), []);
  const ownPosts = liveAccount ? own.posts : samplePosts;
  const mediaPosts = ownPosts.filter((post) => post.images?.length || (post.live && post.video));
  const liveSaved = useLiveSavedPosts();
  useKeywordFiltersVersion();
  const sampleSaved = useMemo(() => savedIds.map((id) => posts.find((post) => post.id === id)).filter((post) => post !== undefined), [savedIds]);
  // Signed in, Bookmarks shows the account's saved posts from the Memory API; signed out, the sample ones.
  const savedPosts = useAllChecked(liveAccount ? liveSaved.posts : sampleSaved, activeTab === "Bookmarks" ? Infinity : 0);
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const featuredTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const post of ownPosts) {
      for (const tag of post.text.match(/#[\p{L}\p{N}_]+/gu) ?? []) {
        counts.set(tag.toLowerCase(), (counts.get(tag.toLowerCase()) ?? 0) + 1);
      }
    }
    for (const tag of bio.match(/#[\p{L}\p{N}_]+/gu) ?? []) {
      counts.set(tag.toLowerCase(), (counts.get(tag.toLowerCase()) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [ownPosts, bio]);
  // Signed in, the hashtags are those chosen for the profile, as others see them; signed out, the sample's own.
  const featured = useFeatured(session?.user.webId ?? null, session?.user.id ?? null);
  const friends = useFriends(null, session?.user.id ?? null);
  // Only accounts on Bluesky can be verified, and who verified yours is read as it is for anyone else.
  const ownDid = session?.user.atprotoDid ?? null;
  const { value: ownAccount } = useLoaded(ownDid && `own|${ownDid}`, (signal) => fetchAccount(ownDid!, signal));
  const shownTags = liveAccount ? featured?.tags ?? [] : featuredTags.map(([tag, posts]) => ({ name: tag.slice(1), posts }));
  const pinnedPosts = liveAccount ? featured?.pinned ?? [] : [];
  const tagged = useAuthorTagPosts({ uri: session?.user.webId ?? null, did: session?.user.atprotoDid ?? null }, liveAccount ? selectedTag : null);
  const timelinePosts = !selectedTag ? ownPosts : liveAccount ? tagged.posts : ownPosts.filter((post) => post.text.toLowerCase().includes(`#${selectedTag}`));
  const pickTag = (tag: string | null) => {
    setSelectedTag(tag);
    if (tag) setActiveTab("Posts");
  };

  const showNotice = (message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 1800);
  };
  // Fill the form whenever a new profile arrives from the API, but never over what is being typed
  const [lastApiProfile, setLastApiProfile] = useState<typeof apiProfile>(null);
  if (apiProfile !== lastApiProfile) {
    setLastApiProfile(apiProfile);
    if (apiProfile && session && (!editOpen || !lastApiProfile)) {
      setDisplayName(currentProfileName(apiProfile, session));
      setBio(actorText(apiProfile.summary));
    }
  }
  useEffect(() => subscribeLivePulse(() => setConnectedSources(getLivePulseSources())), []);
  const shareProfile = async () => {
    const url = session?.user.webId ?? window.location.href;
    if (navigator.share) {
      try { await navigator.share({ title: displayName, text: profileHandle, url }); } catch { /* The share sheet was dismissed. */ }
    } else if (navigator.clipboard) {
      await navigator.clipboard.writeText(url);
      showNotice(t`Profile link copied`);
    }
  };

  const renderPosts = (items: typeof posts) => items.length ? (
    <PostList flat>
      {items.map((post) => <PostCard key={post.id} post={post} filterContext="Profiles" onOpen={() => openPost(post)} />)}
    </PostList>
  ) : <div className="px-5 py-8 text-center text-[13.5px] text-ink2">{activeTab === "Bookmarks" ? t`No saved posts yet.` : liveAccount && selectedTag && activeTab === "Posts" ? (tagged.loading ? t`Loading posts…` : tagged.failed ? t`Your posts couldn’t be loaded. Try again in a moment.` : t`No posts tagged #${selectedTag} have loaded yet.`) : own.failed ? t`Your posts couldn’t be loaded. Try again in a moment.` : liveAccount && own.loading ? t`Loading posts…` : t`No posts yet.`}</div>;
  return (
    <Screen onReachEnd={() => { if (collectionTab) collection.more(); else if (activeTab === "Posts" && selectedTag) tagged.more(); else if (activeTab !== "Bookmarks") own.more(); }} ownHeader edgeToEdge onBackground contentClassName="p-0 pb-[calc(156px+env(safe-area-inset-bottom))]" fab={<ComposeFab platform={ios ? "ios" : "android"} />}>
      {openedFromActivity && createPortal(
        <div className="app-main-pane-anchor pointer-events-none fixed inset-x-0 top-0 z-[9999] mx-auto h-0 max-w-[480px]">
          <button type="button" aria-label={t`Close notification`} onClick={() => goBack("/activity/")} className="pointer-events-auto absolute right-4 top-[calc(env(safe-area-inset-top)+14px)] grid h-[30px] w-[30px] place-items-center rounded-full bg-chip text-ink transition-opacity active:opacity-70"><Icon name="x" size={14} /></button>
        </div>,
        document.body,
      )}
      <ProfileBanner src={profileBanner}>
        {showProfileAlt && profileBanner && <ProfileAlt of="banner" alt={bannerAlt} open={altOpen === "banner"} onToggle={() => toggleAlt("banner")} />}
        {!openedFromActivity && <div className="absolute right-[7px] flex text-white [text-shadow:0_1px_8px_rgba(0,0,0,.4)]" style={{ top: bannerButtonTop() }}>
          <button type="button" aria-label={t`Share profile`} onClick={shareProfile} className="-my-2.5 grid h-9 w-9 place-items-center"><Icon name="share-network" size={17} /></button>
          <button type="button" aria-label={t`Settings`} onClick={() => go("/settings/")} className="-my-2.5 grid h-9 w-9 place-items-center"><Icon name="settings" size={17} /></button>
        </div>}
      </ProfileBanner>

      <section className="relative px-5">
        <div className="relative -mt-[42px] flex items-end justify-between">
          <PictureFrame>
            <ProfilePicture who={liveAccount ? { uri: session?.user.webId ?? null, did: session?.user.atprotoDid ?? null } : null} own name={displayName} handle={profileHandle} src={profileAvatar} />
            {showProfileAlt && profileAvatar && <ProfileAlt of="avatar" alt={avatarAlt} open={altOpen === "avatar"} onToggle={() => toggleAlt("avatar")} />}
          </PictureFrame>
          <button type="button" aria-label={t`Profile menu`} aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)} className={`mb-[5px] ${PROFILE_BUTTON}`}><Icon name="dots-three" size={16} filled /></button>
          {menuOpen && <button type="button" tabIndex={-1} aria-hidden="true" onClick={() => setMenuOpen(false)} className="fixed inset-0 z-20 cursor-default" />}
          {menuOpen && <div role="menu" aria-label={t`Profile menu`} className={`absolute right-0 top-[calc(100%+8px)] z-30 w-[220px] overflow-hidden border border-rule bg-surface shadow-xl ${ios ? "rounded-[16px]" : "rounded-[18px]"}`}>
            {[
              [t`Edit profile`, "pencil-simple-line", () => { setMenuOpen(false); openEdit(); }],
              // Notes are on other people's profiles now; one written here before can still be read, changed or emptied.
              ...(profileNote ? [[t`Private note`, "note-pencil", () => { setMenuOpen(false); setNoteDraft(profileNote); setNoteEditorOpen(true); }]] : []),
              [t`Share profile`, "share-network", () => { setMenuOpen(false); void shareProfile(); }],
              [t`Saved posts`, "bookmark-simple", () => { setMenuOpen(false); go("/saved/"); }],
              [t`Your activity`, "chart-bar", () => { setMenuOpen(false); go("/activity/"); }],
            ].map(([label, icon, action]) => <button key={label as string} type="button" role="menuitem" onClick={action as () => void} className="flex min-h-[46px] w-full items-center gap-3 border-b border-hair px-4 text-left text-[13px] last:border-0"><Icon name={icon as string} size={16} className="text-ink2" />{label as string}</button>)}
          </div>}
        </div>

        <div className="mt-[13px] flex items-center gap-2">
          <h1 className="min-w-0 font-serif text-[26px] font-semibold leading-[1.08] tracking-[-0.022em] [overflow-wrap:anywhere]">{displayName}</h1>
          <VerifiedBadge by={liveAccount ? ownAccount?.verifiedBy : SAMPLE_VERIFIED} />
        </div>
        <div className="mt-[5px] font-mono text-[11px] tracking-[0.023em] text-ink2 [overflow-wrap:anywhere]">{profileHandle}</div>
        <ProfileCounts counts={liveAccount
          ? [
            // A dash, not 0, for a number that isn't known (yet).
            { value: profileCounts?.posts ?? actorCount(apiProfile?.outbox) ?? "–", label: t`posts` },
            { value: profileCounts?.followers ?? actorCount(apiProfile?.followers) ?? "–", label: t`followers` },
            { value: profileCounts?.following ?? actorCount(apiProfile?.following) ?? "–", label: t`following` },
          ]
          : [{ value: 148, label: t`posts` }, { value: 2910, label: t`followers` }, { value: 312, label: t`following` }]} />
        {showProfileAlt && altOpen && <ProfileAltText of={altOpen} alt={altOpen === "banner" ? bannerAlt : avatarAlt} onClose={() => setAltOpen(null)} />}

        {bio && <p className="mt-3 whitespace-pre-line font-serif text-[16.5px] leading-[1.52] text-ink/90"><PostText text={bio}/></p>}
        {profileError && <p role="status" className="mt-3 text-[12px] text-ink2"><Trans>Profile details couldn’t be loaded. Showing the signed-in account name.</Trans></p>}
        {profileLoading && !apiProfile && <p className="mt-3 text-[12px] text-ink2"><Trans>Loading account profile…</Trans></p>}
        <ProfileLinks accountId={session?.user.webId ?? null} links={ownDetails?.links ?? []} facts={ownDetails?.facts ?? []} joinedAt={liveAccount ? actorText(apiProfile?.published) || null : "2023-04-15T12:00:00Z"} />

      </section>

      {connectedSources.length === 0 && presencePrompt.shown && (
        <section aria-label={t`Show what you’re up to`} className="relative mx-5 mt-[18px] flex flex-col items-start gap-[7px] rounded-[20px] border border-dashed border-rule px-4 pb-4 pt-[15px]">
          <button type="button" aria-label={t`Dismiss`} onClick={presencePrompt.close} className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full text-ink2 after:absolute after:-inset-1.5"><Icon name="x" size={16} /></button>
          <span className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.045em] text-ink2"><Icon name="eye-slash" size={11} /><Trans>Only you see this</Trans></span>
          <h2 className="text-[15px] font-semibold tracking-[-0.01em]"><Trans>Show what you’re up to</Trans></h2>
          <p className="text-[13px] leading-[1.45] text-ink2"><Trans>Rich presence shares what you’re listening to, playing or watching, and lets friends join in. It stays hidden until you connect a source.</Trans></p>
          <button type="button" onClick={() => go("/settings/connections/")} className="mt-1 min-h-[38px] rounded-full bg-accent px-4 text-[13px] font-semibold text-white"><Trans>Set up in Settings</Trans></button>
        </section>
      )}

      <FeaturedTagStrip tags={shownTags} picked={selectedTag} onPick={pickTag} />
      {!selectedTag && <PinnedPosts posts={pinnedPosts} />}

      {!selectedTag && <ProfileFriends own page={friends} account={null} first={displayName} />}
      <ProfileTabs tabs={profileTabs} active={activeTab} onPick={setActiveTab} />

      {activeTab === "Posts" && <>
        {!selectedTag && !liveAccount && <>
          <div className="flex items-center justify-between px-5 pb-2 pt-4">
            <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.05em] text-ink2"><Icon name="push-pin" size={13} className="text-accent" /><Trans>Pinned · {pinnedStories.length}</Trans></div>
          </div>
          <div className="flex flex-col gap-px border-y border-rule bg-rule">
            {pinnedStories.map((story, index) => <button key={story.title} type="button" onClick={() => { const post = ownPosts[index % ownPosts.length]; if (post) go(`/post/${post.id}/`); }} className="flex items-center gap-3 bg-surface px-5 py-3.5 text-left">
              <span className="min-w-0 flex-1">
                <span className="block font-mono text-[10px] uppercase tracking-[0.045em] text-accent">{story.tag}</span>
                <span className="mt-1 block font-serif text-[17px] font-semibold leading-[1.28] tracking-[-0.015em]">{story.title}</span>
                <span className="mt-1.5 block font-mono text-[10px] text-ink2">{story.meta}</span>
              </span>
              {ownPosts[index]?.images?.[0]?.src && <span className="h-[68px] w-[68px] shrink-0 rounded-[10px] bg-cover bg-center" style={{ backgroundImage: `url("${ownPosts[index].images[0].src}")` }} />}
            </button>)}
          </div>
        </>}
        {selectedTag && <TagFilterBar tag={selectedTag} posts={shownTags.find(({ name }) => name === selectedTag)?.posts ?? null} onClear={() => pickTag(null)} />}
        {renderPosts(timelinePosts)}
      </>}
      {activeTab === "Bookmarks" && <>
        <div className="flex flex-col gap-[7px] px-1 pb-7 pt-4">
          <div className="px-[14px] pb-1.5 text-[15px] font-medium tracking-[-0.01em]"><Trans>Bookmarks</Trans> · {postCount(savedPosts.length)}</div>
          {savedPosts.map((post) => {
            // A post behind a label, a warning or a sensitive veil shows no picture or text here, only its warning.
            const view = moderationView(post);
            const filter = matchedKeywordFilter(post, "Subscribed feeds");
            const gated = Boolean(post.cw) || post.sensitive === true || post.mediaCheck !== undefined || view.cover !== null || view.media !== null || view.keyword !== null || coversPost(filter) || filter?.action === "blur";
            const image = gated ? undefined : post.images?.[0];
            const preview = gated ? post.cw ?? (filter ? t`Hidden by your keyword filter` : t`Hidden by your content settings`) : lineOf(post);
            return <article key={post.id} className="flex min-h-[70px] items-stretch overflow-hidden rounded-[14px] bg-chip">
              <button type="button" aria-label={t`Open post by ${post.author.name}`} onClick={() => openPost(post)} className="relative flex w-[24%] flex-none items-center justify-center overflow-hidden bg-surface">
                {image ? <img src={image.src} alt={image.alt ?? ""} className="absolute inset-0 h-full w-full object-cover" /> : <Avatar name={post.author.name} src={post.author.avatar ?? designAvatar(post.author.name)} size={38} />}
              </button>
              <div className="flex min-w-0 flex-1 flex-col items-start justify-center gap-0.5 py-[9px] pl-4 pr-1.5">
                <button type="button" onClick={() => go(post.author.id ? personPath(post.author.id) : "/profile/")} className="max-w-full truncate border-0 bg-transparent p-0 text-left text-[12.5px] font-semibold text-accent">{post.author.name}</button>
                <button type="button" onClick={() => openPost(post)} className="line-clamp-2 max-w-full border-0 bg-transparent p-0 text-left font-serif text-[15.5px] font-bold leading-[1.25] tracking-[-0.012em]">{preview}</button>
              </div>
              <button type="button" aria-label={t`Remove from saved`} onClick={() => (post.live ? void toggleLiveBookmark(post) : toggleSaved(post.id))} className="my-auto mr-3 ml-2 grid h-9 w-9 flex-none place-items-center rounded-full bg-accent text-white"><Icon name="bookmark-simple" size={20} filled /></button>
            </article>;
          })}
          {savedPosts.length === 0 && <p className="px-[14px] py-4 text-[13.5px] text-ink2"><Trans>No saved posts yet.</Trans></p>}
        </div>
      </>}
      {activeTab === "Media" && <div className="grid grid-cols-3 gap-px border-y border-rule bg-rule">
        {mediaPosts.map((post) => <button key={post.id} type="button" onClick={() => openPost(post)} aria-label={t`Open post`} className="grid aspect-square place-items-center overflow-hidden bg-chip text-ink2">{post.images?.[0] ? <img src={post.images[0].src} alt={post.images[0].alt ?? t`Post media`} loading="lazy" className="h-full w-full object-cover" /> : <Icon name="play" size={20} />}</button>)}
        {!mediaPosts.length && <p className="col-span-3 px-5 py-8 text-center text-[13.5px] text-ink2"><Trans>No photos or videos yet.</Trans></p>}
      </div>}
      {liveAccount && collectionTab && <div className="flex flex-col">
        {collection.items.map((row) => {
          const people = row.members === null ? null : activeTab === "Lists" ? memberCount(row.members) : peopleCount(row.members);
          const meta = [activeTab === "Feeds" ? t`Feed by you` : activeTab === "Lists" ? (row.purpose === "moderation" ? t`Moderation list by you` : t`List by you`) : t`Starter pack by you`, people, row.likes === null ? null : t`liked by ${number(row.likes)}`].filter(Boolean).join(" · ");
          const body = <>
            {row.avatarUrl ? <img src={row.avatarUrl} alt="" className="h-11 w-11 flex-none rounded-[11px] bg-chip object-cover" /> : <span className="grid h-11 w-11 flex-none place-items-center rounded-[11px] bg-chip text-ink2"><Icon name={collectionTab.icon} size={20}/></span>}
            <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold tracking-[-0.01em]">{row.name}</span><span className="block text-[12.5px] text-ink2">{meta}</span>{row.description && <span className="mt-[3px] block text-[13.5px] leading-[1.4]">{row.description}</span>}</span>
          </>;
          const style = "flex items-start gap-[13px] border-b border-rule px-[18px] py-[15px] text-left";
          return activeTab === "Starter Packs" ? <button key={row.uri} type="button" onClick={() => go(packPath(row.uri))} className={style}>{body}</button> : activeTab === "Feeds" && isFeedUri(row.uri) ? <button key={row.uri} type="button" onClick={() => go(feedPath(row.uri))} className={style}>{body}</button> : activeTab === "Lists" && row.purpose !== "moderation" && isListUri(row.uri) ? <button key={row.uri} type="button" onClick={() => go(listPath(row.uri))} className={style}>{body}</button> : <div key={row.uri} className={style}>{body}</div>;
        })}
        {!collection.items.length && <p role="status" className="px-5 py-8 text-center text-[13.5px] text-ink2">{collection.loading ? t`Loading…` : collection.failed ? t`These couldn’t be loaded. Try again in a moment.` : collectionTab.empty}</p>}
      </div>}
      {!liveAccount && activeTab === "Feeds" && <div className="flex flex-col gap-px border-y border-rule bg-rule">{profileFeeds.map((feed) => <button key={feed.name} type="button" onClick={() => go("/feeds/")} className="flex items-start gap-3 bg-surface px-[18px] py-[15px] text-left"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-[12px] bg-chip text-ink2"><Icon name={feed.icon} size={20}/></span><span className="min-w-0"><span className="block text-[15px] font-semibold">{feed.name}</span><span className="mt-0.5 block font-mono text-[10px] text-ink2">{feed.meta}</span><span className="mt-2 block text-[13px] leading-[1.4]">{feed.description}</span></span></button>)}</div>}
      {!liveAccount && activeTab === "Starter Packs" && <div className="flex flex-col gap-px border-y border-rule bg-rule">{profilePacks.map((pack) => <button key={pack.name} type="button" onClick={() => go("/starter-packs/")} className="bg-surface px-[18px] py-4 text-left"><span className="block text-[15px] font-semibold">{pack.name}</span><span className="mt-1 block font-mono text-[10px] text-ink2">{pack.meta}</span><span className="mt-2 block text-[13px] leading-[1.4]">{pack.description}</span></button>)}</div>}
      {!liveAccount && activeTab === "Lists" && <div className="flex flex-col">
        {[
          { name: "Harbour committee", meta: t`List by you · 9 members`, description: "Councillors, the harbour master and local reporters covering the redevelopment." },
          { name: "Film lab people", meta: t`List by you · 14 members`, description: "Labs and darkroom folk worth asking before you send a roll off." },
          { name: "Swim group", meta: t`List by you · 11 members`, description: "Saturday west steps crowd." },
        ].map((list) => <div key={list.name} className="flex items-start gap-[13px] border-b border-rule px-[18px] py-[15px]">
          <span className="grid h-11 w-11 flex-none place-items-center rounded-[11px] bg-chip text-ink2"><Icon name="list-dashes" size={20}/></span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold tracking-[-0.01em]">{list.name}</span>
            <span className="block text-[12.5px] text-ink2">{list.meta}</span>
            <span className="mt-[3px] block text-[13.5px] leading-[1.4]">{list.description}</span>
          </span>
        </div>)}
      </div>}

      {noteEditorOpen && <div className="fixed inset-0 z-[10000] flex items-end bg-black/45" onClick={() => setNoteEditorOpen(false)}><form onSubmit={(event) => { event.preventDefault(); localStorage.setItem("paper-profile-private-note", noteDraft.trim()); notifySettingsChanged(); setNoteEditorOpen(false); showNotice(t`Private note saved`); }} onClick={(event) => event.stopPropagation()} className={`w-full bg-surface px-5 pb-[max(24px,env(safe-area-inset-bottom))] pt-4 text-ink ${ios ? "rounded-t-[16px]" : "rounded-t-[28px]"}`}><div className="mx-auto mb-4 h-[5px] w-9 rounded-full bg-rule"/><div className="mb-3 flex items-center justify-between"><button type="button" onClick={() => setNoteEditorOpen(false)} className="text-[14px] text-accent"><Trans>Cancel</Trans></button><h2 className="font-serif text-[20px] font-semibold"><Trans>Private note</Trans></h2><button type="submit" className="text-[14px] font-semibold text-accent"><Trans>Save</Trans></button></div><p className="mb-3 text-[12px] text-ink2"><Trans>Only you can see this note.</Trans></p><textarea autoFocus value={noteDraft} onChange={(event) => setNoteDraft(event.target.value)} maxLength={500} rows={4} placeholder={t`Add a private note about this account`} className="w-full resize-none rounded-xl border border-rule bg-bg px-3 py-2.5 text-[14px] leading-[1.45] outline-none"/></form></div>}
      {notice && <div role="status" className="fixed bottom-[calc(82px+env(safe-area-inset-bottom))] left-1/2 z-40 -translate-x-1/2 rounded-full bg-ink px-4 py-2 text-xs font-medium text-bg shadow-lg">{notice}</div>}
      {editOpen && createPortal(<div className="fixed inset-0 z-[10000] flex items-end bg-black/45" onClick={closeEdit}>
        <form onSubmit={(event) => {
          event.preventDefault();
          if (!session) { closeEdit(); showNotice(t`Profile updated`); return; }
          if (!profileSaving) void saveProfile();
        }} onClick={(event) => event.stopPropagation()} className={`max-h-[90dvh] w-full overflow-y-auto overscroll-contain bg-surface px-5 pb-[max(28px,env(safe-area-inset-bottom))] text-ink ${ios ? "rounded-t-[16px]" : "rounded-t-[28px]"}`}>
          <div className="sticky top-0 z-10 -mx-5 mb-4 bg-surface px-5 pb-2 pt-3">
          <span className="mx-auto mb-4 block h-[5px] w-9 rounded-full bg-rule" />
          <div className="flex items-center justify-between"><button type="button" onClick={closeEdit} className="text-[15px] text-accent"><Trans>Cancel</Trans></button><h2 className="font-serif text-[20px] font-semibold"><Trans>Edit profile</Trans></h2><button type="submit" disabled={profileSaving} className="text-[15px] font-semibold text-accent disabled:opacity-50">{profileSaving ? t`Saving…` : t`Save`}</button></div>
          </div>
          <div className="relative mb-9">
            <label className="relative block aspect-[3/1] w-full cursor-pointer overflow-hidden rounded-[14px] border border-rule bg-chip">
              {(pictures.image?.url ?? profileBanner) && <img src={pictures.image?.url ?? profileBanner} alt="" className="absolute inset-0 h-full w-full object-cover" />}
              <span className="absolute right-2.5 top-2.5 grid h-8 w-8 place-items-center rounded-full bg-black/55 text-white"><Icon name="camera" size={16} /></span>
              <input type="file" accept={PICTURE_TYPES} disabled={profileSaving} aria-label={t`Change banner`} className="absolute inset-0 cursor-pointer opacity-0" onChange={(event) => { choosePicture("image", event.target.files?.[0]); event.target.value = ""; }} />
            </label>
            <label className="absolute -bottom-7 left-3 block h-[72px] w-[72px] cursor-pointer overflow-hidden rounded-full border-[3px] border-surface bg-chip">
              <Avatar name={displayName || "You"} src={pictures.icon?.url ?? profileAvatar} size={66} />
              <span className="absolute inset-0 grid place-items-center rounded-full bg-black/35 text-white"><Icon name="camera" size={18} /></span>
              <input type="file" accept={PICTURE_TYPES} disabled={profileSaving} aria-label={t`Change profile photo`} className="absolute inset-0 cursor-pointer opacity-0" onChange={(event) => { choosePicture("icon", event.target.files?.[0]); event.target.value = ""; }} />
            </label>
          </div>
          {profileProblem && <p role="alert" className="mb-3 text-[13px] text-[#c8412a]">{profileProblem}</p>}
          {permissionUrl && <button type="button" onClick={() => window.location.assign(permissionUrl)} className="mb-3 rounded-full bg-accent px-3.5 py-1.5 text-[13px] font-semibold text-white"><Trans>Review on your Pod</Trans></button>}
          {([["icon", pictures.icon?.url ?? profileAvatar], ["image", pictures.image?.url ?? profileBanner]] as const).map(([kind, shown]) => shown && (
            <label key={kind} className="mb-3 block text-xs font-semibold">{kind === "icon" ? t`Photo description` : t`Banner description`}<input value={pictureAlts[kind] ?? actorImageAlt(apiProfile?.[kind])} maxLength={1500} disabled={profileSaving} onChange={(event) => setPictureAlts((current) => ({ ...current, [kind]: event.target.value }))} placeholder={kind === "icon" ? t`What your photo shows, for people who can’t see it` : t`What your banner shows, for people who can’t see it`} className="mt-1.5 h-11 w-full rounded-xl border border-rule bg-bg px-3 text-sm outline-none" /></label>
          ))}
          <label className="mb-3 block text-xs font-semibold"><Trans>Name</Trans><input value={displayName} onChange={(event) => setDisplayName(event.target.value)} className="mt-1.5 h-11 w-full rounded-xl border border-rule bg-bg px-3 text-sm outline-none" /></label>
          <label className="block text-xs font-semibold"><Trans>Bio</Trans><textarea value={bio} onChange={(event) => setBio(event.target.value)} rows={4} className="mt-1.5 w-full resize-none rounded-xl border border-rule bg-bg px-3 py-2.5 text-sm leading-relaxed outline-none" /></label>
          {editedLinks && <LinkFields links={editedLinks} onChange={setLinkDrafts} disabled={profileSaving} address={session?.user.webId ?? null} />}
          {tagDrafts && <TagFields tags={tagDrafts.now} suggested={featuredTags.map(([tag]) => tag.slice(1))} onChange={(now) => setTagDrafts({ ...tagDrafts, now })} disabled={profileSaving} />}
        </form>
      </div>, document.body)}
    </Screen>
  );
}
