import { useEffect, useMemo, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import Avatar from "../../components/ui/Avatar";
import Icon from "../../components/ui/Icon";
import PageHeader from "../../components/Pageheader";
import PostCard from "../../components/PostCard";
import Screen from "../../components/Screen";
import { go } from "../../lib/nav";
import { useSavedPosts } from "../../lib/savedPosts";
import { posts } from "../../mocks/posts";
import { designAvatar, designPhoto } from "../../lib/designAssets";
import { getPlatform } from "../../lib/platform";
import { useTheme } from "../../theme/themeContext";

function PageFrame({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Screen ownHeader>
      <PageHeader title={title} />
      {children}
    </Screen>
  );
}

function useStoredSet(key: string, initial: string[] = []) {
  const [values, setValues] = useState<string[]>(() => {
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
      return Array.isArray(stored) ? stored.filter((item): item is string => typeof item === "string") : initial;
    } catch {
      return initial;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(values));
    } catch {
      // Keep preferences for the current session if storage is unavailable.
    }
  }, [key, values]);

  const toggle = (value: string) => setValues((current) =>
    current.includes(value) ? current.filter((item) => item !== value) : [...current, value],
  );

  return { values, toggle, setValues };
}

function EmptyState({ icon, title, detail, action }: { icon: string; title: string; detail: string; action?: ReactNode }) {
  return (
    <div className="mx-5 my-8 flex flex-col items-center rounded-2xl border border-rule bg-surface px-6 py-8 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-full bg-chip text-ink2"><Icon name={icon} size={24} /></span>
      <h2 className="mt-4 font-serif text-xl font-semibold">{title}</h2>
      <p className="mt-1 max-w-70 text-sm leading-relaxed text-ink2">{detail}</p>
      {action}
    </div>
  );
}

const PACK_FEED_DETAILS: Record<string, { by: string | null; kind: string; photo: string; description: string }> = {
  "Quiet Posters": { by: "@why.bsky.team", kind: "skyfeed.xyz", photo: "paper-bench", description: "Posts from people who write rarely and at length. No reposts, no quote dunks, nothing that has been boosted more than twice." },
  Discover: { by: "@bsky.app", kind: "discover.bsky.app", photo: "paper-discover", description: "The default algorithmic feed. Popular posts from across the network, tuned by what you have opened and replied to." },
  "Harbour Watch": { by: null, kind: "paper.social", photo: "paper-harbour", description: "My own feed: every filing, hearing and cost revision on the harbour redevelopment, plus the people who cover it." },
  "Expired Film": { by: "@della.paper", kind: "surf.social", photo: "paper-enlarger", description: "Rolls past their date, pushed and pulled. Proofs and contact sheets welcome, gear talk is not." },
  Discourse: { by: "@bossett.social", kind: "bossett.social", photo: "paper-discourse", description: "Whatever the network is arguing about today, ranked by how many people replied rather than how many liked." },
  "Fediverse Newswire": { by: "@wedistribute.org", kind: "surf.social", photo: "paper-newswire", description: "Reporting on Mastodon, Bluesky and the wider fediverse, from a newsroom that only covers the fediverse." },
  Mutuals: { by: "@skyfeed.xyz", kind: "skyfeed.xyz", photo: "paper-mutuals", description: "Only people who follow you back. Small, slow and quiet by design." },
};

function feedLikes(name: string) {
  let hash = 0;
  for (const character of name) hash = (hash * 31 + character.charCodeAt(0)) % 90000;
  return (400 + hash % 31000).toLocaleString("en-GB");
}

