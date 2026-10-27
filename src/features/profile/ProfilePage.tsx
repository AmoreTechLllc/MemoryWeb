import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import Avatar from "../../components/ui/Avatar";
import Icon from "../../components/ui/Icon";
import PostCard from "../../components/PostCard";
import Screen from "../../components/Screen";
import { go } from "../../lib/nav";
import { posts } from "../../mocks/posts";
import { useSavedPosts } from "../../lib/savedPosts";
import { getPlatform } from "../../lib/platform";
import { designAvatar, designPhoto } from "../../lib/designAssets";
import type { Router } from "framework7/types";
import { goBack } from "../../lib/nav";

const profileTabs = ["Posts", "Media", "Bookmarks", "Feeds", "Starter Packs", "Lists"] as const;
type ProfileTab = (typeof profileTabs)[number];

const profileHandle = "@mara@coast.social";
const profileAvatar = designAvatar("@mara@coast.social", 180);
const profileBanner = designPhoto("Denge Beach from Dungness Old Lighthouse.jpg", 1200);
const profileBio = "Salt-water photographer. Cold swims, expired film, and the slow news of one shoreline. Currently making a book about #dungeness — outtakes go to #coldwater and #expiredfilm.";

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

export default function ProfilePage({ f7route }: { f7route: Router.Route }) {
  const openedFromActivity = f7route.url.includes("/activity/profile/");
  const ios = getPlatform() === "ios";
  const [activeTab, setActiveTab] = useState<ProfileTab>(() => f7route.url.includes("/saved/") ? "Bookmarks" : "Posts");
  const [menuOpen, setMenuOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [displayName, setDisplayName] = useState("Mara Okonjo");
  const [bio, setBio] = useState(profileBio);
  const [notice, setNotice] = useState("");
  const { savedIds, toggleSaved } = useSavedPosts();
  const ownPosts = useMemo(() => posts.filter((post) => post.author.handle === profileHandle), []);
  const mediaPosts = ownPosts.filter((post) => post.images?.length);
  const savedPosts = useMemo(() => savedIds.map((id) => posts.find((post) => post.id === id)).filter((post) => post !== undefined), [savedIds]);
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const featuredTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const post of ownPosts) {
      for (const tag of post.text.match(/#[\p{L}\p{N}_]+/gu) ?? []) {
        counts.set(tag.toLowerCase(), (counts.get(tag.toLowerCase()) ?? 0) + 1);
      }
    }
    for (const tag of profileBio.match(/#[\p{L}\p{N}_]+/gu) ?? []) {
      counts.set(tag.toLowerCase(), (counts.get(tag.toLowerCase()) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [ownPosts]);
  const timelinePosts = selectedTag
    ? ownPosts.filter((post) => post.text.toLowerCase().includes(selectedTag))
    : ownPosts;

  const showNotice = (message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 1800);
  };
  const shareProfile = async () => {
    const url = window.location.href;
    if (navigator.share) {
      try { await navigator.share({ title: displayName, text: profileHandle, url }); } catch { /* The share sheet was dismissed. */ }
    } else if (navigator.clipboard) {
      await navigator.clipboard.writeText(url);
      showNotice("Profile link copied");
    }
  };

  const renderPosts = (items: typeof posts) => items.length ? (
    <div className="flex flex-col gap-px border-y border-rule bg-rule">
      {items.map((post) => <PostCard key={post.id} post={post} onOpen={() => go(`/post/${post.id}/`)} />)}
    </div>
  ) : <div className="px-5 py-8 text-center text-[13.5px] text-ink2">{activeTab === "Bookmarks" ? "No saved posts yet." : "No posts yet."}</div>;

  return (
    <Screen ownHeader edgeToEdge contentClassName="p-0 pb-[calc(68px+env(safe-area-inset-bottom))]">
      {openedFromActivity && createPortal(
        <div className="pointer-events-none fixed inset-x-0 top-0 z-[9999] mx-auto h-0 max-w-[480px]">
          <button type="button" aria-label="Close notification" onClick={() => goBack("/activity/")} className="pointer-events-auto absolute right-4 top-[calc(env(safe-area-inset-top)+14px)] grid h-[30px] w-[30px] place-items-center rounded-full bg-chip text-ink transition-opacity active:opacity-70"><Icon name="x" size={14} /></button>
        </div>,
        document.body,
      )}
      <div className="relative h-[186px] bg-cover bg-center" style={{ backgroundImage: `url("${profileBanner}")` }}>
        <div className="absolute inset-0 bg-gradient-to-b from-black/35 via-transparent to-black/25" />
        {!openedFromActivity && <div className="absolute right-4 flex items-center gap-4 text-white drop-shadow" style={{ top: ios ? "calc(env(safe-area-inset-top) + 54px)" : "calc(env(safe-area-inset-top) + 38px)" }}>
          <button type="button" aria-label="Share profile" onClick={shareProfile} className="grid h-9 w-9 place-items-center rounded-full bg-black/25"><Icon name="share-network" size={17} /></button>
          <button type="button" aria-label="Settings" onClick={() => go("/settings/")} className="grid h-9 w-9 place-items-center rounded-full bg-black/25"><Icon name="settings" size={17} /></button>
        </div>}
      </div>

      <section className="relative px-5">
        <div className="-mt-[42px] flex items-end justify-between">
          <Avatar name={displayName} src={profileAvatar} size={88} />
          <button type="button" aria-label="Profile menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)} className="mb-1 grid h-[38px] w-[38px] place-items-center rounded-full bg-chip text-ink"><Icon name="dots-three" size={18} /></button>
        </div>
        {menuOpen && <div role="menu" className={`absolute right-5 top-[48px] z-30 w-[220px] overflow-hidden border border-rule bg-surface shadow-xl ${ios ? "rounded-[16px]" : "rounded-[18px]"}`}>
          {[
            ["Edit profile", "pencil-simple-line", () => { setMenuOpen(false); setEditOpen(true); }],
            ["Share profile", "share-network", () => { setMenuOpen(false); void shareProfile(); }],
            ["Saved posts", "bookmark-simple", () => { setMenuOpen(false); go("/saved/"); }],
            ["Your activity", "chart-bar", () => { setMenuOpen(false); go("/activity/"); }],
          ].map(([label, icon, action]) => <button key={label as string} type="button" role="menuitem" onClick={action as () => void} className="flex min-h-[46px] w-full items-center gap-3 border-b border-hair px-4 text-left text-[13px] last:border-0"><Icon name={icon as string} size={16} className="text-ink2" />{label as string}</button>)}
        </div>}

        <div className="mt-3 flex items-center gap-2">
          <h1 className="font-serif text-[26px] font-semibold leading-[1.08] tracking-[-0.022em]">{displayName}</h1>
          <button type="button" aria-label="Verified account" className="text-accent"><Icon name="seal-check" size={19} filled /></button>
        </div>
        <div className="mt-[5px] font-mono text-[11px] tracking-[0.023em] text-ink2">{profileHandle}<span> · Dungeness, Kent</span></div>
        <p className="mt-3 font-serif text-[16.5px] leading-[1.52] text-ink/90">{bio}</p>

        <div className="mt-[14px] flex gap-[22px]">
          {[{ value: "148", label: "posts" }, { value: "2,910", label: "followers" }, { value: "312", label: "following" }].map((item) => <button key={item.label} type="button" className="text-left">
            <span className="text-[15px] font-bold tabular-nums">{item.value}</span><span className="ml-1.5 font-mono text-[11px] uppercase tracking-[0.041em] text-ink2">{item.label}</span>
          </button>)}
        </div>

        <div className="mt-[15px] flex flex-wrap gap-x-5 gap-y-3 border-t border-hair pt-[14px]">
          {[{ label: "Darkroom", value: "maraokonjo.com", verified: true }, { label: "Prints", value: "shop.maraokonjo.com", verified: false }, { label: "Joined", value: "March 2019", verified: false }].map((field) => <div key={field.label} className="min-w-[104px]">
            <div className="font-mono text-[11px] uppercase tracking-[0.045em] text-ink2">{field.label}</div>
            <div className={`mt-1 flex items-center text-[13.5px] font-semibold ${field.verified ? "text-[#2f7d4f]" : "text-ink"}`}>{field.value}{field.verified && <span className="ml-1 grid h-[15px] w-[15px] place-items-center rounded-full bg-[#2f7d4f] text-white"><Icon name="check" size={10} /></span>}</div>
          </div>)}
        </div>
      </section>

      <div role="tablist" aria-label="Profile" className={`mt-4 flex gap-2 overflow-x-auto px-4 scrollbar-none ${ios ? "bg-chip p-[3px]" : "border-b border-rule px-4"}`} style={ios ? { borderRadius: 11 } : undefined}>
        {profileTabs.map((tab) => <button key={tab} role="tab" aria-selected={activeTab === tab} type="button" onClick={() => setActiveTab(tab)} className={ios
          ? `min-h-[38px] shrink-0 rounded-[9px] px-3 text-[13px] font-medium ${activeTab === tab ? "bg-surface text-ink shadow-sm" : "text-ink2"}`
          : `shrink-0 border-b-[3px] px-1 pb-[11px] pt-3 text-[14px] ${activeTab === tab ? "border-accent font-bold text-ink" : "border-transparent font-medium text-ink2"}`}>{tab}</button>)}
      </div>

      {activeTab === "Posts" && <>
        {featuredTags.length > 0 && <div className="border-y border-rule bg-chip/50 py-3.5">
          <div className="flex gap-2 overflow-x-auto px-5 scrollbar-none">
            {featuredTags.map(([tag, count]) => <button key={tag} type="button" aria-pressed={selectedTag === tag} onClick={() => setSelectedTag(selectedTag === tag ? null : tag)} className={`flex shrink-0 flex-col rounded-xl border px-3 py-2 text-left ${selectedTag === tag ? "border-accent bg-accent/10 text-accent" : "border-rule bg-surface text-ink"}`}>
              <span className="text-[13px] font-semibold">{tag}</span><span className="mt-0.5 font-mono text-[10px] text-ink2">{count} {count === 1 ? "post" : "posts"}</span>
            </button>)}
          </div>
        </div>}
        {!selectedTag && <>
          <div className="flex items-center justify-between px-5 pb-2 pt-4">
            <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.05em] text-ink2"><Icon name="push-pin" size={13} className="text-accent" />Pinned · {pinnedStories.length}</div>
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
        {selectedTag && <div className="px-5 py-3 font-mono text-[11px] uppercase tracking-[0.04em] text-ink2">Posts tagged {selectedTag}<button type="button" onClick={() => setSelectedTag(null)} className="ml-3 text-accent">Clear</button></div>}
        {renderPosts(timelinePosts)}
      </>}
      {activeTab === "Bookmarks" && <>
        <div className="flex flex-col gap-[7px] px-1 pb-7 pt-4">
          <div className="px-[14px] pb-1.5 text-[15px] font-medium tracking-[-0.01em]">Bookmarks · {savedPosts.length} {savedPosts.length === 1 ? "post" : "posts"}</div>
          {savedPosts.map((post) => {
            const image = post.images?.[0];
            return <article key={post.id} className="flex min-h-[70px] items-stretch overflow-hidden rounded-[14px] bg-chip">
              <button type="button" aria-label={`Open post by ${post.author.name}`} onClick={() => go(`/post/${post.id}/`)} className="relative flex w-[24%] flex-none items-center justify-center overflow-hidden bg-surface">
                {image ? <img src={image.src} alt={image.alt ?? ""} className="absolute inset-0 h-full w-full object-cover" /> : <Avatar name={post.author.name} src={post.author.avatar ?? designAvatar(post.author.name)} size={38} />}
              </button>
              <div className="flex min-w-0 flex-1 flex-col items-start justify-center gap-0.5 py-[9px] pl-4 pr-1.5">
                <button type="button" onClick={() => go(`/profile/`)} className="max-w-full truncate border-0 bg-transparent p-0 text-left text-[12.5px] font-semibold text-accent">{post.author.name}</button>
                <button type="button" onClick={() => go(`/post/${post.id}/`)} className="line-clamp-2 max-w-full border-0 bg-transparent p-0 text-left font-serif text-[15.5px] font-bold leading-[1.25] tracking-[-0.012em]">{post.text}</button>
              </div>
              <button type="button" aria-label="Remove from saved" onClick={() => toggleSaved(post.id)} className="my-auto mr-3 ml-2 grid h-9 w-9 flex-none place-items-center rounded-full bg-accent text-white"><Icon name="bookmark-simple" size={20} filled /></button>
            </article>;
          })}
          {savedPosts.length === 0 && <p className="px-[14px] py-4 text-[13.5px] text-ink2">No saved posts yet.</p>}
        </div>
      </>}
      {activeTab === "Media" && <div className="grid grid-cols-3 gap-px border-y border-rule bg-rule">
        {mediaPosts.map((post) => <button key={post.id} type="button" onClick={() => go(`/post/${post.id}/`)} className="aspect-square overflow-hidden bg-chip"><img src={post.images?.[0]?.src} alt={post.images?.[0]?.alt ?? "Post media"} className="h-full w-full object-cover" /></button>)}
        {!mediaPosts.length && <p className="col-span-3 px-5 py-8 text-center text-[13.5px] text-ink2">No photos or videos yet.</p>}
      </div>}
      {activeTab === "Feeds" && <div className="flex flex-col gap-px border-y border-rule bg-rule">{profileFeeds.map((feed) => <button key={feed.name} type="button" onClick={() => go("/feeds/")} className="flex items-start gap-3 bg-surface px-[18px] py-[15px] text-left"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-[12px] bg-chip text-ink2"><Icon name={feed.icon} size={20}/></span><span className="min-w-0"><span className="block text-[15px] font-semibold">{feed.name}</span><span className="mt-0.5 block font-mono text-[10px] text-ink2">{feed.meta}</span><span className="mt-2 block text-[13px] leading-[1.4]">{feed.description}</span></span></button>)}</div>}
      {activeTab === "Starter Packs" && <div className="flex flex-col gap-px border-y border-rule bg-rule">{profilePacks.map((pack) => <button key={pack.name} type="button" onClick={() => go("/starter-packs/")} className="bg-surface px-[18px] py-4 text-left"><span className="block text-[15px] font-semibold">{pack.name}</span><span className="mt-1 block font-mono text-[10px] text-ink2">{pack.meta}</span><span className="mt-2 block text-[13px] leading-[1.4]">{pack.description}</span></button>)}</div>}
      {activeTab === "Lists" && <div className="flex flex-col">
        {[
          { name: "Harbour committee", meta: "List by you · 9 members", description: "Councillors, the harbour master and local reporters covering the redevelopment." },
          { name: "Film lab people", meta: "List by you · 14 members", description: "Labs and darkroom folk worth asking before you send a roll off." },
          { name: "Swim group", meta: "List by you · 11 members", description: "Saturday west steps crowd." },
        ].map((list) => <div key={list.name} className="flex items-start gap-[13px] border-b border-rule px-[18px] py-[15px]">
          <span className="grid h-11 w-11 flex-none place-items-center rounded-[11px] bg-chip text-ink2"><Icon name="list-dashes" size={20}/></span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold tracking-[-0.01em]">{list.name}</span>
            <span className="block text-[12.5px] text-ink2">{list.meta}</span>
            <span className="mt-[3px] block text-[13.5px] leading-[1.4]">{list.description}</span>
          </span>
        </div>)}
      </div>}

      {notice && <div role="status" className="fixed bottom-[calc(82px+env(safe-area-inset-bottom))] left-1/2 z-40 -translate-x-1/2 rounded-full bg-ink px-4 py-2 text-xs font-medium text-bg shadow-lg">{notice}</div>}
      {editOpen && <div className="fixed inset-0 z-[10000] flex items-end bg-black/45" onClick={() => setEditOpen(false)}>
        <form onSubmit={(event) => { event.preventDefault(); setEditOpen(false); showNotice("Profile updated"); }} onClick={(event) => event.stopPropagation()} className={`w-full bg-surface px-5 pb-[max(28px,env(safe-area-inset-bottom))] pt-3 text-ink ${ios ? "rounded-t-[16px]" : "rounded-t-[28px]"}`}>
          <span className="mx-auto mb-4 block h-[5px] w-9 rounded-full bg-rule" />
          <div className="mb-4 flex items-center justify-between"><button type="button" onClick={() => setEditOpen(false)} className="text-[15px] text-accent">Cancel</button><h2 className="font-serif text-[20px] font-semibold">Edit profile</h2><button type="submit" className="text-[15px] font-semibold text-accent">Save</button></div>
          <label className="mb-3 block text-xs font-semibold">Name<input value={displayName} onChange={(event) => setDisplayName(event.target.value)} className="mt-1.5 h-11 w-full rounded-xl border border-rule bg-bg px-3 text-sm outline-none" /></label>
          <label className="block text-xs font-semibold">Bio<textarea value={bio} onChange={(event) => setBio(event.target.value)} rows={4} className="mt-1.5 w-full resize-none rounded-xl border border-rule bg-bg px-3 py-2.5 text-sm leading-relaxed outline-none" /></label>
        </form>
      </div>}
    </Screen>
  );
}