export function PacksPage() {
  const ios = getPlatform() === "ios";
  const packs = [
    { id: "harbour", name: "Harbour, in order", by: "Wayne Tsai", handle: "@waynetsai@thelongshore.org", pic: "harbour-pack", desc: "Everyone who has actually read the filings, plus the two feeds that carry the hearings. Start here if you moved to the town this year and cannot work out who is arguing with whom.", members: [["Wayne Tsai", "@waynetsai@thelongshore.org", "Covering the harbour redevelopment since the first consultation. Longshore Review. Filings, not vibes.", ["Follows you"]], ["Harbour Review", "@harbourreview.org", "Local paper, four staff, 111 years old. Council meetings, planning, tides.", ["Verified domain"]], ["Kent Shoreline", "@kentshoreline.org", "Coastal erosion monitoring across east Kent. Data, photographs, and the occasional strong opinion about groynes.", []], ["Sam Idris", "@sam.harbourreview.org", "Reporter at Harbour Review. Send me your council papers.", ["Follows you"]], ["Dana Ferreira", "@dana@writing.exposed", "Writes long about small places. Currently: what happens to a fishing fleet after the fleet goes.", []]], feeds: ["Harbour Watch", "Fediverse Newswire"] },
    { id: "film", name: "Film, developed at home", by: "Della Nwankwo", handle: "@della@photog.social", pic: "film-pack", desc: "Darkroom people who post process, not gear. Chemistry questions get answered here, usually within the hour, usually correctly.", members: [["Della Nwankwo", "@della@photog.social", "Expired stock, pushed two. I run the Expired Film feed. Ask me about Rodinal.", []], ["Priya Raman", "@priyaraman.photo", "Portraits on 120. Darkroom in a converted bathroom. Prints available, slowly.", ["Follows you"]], ["Mara Okonjo", "@mara.paper", "Coast, shingle, early light. Mostly Tri-X. Occasionally right about the tide times.", []], ["Theo Ruiz", "@theoruiz.dev", "Building a film scanner that does not cost four thousand pounds. Progress posts on Sundays.", []], ["Tomasz Reid", "@tomaszreid.bsky.social", "Half-frame, full grain. I develop in the kitchen and my flatmate has stopped complaining.", []]], feeds: ["Expired Film", "Quiet Posters"] },
    { id: "coast", name: "The coast at 5am", by: "Mara Okonjo", handle: "@mara.paper", pic: "coast-pack", desc: "Tide tables, shingle, and the people who are already out there when the light arrives. Quiet feed. Nobody here is trying to go viral.", members: [["Mara Okonjo", "@mara.paper", "Coast, shingle, early light. Mostly Tri-X. Occasionally right about the tide times.", []], ["Kent Shoreline", "@kentshoreline.org", "Coastal erosion monitoring across east Kent. Data, photographs, and strong opinions about groynes.", []], ["Leticia Gonzales", "@leticia.bsky.social", "Sea swimming all year. Water temperature posted daily whether you asked or not.", ["Follows you"]], ["Tomasz Reid", "@tomaszreid.bsky.social", "Half-frame, full grain. Out at Dungeness most Saturdays.", []]], feeds: ["Quiet Posters", "Mutuals"] },
    { id: "sport", name: "Sport, argued properly", by: "Rosa Beltr\u00e1n", handle: "@rosab@hoops.social", pic: "sport-pack", desc: "Long arguments about short games. Nobody here posts highlights without context, and the block list is maintained.", members: [["Rosa Beltr\u00e1n", "@rosab@hoops.social", "Basketball, mostly the boring parts. Box scores and rotations.", []], ["Kenji Alvarez", "@kenji.bsky.social", "I watch every game so you do not have to, then complain about it at length.", ["Follows you"]], ["Ruthie Dunlap", "@ruthie@slam.social", "Women\u2019s game first. Newsletter on Thursdays.", []], ["DeShawn Carter", "@deshawn.bsky.social", "Coaching youth ball. Tactics threads, no hot takes.", []]], feeds: ["Discourse", "Discover"] },
  ] as const;
  const { values: followedPeople, toggle: togglePerson } = useStoredSet("paper-pack-followed-people");
  const { values: followedFeeds, toggle: toggleFeed } = useStoredSet("paper-followed-feeds");
  const { values: followedPacks, toggle: togglePack } = useStoredSet("paper-followed-packs");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<"People" | "Feeds" | "Posts">("People");
  const [query, setQuery] = useState("");
  const selected = packs.find((pack) => pack.id === selectedId);
  const matches = packs.filter((pack) => `${pack.name} ${pack.desc} ${pack.by} ${pack.members.map((member) => `${member[0]} ${member[1]}`).join(" ")}`.toLowerCase().includes(query.trim().toLowerCase()));
  const followAll = (pack: (typeof packs)[number]) => {
    const allFollowed = pack.members.every((member) => followedPeople.includes(member[1]));
    pack.members.forEach((member) => {
      if (allFollowed === followedPeople.includes(member[1])) togglePerson(member[1]);
    });
  };

  if (selected) {
    const allFollowing = selected.members.every((member) => followedPeople.includes(member[1]));
    const packPosts = posts.filter((post) => selected.members.some(([name, handle]) => post.author.name === name || post.author.handle === handle)).slice(0, 4);
    return (
      <Screen ownHeader>
        <header className="sticky top-0 z-20 bg-bg px-3.5 pb-2.5">
          <div aria-hidden="true" className={ios ? "h-12.5" : "h-8.5"} />
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setSelectedId(null)} aria-label="Back to starter packs" className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-rule bg-transparent"><Icon name="arrow-left" size={16} /></button>
            <span className="min-w-0 flex-1" />
            <button type="button" onClick={() => followAll(selected)} className={`rounded-full border px-3.25 py-1.5 text-[12px] font-semibold ${allFollowing ? "border-rule bg-transparent text-ink2" : "border-accent bg-accent text-white"}`}>{allFollowing ? "Following all" : "Follow all"}</button>
            <button type="button" aria-label="More pack options" className="grid h-9 w-9 place-items-center rounded-full bg-chip"><Icon name="dots-three" size={17} /></button>
          </div>
        </header>
        <div className="px-5 pb-4 pt-1.5">
          <div className="flex items-end gap-3.5">
            <div className="h-16 w-16 shrink-0 rounded-[15px] border border-rule bg-cover bg-center shadow-lg" style={{ backgroundImage: `url("${designPhoto(selected.pic, 220)}")` }} />
            <div className="min-w-0 flex-1 pb-0.5"><h1 className="font-serif text-[26px] font-bold leading-[1.1] tracking-[-0.022em]">{selected.name}</h1><p className="mt-1.25 font-mono text-[11px] uppercase tracking-[0.041em] text-ink2">Starter pack by {selected.handle}</p></div>
          </div>
          <p className="mt-3.25 text-[13.5px] leading-normal text-ink/90">{selected.desc}</p>
        </div>
        <div role="tablist" aria-label="Starter pack contents" className="flex gap-2 border-b border-rule px-5">{(["People", "Feeds", "Posts"] as const).map((item) => <button key={item} type="button" role="tab" aria-selected={tab === item} onClick={() => setTab(item)} className={`flex-1 border-b-2 py-2.75 font-mono text-[11px] uppercase tracking-[0.045em] ${tab === item ? "border-ink font-semibold text-ink" : "border-transparent font-medium text-ink2"}`}>{item}</button>)}</div>
        {tab === "People" ? (
          <div className="flex flex-col gap-px border-b border-rule bg-rule">{selected.members.map(([name, handle, bio, badges]) => {
            const following = followedPeople.includes(handle);
            return <article key={handle} className="border-b border-hair bg-surface px-5 py-3.5"><div className="flex items-start gap-3"><Avatar name={name} src={designAvatar(handle)} size={42} /><div className="min-w-0 flex-1"><div className="flex items-start gap-3"><div className="min-w-0 flex-1"><h2 className="truncate text-[14.5px] font-semibold tracking-[-0.01em]">{name}</h2><p className="mt-0.5 truncate font-mono text-[11px] text-ink2">{handle}</p></div><button type="button" aria-pressed={following} onClick={() => togglePerson(handle)} className={`shrink-0 rounded-full border px-3.25 py-1.5 text-[12px] font-semibold ${following ? "border-rule bg-transparent text-ink2" : "border-accent bg-accent text-white"}`}>{following ? "Following" : "Follow"}</button></div>{badges.length > 0 && <div className="ml-0 mt-2.25 flex flex-wrap gap-1.5">{badges.map((badge) => <span key={badge} className="rounded-[5px] bg-chip px-1.75 py-0.75 font-mono text-[11px] font-semibold uppercase tracking-[0.036em] text-ink2">{badge}</span>)}</div>}<p className="mt-2 text-[13px] leading-normal text-ink/85">{bio}</p></div></div></article>;
          })}</div>
        ) : (
          tab === "Feeds" ? <div className="flex flex-col">
          {selected.feeds.map((feed) => {
            const following = followedFeeds.includes(feed);
            const details = PACK_FEED_DETAILS[feed];
            const likes = feedLikes(feed);
            const description = details.description;
            return <article key={feed} className="border-b border-hair bg-surface px-5 py-3.5"><div className="flex items-start gap-3"><span className="h-10.5 w-10.5 flex-none rounded-[11px] border border-rule bg-cover bg-center" style={{ backgroundImage: `url("${designPhoto(details.photo, 140)}")` }} /><div className="min-w-0 flex-1"><div className="flex items-start gap-3"><div className="min-w-0 flex-1"><h2 className="text-[14.5px] font-semibold tracking-[-0.01em]">{feed}</h2><p className="mt-0.5 font-mono text-[11px] text-ink2">Feed by {details.by ?? "you"}</p></div><button type="button" onClick={() => toggleFeed(feed)} className={`shrink-0 rounded-full border px-3.25 py-1.5 text-[12px] font-semibold ${following ? "border-rule bg-transparent text-ink2" : "border-ink bg-ink text-bg"}`}>{following ? "Unpin feed" : "Pin feed"}</button></div><p className="mt-2 text-[13px] leading-normal text-ink/85">{description}</p><p className="mt-1.75 font-mono text-[11px] uppercase tracking-[0.041em] text-ink2">{details.kind} · liked by {likes} people</p></div></div></article>;
          })}
          </div> : packPosts.length ? <div className="flex flex-col gap-px border-y border-rule bg-rule">{packPosts.map((post) => <PostCard key={post.id} post={post} onOpen={() => go(`/post/${post.id}/`)} />)}</div> : <EmptyState icon="chat-teardrop-text" title="No posts in this pack" detail="Posts from people in this pack will appear here." />
        )}
        <div className="px-5 pb-8 pt-4.5 font-mono text-[11px] uppercase tracking-[0.045em] text-ink2">{selected.members.length} accounts · {selected.feeds.length} feeds · updated 2 days ago</div>
      </Screen>
    );
  }

  return (
    <Screen ownHeader>
      <header className="sticky top-0 z-20 bg-bg px-3.5 pb-2.5">
        <div aria-hidden="true" className={ios ? "h-12.5" : "h-8.5"} />
        <div className="flex items-center gap-3"><button type="button" onClick={() => go("/")} aria-label="Back" className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-rule bg-transparent"><Icon name="arrow-left" size={16} /></button><h2 className="text-[15px] font-bold tracking-[-0.01em]">Starter packs</h2></div>
      </header>
      <div className="border-b border-rule px-5 pb-4 pt-0.5">
        <h1 className="font-serif text-[31px] font-semibold leading-tight tracking-tight">Starter packs</h1>
        <p className="mt-2 text-[13.5px] leading-relaxed">A pack is a list someone keeps by hand: the accounts and feeds they would hand a newcomer. Follow the whole thing, or open it and take what you want.</p>
        <label className="mt-3.5 flex h-9.5 items-center gap-2 rounded-full bg-chip px-3.25 text-ink2"><Icon name="magnifying-glass" size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search packs by topic or person" className="min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-ink2" /></label>
      </div>
      <div>
        {matches.map((pack) => {
          const allFollowing = followedPacks.includes(pack.id);
          return <article key={pack.id} onClick={() => { setSelectedId(pack.id); setTab("People"); }} className="cursor-pointer border-b border-rule px-5 py-4">
            <div className="flex items-start gap-3.25">
              <span className="h-13 w-13 flex-none rounded-[13px] border border-rule bg-cover bg-center" style={{ backgroundImage: `url("${designPhoto(pack.pic, 180)}")` }} />
              <span className="min-w-0 flex-1"><span className="block font-serif text-[20px] font-semibold leading-[1.15] tracking-[-0.018em]">{pack.name}</span><span className="mt-1 block font-mono text-[11px] uppercase tracking-[0.041em] text-ink2">Starter pack by {pack.by}</span></span>
            </div>
            <p className="mt-2.5 text-[13.5px] leading-normal text-ink/90">{pack.desc}</p>
            <div className="mt-3.25 flex items-center gap-2.75">
              <span className="flex flex-row-reverse pl-2.25">{pack.members.slice(0, 4).map(([name, handle]) => <span key={handle} className="-ml-2.25 grid h-6 w-6 place-items-center overflow-hidden rounded-full border-2 border-bg"><Avatar name={name} src={designAvatar(handle)} size={24}/></span>)}</span>
              <span className="min-w-0 flex-1 truncate text-[12px] text-ink2">{pack.members.length} accounts · {pack.feeds.length} feeds</span>
              <button type="button" onClick={(event) => { event.stopPropagation(); togglePack(pack.id); }} className={`shrink-0 rounded-full border px-3.5 py-1.75 text-[12.5px] font-semibold tracking-[-0.005em] ${allFollowing ? "border-rule bg-transparent text-ink2" : "border-accent bg-accent text-white"}`}>{allFollowing ? "Following" : "Follow all"}</button>
            </div>
          </article>;
        })}
        {matches.length === 0 && <p className="bg-surface px-5 py-8 text-center text-sm text-ink2">No starter packs match that search.</p>}
      </div>
    </Screen>
  );
}

export function LabelersPage() {
  const ios = getPlatform() === "ios";
  const labelers = [
    { id: "paper", name: "Paper Moderation", handle: "@mod.paper.social", builtin: true, labels: ["spam", "impersonation", "graphic-media", "rude"] },
    { id: "blacksky", name: "Blacksky Moderation", handle: "@blacksky.app", builtin: false, labels: ["rude", "impersonation"] },
    { id: "artwatch", name: "Art Watch", handle: "@artwatch.bsky.social", builtin: false, labels: ["ai-generated", "spoiler"] },
  ] as const;
  const labelDefinitions = {
    spam: { name: "Spam", description: "Unsolicited posts sent in bulk.", default: "hide" },
    impersonation: { name: "Impersonation", description: "An account presenting itself as someone it is not.", default: "warn" },
    "graphic-media": { name: "Graphic media", description: "Violent or bloody imagery.", default: "warn", adult: true },
    rude: { name: "Rude", description: "Posts written to provoke or demean rather than argue.", default: "warn" },
    "ai-generated": { name: "AI-generated", description: "Images or audio produced by a generative model.", default: "warn" },
    spoiler: { name: "Spoiler", description: "Plot details for something released in the last month.", default: "warn" },
  } as const;
  const { values: subscribed, toggle: toggleSubscription } = useStoredSet("paper-subscribed-labelers", ["blacksky", "artwatch"]);
  const [selectedId, setSelectedId] = useState<(typeof labelers)[number]["id"] | null>(null);
  const [preferences, setPreferences] = useState<Record<string, "ignore" | "warn" | "hide">>(() => {
    try {
      const stored: unknown = JSON.parse(localStorage.getItem("paper-label-preferences") ?? "{}");
      return stored && typeof stored === "object" ? stored as Record<string, "ignore" | "warn" | "hide"> : {};
    } catch {
      return {};
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem("paper-label-preferences", JSON.stringify(preferences));
    } catch {
      // Keep label preferences for this session when storage is unavailable.
    }
  }, [preferences]);

  const selected = labelers.find((item) => item.id === selectedId);
  const settingFor = (id: string) => id === "graphic-media" ? "hide" : preferences[id] ?? labelDefinitions[id as keyof typeof labelDefinitions].default;

  return (
    <Screen ownHeader>
      <div aria-hidden="true" className={ios ? "h-12.5" : "h-8.5"} />
      <header className="border-b border-rule bg-surface px-4.5 pb-3.25 pt-1.5">
        <div className="relative flex h-8 items-center">
          <button type="button" onClick={() => go("/")} aria-label="Back" className="grid h-8 w-8 place-items-center rounded-full border border-rule bg-transparent"><Icon name="arrow-left" size={14} /></button>
          <h1 className="pointer-events-none absolute inset-x-12 text-center font-serif text-[23px] font-semibold tracking-[-0.02em]">Labelers.</h1>
        </div>
      </header>
      <p className="px-5 pb-3.5 pt-3.75 text-[12.5px] leading-normal text-ink2">Labelers annotate posts and accounts. You choose which ones apply to your feed, and what each of their labels does. Who you subscribe to stays private.</p>
      <div className="border-y border-rule bg-surface">
        {labelers.map((item) => {
          const active = item.builtin || subscribed.includes(item.id);
          const status = item.builtin ? "Always on" : active ? "Subscribed" : "Off";
          return <button key={item.id} type="button" onClick={() => setSelectedId(item.id)} className="flex w-full items-center gap-3.25 border-t border-hair px-5 py-3.5 text-left first:border-t-0">
            <span className="h-8.5 w-8.5 shrink-0 overflow-hidden rounded-[10px] border border-rule"><img src={designAvatar(item.handle)} alt="" width={34} height={34} className="h-full w-full object-cover" /></span>
            <span className="min-w-0 flex-1"><span className="block truncate text-[14.5px] font-medium">{item.name}</span><span className="mt-0.5 block truncate font-mono text-[11px] text-ink2">{item.handle} · {item.labels.length} labels</span></span>
            <span className={`shrink-0 font-mono text-[11px] uppercase tracking-[0.027em] ${active && !item.builtin ? "text-accent" : "text-ink2"}`}>{status}</span>
            <Icon name="arrow-right" size={13} className="shrink-0 text-ink2" />
          </button>;
        })}
      </div>
      <p className="px-5 pb-10 pt-3.5 text-[11.5px] leading-normal text-ink2">Labeler slots: 3 of 20 used. Subscribing adds their labels to what you already see from Paper Moderation.</p>

      {selected && <div className="fixed inset-0 z-10000 flex items-end justify-center bg-black/45 p-3.5 backdrop-blur-[3px]" onClick={() => setSelectedId(null)}>
        <section role="dialog" aria-modal="true" aria-label={`${selected.name} details`} onClick={(event) => event.stopPropagation()} className="max-h-[88dvh] w-full max-w-md overflow-hidden rounded-[28px] border border-rule bg-surface shadow-2xl">
          <div className="px-4.5 pb-1 pt-3.5 font-mono text-[11px] uppercase tracking-[0.045em] text-ink2">Labeler</div>
          <div className="flex items-center gap-3 px-4.5 pb-3">
            <div className="min-w-0 flex-1"><h2 className="text-[15px] font-semibold tracking-[-0.01em]">{selected.name}</h2><p className="mt-0.75 font-mono text-[11px] tracking-[0.023em] text-ink2">{selected.handle}</p></div>
            {!selected.builtin && <button type="button" onClick={() => toggleSubscription(selected.id)} className={`rounded-full border px-3.5 py-1.75 font-mono text-[11px] font-semibold uppercase tracking-[0.036em] ${subscribed.includes(selected.id) ? "border-rule bg-transparent text-ink2" : "border-accent bg-accent text-white"}`}>{subscribed.includes(selected.id) ? "Subscribed" : "Subscribe"}</button>}
          </div>
          {selected.builtin && <p className="px-4.5 pb-3 text-[11.5px] leading-normal text-ink2">Built in. This one cannot be switched off.</p>}
          <div className="border-t border-hair px-4.5 pb-0.75 pt-2.75 font-mono text-[11px] uppercase tracking-[0.045em] text-ink2">Labels it applies</div>
          <div className="max-h-[min(44vh,290px)] overflow-y-auto">
            {selected.labels.map((id) => {
              const definition = labelDefinitions[id];
              const locked = "adult" in definition && definition.adult;
              const value = settingFor(id);
              return <article key={id} className="border-t border-hair px-4.5 py-3">
                <div className="flex items-center gap-3.5">
                  <div className="min-w-0 flex-1"><h3 className="text-[13.5px] font-semibold">{definition.name}</h3><p className="mt-0.75 text-[11px] leading-[1.45] text-ink2">{definition.description}</p></div>
                  <div className="flex shrink-0 rounded-[10px] bg-chip p-0.75">{([ ["ignore", "Off"], ["warn", "Warn"], ["hide", "Hide"] ] as const).map(([option, label]) => <button key={option} type="button" disabled={locked} aria-pressed={value === option} onClick={() => setPreferences((current) => ({ ...current, [id]: option }))} className={`rounded-lg px-2.25 py-1.5 font-mono text-[10px] uppercase tracking-[0.036em] disabled:opacity-40 ${value === option ? "bg-surface text-ink shadow-sm" : "text-ink2"}`}>{label}</button>)}</div>
                </div>
                {locked && <p className="mt-1.75 font-mono text-[11px] uppercase tracking-[0.041em] text-ink2">Needs adult content on</p>}
              </article>;
            })}
          </div>
          <div className="h-[max(env(safe-area-inset-bottom),12px)]" />
        </section>
      </div>}
    </Screen>
  );
}

export function SavedPage() {
  const { savedIds } = useSavedPosts();
  const savedPosts = useMemo(() => savedIds.map((id) => posts.find((post) => post.id === id)).filter((post) => post !== undefined), [savedIds]);

  return (
    <PageFrame title="Saved">
      <div className="px-5 pb-3 pt-5">
        <h1 className="font-serif text-2xl font-semibold">Saved posts</h1>
        <p className="mt-1 text-sm text-ink2">Only you can see the posts you save.</p>
      </div>
      {savedPosts.length ? (
        <div className="flex flex-col gap-px border-y border-rule bg-rule">
          {savedPosts.map((post) => <PostCard key={post.id} post={post} onOpen={() => go(`/post/${post.id}/`)} />)}
        </div>
      ) : (
        <EmptyState icon="bookmark-simple" title="Nothing saved yet" detail="Tap the bookmark on a post to keep it here for later." />
      )}
    </PageFrame>
  );
}

type UserList = { id: string; name: string; description: string; members: string[] };
const DEFAULT_LISTS: UserList[] = [
  { id: "list-coast", name: "Coast watchers", description: "People sharing field notes and photos from the shoreline.", members: ["Wayne Tsai", "Omar Saleh", "Priya Raman"] },
  { id: "list-film", name: "Film and darkrooms", description: "Developers, collectors, and photographers talking analogue.", members: ["Mio Takeda", "Kat Feld", "Jules Mbeki"] },
];

function readLists(): UserList[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem("paper-lists") ?? "null");
    if (Array.isArray(value)) return value.filter((item): item is UserList => item && typeof item.id === "string" && typeof item.name === "string" && Array.isArray(item.members));
  } catch { /* use the sample lists */ }
  return DEFAULT_LISTS;
}

export function ListsPage() {
  const [lists, setLists] = useState<UserList[]>(readLists);
  const [creating, setCreating] = useState(false);
  const [selectedListId, setSelectedListId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  useEffect(() => {
    try { localStorage.setItem("paper-lists", JSON.stringify(lists)); } catch { /* session remains usable */ }
  }, [lists]);

  const createList = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) return;
    setLists((current) => [{ id: `list-${Date.now()}`, name: cleanName, description: description.trim() || "A list you created.", members: [] }, ...current]);
    setName("");
    setDescription("");
    setCreating(false);
  };

  const selectedList = lists.find((list) => list.id === selectedListId);
  if (selectedList) {
    const suggestedPeople = [...new Map(posts.map((post) => [post.author.name, post.author])).values()];
    const listPosts = posts.filter((post) => selectedList.members.includes(post.author.name));
    const updateMembers = (person: string) => setLists((current) => current.map((list) => list.id !== selectedList.id ? list : {
      ...list,
      members: list.members.includes(person) ? list.members.filter((member) => member !== person) : [...list.members, person],
    }));

    return (
      <PageFrame title={selectedList.name}>
        <div className="px-5 pb-4 pt-5">
          <button type="button" onClick={() => setSelectedListId(null)} className="mb-4 flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-ink2"><Icon name="arrow-left" size={15} />All lists</button>
          <h1 className="font-serif text-2xl font-semibold">{selectedList.name}</h1>
          <p className="mt-1 text-sm text-ink2">{selectedList.description}</p>
          <p className="mt-2 font-mono text-[10px] uppercase tracking-wider text-ink2">{selectedList.members.length} members · {listPosts.length} posts</p>
        </div>
        <section className="border-y border-rule bg-surface px-5 py-4">
          <h2 className="font-mono text-[11px] uppercase tracking-wider text-ink2">Add people</h2>
          <div className="mt-3 flex flex-col gap-1">
            {suggestedPeople.map((person) => {
              const included = selectedList.members.includes(person.name);
              return <div key={person.name} className="flex items-center gap-2 py-1.5"><Avatar name={person.name} src={person.avatar} size={32} /><span className="min-w-0 flex-1 truncate text-sm font-medium">{person.name}</span><button type="button" onClick={() => updateMembers(person.name)} className="rounded-full border border-rule px-3 py-1 text-xs font-semibold">{included ? "Remove" : "Add"}</button></div>;
            })}
          </div>
        </section>
        <div className="mt-4">
          <h2 className="px-5 pb-2 font-mono text-[11px] uppercase tracking-wider text-ink2">List feed</h2>
          {listPosts.length ? <div className="flex flex-col gap-px border-y border-rule bg-rule">{listPosts.map((post) => <PostCard key={post.id} post={post} onOpen={() => go(`/post/${post.id}/`)} />)}</div> : <EmptyState icon="chat-teardrop-text" title="No posts in this list" detail="Add people above and their posts will show up here." />}
        </div>
      </PageFrame>
    );
  }

  return (
    <PageFrame title="Lists">
      <div className="flex items-start justify-between gap-3 px-5 pb-4 pt-5">
        <div><h1 className="font-serif text-2xl font-semibold">Your lists</h1><p className="mt-1 text-sm text-ink2">Group accounts and keep their posts close.</p></div>
        <button type="button" onClick={() => setCreating((open) => !open)} aria-expanded={creating} className="flex shrink-0 items-center gap-1.5 rounded-full bg-ink px-3 py-2 text-xs font-semibold text-bg"><Icon name={creating ? "x" : "plus"} size={16} />{creating ? "Cancel" : "New list"}</button>
      </div>
      {creating && (
        <form onSubmit={createList} className="mx-5 mb-4 rounded-2xl border border-rule bg-surface p-4">
          <label className="block text-xs font-semibold">List name<input autoFocus value={name} onChange={(event) => setName(event.target.value)} maxLength={40} required placeholder="e.g. Local photographers" className="mt-1.5 w-full rounded-xl border border-rule bg-bg px-3 py-2.5 text-sm outline-none" /></label>
          <label className="mt-3 block text-xs font-semibold">Description <span className="font-normal text-ink2">(optional)</span><textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={120} rows={2} placeholder="What is this list for?" className="mt-1.5 w-full resize-none rounded-xl border border-rule bg-bg px-3 py-2.5 text-sm outline-none" /></label>
          <button type="submit" className="mt-3 rounded-full bg-ink px-4 py-2 text-sm font-semibold text-bg">Create list</button>
        </form>
      )}
      {lists.length ? (
        <div className="flex flex-col gap-px border-y border-rule bg-rule">
          {lists.map((list) => (
            <article key={list.id} className="bg-surface px-5 py-4">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-chip text-ink2"><Icon name="list-bullets" size={21} /></span>
                <div className="min-w-0 flex-1"><h2 className="font-semibold">{list.name}</h2><p className="font-mono text-[10px] text-ink2">{list.members.length} members</p></div>
              {!list.id.startsWith("list-") || list.id === "list-coast" || list.id === "list-film" ? null : <button type="button" aria-label={`Delete ${list.name}`} onClick={() => setLists((current) => current.filter((item) => item.id !== list.id))} className="grid h-9 w-9 place-items-center rounded-full text-ink2"><Icon name="trash" size={18} /></button>}
              </div>
              <p className="mt-3 text-sm text-ink2">{list.description}</p>
              {list.members.length > 0 && <div className="mt-3 flex items-center gap-2">{list.members.slice(0, 3).map((member) => <Avatar key={member} name={member} size={27} />)}<span className="text-xs text-ink2">{list.members.join(" · ")}</span></div>}
              <button type="button" onClick={() => setSelectedListId(list.id)} className="mt-3 font-mono text-[10px] uppercase tracking-wider text-accent">Open list <span aria-hidden="true">â†’</span></button>
            </article>
          ))}
        </div>
      ) : <EmptyState icon="list-bullets" title="No lists yet" detail="Create a list to organize the accounts you follow." />}
    </PageFrame>
  );
}

export function SettingsPage() {
  const { pick, setPick } = useTheme();
  const { values: enabled, toggle, setValues } = useStoredSet("paper-settings-toggles", ["show-notes", "alt-profile", "story-home", "story-feeds", "autoplay-video", "clip-pip", "alerts-opt-in", "alt-nag", "thread-summaries"]);
  const [alertAudience, setAlertAudience] = useState(() => localStorage.getItem("paper-alert-audience") ?? "anyone");
  const [accent, setAccent] = useState(() => localStorage.getItem("paper-setting-accent") ?? "#6364ff");
  const [font, setFont] = useState(() => localStorage.getItem("paper-interface-font") ?? "system");

  useEffect(() => {
    document.documentElement.dataset.interfaceFont = font;
  }, [font]);

  useEffect(() => {
    if (localStorage.getItem("paper-settings-v2-migrated") === "yes") return;
    const defaults = ["show-notes", "alt-profile", "story-home", "story-feeds", "autoplay-video", "clip-pip", "alerts-opt-in", "alt-nag", "thread-summaries"];
    setValues((current) => [...new Set([...current, ...defaults])]);
    localStorage.setItem("paper-settings-v2-migrated", "yes");
  }, [setValues]);

  const sections = [
    { title: "Stories", rows: [
      { id: "story-home", title: "Story previews on Home", detail: "A row of the five people you read most, with a ring when they post." },
      { id: "story-feeds", title: "Feed previews", detail: "Auto-playing synopsis and trending posts for each feed you follow." },
    ] },
    { title: "Posts", rows: [
      { id: "autoplay-video", title: "Autoplay video", detail: "Plays muted inline as you scroll. Off shows a play button and waits for you." },
      { id: "clip-pip", title: "Keep clips playing", detail: "Leaving Clips while a video is playing moves it into the floating player instead of stopping it." },
    ] },
    { title: "Warnings & media", rows: [
      { id: "expand-cw", title: "Expand content warnings by default", detail: "Post bodies open on arrival. The caution chip stays." },
      { id: "reveal-media", title: "Reveal sensitive media by default", detail: "Skips the veil on other people’s photos, GIFs and video." },
      { id: "reveal-spoilers", title: "Reveal hidden text automatically", detail: "Inline spoilers arrive open. Whole-post warnings are unaffected." },
      { id: "alt-always", title: "Always show alt text", detail: "Descriptions print under every photo instead of sitting behind the ALT badge." },
      { id: "alt-nag", title: "Warn me if I post without alt text", detail: "The composer asks once before an undescribed image goes out." },
    ] },
    { title: "Reading", rows: [
      { id: "thread-summaries", title: "Thread summaries", detail: "A written synopsis of the argument above long threads." },
      { id: "reader-links", title: "Open links in reader", detail: "Open shared articles in Paper’s reading view." },
    ] },
  ] as const;
  const swatchOptions = [["#9a4a2c", "Rust"], ["#2f5d50", "Pine"], ["#3d4a7a", "Indigo"], ["#727c83", "Wolf grey"], ["#6364ff", "Mastodon purple"], ["#57f287", "Discord green"], ["#1da1f2", "Twitter blue"]] as const;
  const themeOptions = [{ id: "light", title: "Light" }, { id: "dark", title: "Dark" }] as const;
  const segmented = (options: readonly { id: string; title: string }[], selected: string, onSelect: (id: string) => void, label: string) => (
    <div role="radiogroup" aria-label={label} className="mt-3 flex w-fit max-w-full flex-wrap gap-0.5 rounded-[10px] bg-chip p-0.75">
      {options.map((option) => <button key={option.id} type="button" role="radio" aria-checked={selected === option.id} onClick={() => onSelect(option.id)} className={`rounded-lg px-3 py-1.5 font-mono text-[10px] uppercase tracking-wide transition-colors ${selected === option.id ? "bg-surface text-ink shadow-sm" : "text-ink2"}`}>{option.title}</button>)}
    </div>
  );
  const settingRow = (id: string, title: string, detail: string) => {
    const checked = enabled.includes(id);
    return <button key={id} type="button" role="switch" aria-checked={checked} onClick={() => toggle(id)} className="flex w-full items-center gap-4 border-b border-hair px-5 py-3.5 text-left last:border-0">
      <span className="min-w-0 flex-1"><span className="block text-[14.5px] font-medium">{title}</span>{detail && <span className="mt-1 block text-[11.5px] leading-relaxed text-ink2">{detail}</span>}</span>
      <span className={`flex h-6.5 w-11 shrink-0 items-center rounded-full p-0.75 transition-colors ${checked ? "justify-end bg-accent" : "justify-start bg-rule"}`}><span className="h-5 w-5 rounded-full bg-white shadow-sm" /></span>
    </button>;
  };
  const sectionLabel = (title: string) => <h2 className="px-5 pb-2 font-mono text-[11px] uppercase tracking-[0.08em] text-ink2">{title}</h2>;
  const sectionBox = (title: string, children: ReactNode) => <section className="mt-4.5" key={title}>{sectionLabel(title)}<div className="border-y border-rule bg-surface">{children}</div></section>;
  const selectAccent = (value: string) => {
    setAccent(value);
    try { localStorage.setItem("paper-setting-accent", value); } catch { /* session remains usable */ }
    document.documentElement.style.setProperty("--accent", value);
  };
  const saveChoice = (key: string, value: string, setter: (value: string) => void) => {
    setter(value);
    try { localStorage.setItem(key, value); } catch { /* session remains usable */ }
  };

  return (
    <PageFrame title="Settings">
      <div className="px-5 pb-4 pt-2"><h1 className="font-serif text-[31px] font-semibold leading-tight tracking-tight">Settings</h1><p className="mt-2 text-[13.5px] leading-relaxed text-ink2">Make Paper work the way you like.</p></div>

      {sectionBox("Appearance", <>
        <div className="border-b border-hair px-5 py-3.5"><p className="text-sm font-medium">Theme</p><p className="mt-1 text-[11.5px] leading-relaxed text-ink2">Paper white or ink dark</p>{segmented(themeOptions, pick, (value) => setPick(value as typeof pick), "Appearance theme")}</div>
        <div className="border-b border-hair px-5 py-3.5"><p className="text-sm font-medium">Accent</p><p className="mt-1 text-[11.5px] leading-relaxed text-ink2">Used for active tabs, rings and primary actions.</p><div className="mt-3 flex flex-wrap gap-3.25">{swatchOptions.map(([value, label]) => <button key={value} type="button" aria-label={label} aria-pressed={accent === value} onClick={() => selectAccent(value)} className="grid h-7 w-7 place-items-center rounded-full text-white" style={{ background: value, boxShadow: accent === value ? `0 0 0 2px var(--surface), 0 0 0 3.5px ${value}` : undefined }}>{accent === value && <Icon name="check" size={13} />}</button>)}</div></div>
        <div className="border-b border-hair px-5 py-3.5"><p className="text-sm font-medium">Interface typeface</p><p className="mt-1 text-[11.5px] leading-relaxed text-ink2">Headlines stay Newsreader. This sets the chrome and post text.</p><div className="mt-3 grid grid-cols-2 gap-2">{[["system", "System", "Device default"], ["inter", "Inter", "Neutral sans"], ["hanken", "Hanken Grotesk", "Friendly, open"], ["instrument", "Instrument Sans", "Editorial" ]].map(([id, title, note]) => <button key={id} type="button" aria-pressed={font === id} onClick={() => saveChoice("paper-interface-font", id, setFont)} className={`flex flex-col rounded-[11px] border px-3 py-2 text-left ${font === id ? "border-accent bg-accent/10 text-accent" : "border-rule text-ink"}`}><span className="text-[13.5px] font-semibold">{title}</span><span className="text-[10px] text-ink2">{note}</span></button>)}</div></div>
        {settingRow("hide-tab-bar", "Hide the tab bar while reading", "The bar slides away as you scroll down and returns on the way up.")}
        {settingRow("show-notes", "Show notes on profiles", "Your private notes sit under the bio. Off keeps them in the menu as View Note.")}
        {settingRow("alt-profile", "Alt text on avatars and banners", "Adds an ALT badge to profile photos and banners. Tap it to read the description.")}
      </>)}

      {sectionBox("Moderation", <button type="button" onClick={() => go("/labelers/")} className="flex w-full items-center gap-4 px-5 py-3.5 text-left"><span className="min-w-0 flex-1"><span className="block text-[14.5px] font-medium">Moderation and labelers</span><span className="mt-1 block text-[11.5px] leading-relaxed text-ink2">Review content labelers and their moderation preferences.</span></span><span className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-wide text-ink2">Open <Icon name="arrow-right" size={14} /></span></button>)}

      {sections.slice(0, 2).map((section) => sectionBox(section.title, section.rows.map((row) => settingRow(row.id, row.title, row.detail))))}

      {sectionBox("Activity alerts", <>
        {settingRow("alerts-opt-in", "Let others get alerts about me", "People can switch on a bell for your posts and replies. Off hides the bell on your profile.")}
        <div className="border-b border-hair px-5 py-3.5"><p className="text-[14.5px] font-medium">Who can</p>{!enabled.includes("alerts-opt-in") && <p className="mt-1 text-[11.5px] text-ink2">Nobody, while alerts about you are off.</p>}{segmented([{ id: "anyone", title: "Anyone" }, { id: "follows", title: "People you follow" }], alertAudience, (value) => saveChoice("paper-alert-audience", value, setAlertAudience), "Who can get alerts")}</div>
      </>)}

      {sectionBox("Accounts you get alerts from", <>
        {[["alert-ines", "Ines Whitlock", "@ines@photog.social"], ["alert-wayne", "Wayne Tsai", "@wayne"], ["alert-priya", "Priya Raman", "@priya"]].map(([id, name, handle]) => settingRow(id, name, handle))}
      </>)}

      {sections.slice(2).map((section) => sectionBox(section.title, section.rows.map((row) => settingRow(row.id, row.title, row.detail))))}
      <div className="px-5 pb-9 pt-6 font-mono text-[11px] tracking-wide text-ink2">Paper · built on ATProto</div>
    </PageFrame>
  );
}
