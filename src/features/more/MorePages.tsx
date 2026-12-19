import { useEffect, useMemo, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import Avatar from "../../components/ui/Avatar";
import Icon from "../../components/ui/Icon";
import PageHeader from "../../components/Pageheader";
import PostCard from "../../components/PostCard";
import Screen from "../../components/Screen";
import { useBackLayer } from "../../lib/backButton";
import { go, goBack } from "../../lib/nav";
import { useSavedPosts } from "../../lib/savedPosts";
import { posts } from "../../mocks/posts";
import { designAvatar, designFavicon, designPhoto } from "../../lib/designAssets";
import { getPlatform } from "../../lib/platform";
import { useTheme } from "../../theme/themeContext";
import { getLivePulseHiddenSources, getLivePulseSources, subscribeLivePulse, toggleLivePulseSource, toggleLivePulseSourceVisibility } from "../../lib/livePulse";
import { notifySettingsChanged, useStoredSetting } from "../../lib/settings";

function PageFrame({ title, children, onBack }: { title: string; children: ReactNode; onBack?: () => void }) {
  return (
    <Screen ownHeader>
      {onBack ? <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-hair bg-bg/90 px-4 pb-2.5 pt-[calc(env(safe-area-inset-top)+12px)] backdrop-blur"><button type="button" aria-label="Back to connections" onClick={onBack} className="grid h-8.5 w-8.5 place-items-center rounded-full bg-chip"><Icon name="arrow-left" size={18}/></button><span className="font-mono text-[11px] uppercase tracking-wider text-ink2">{title}</span></header> : <PageHeader title={title} />}
      {children}
    </Screen>
  );
}

function SettingsOverlay({ title, onBack, children, titleSize = 23 }: { title: string; onBack: () => void; children: ReactNode; titleSize?: 21 | 23 }) {
  const ios = getPlatform() === "ios";
  return (
    <>
      <div aria-hidden="true" className="shrink-0" style={{ height: ios ? 50 : 34 }} />
      <header className="relative flex shrink-0 items-center gap-3 border-b border-rule bg-surface px-[18px] pb-[13px] pt-[6px]">
        <button type="button" aria-label="Back" onClick={onBack} className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-rule bg-transparent">
          <Icon name="arrow-left" size={14} />
        </button>
        <h1 className="pointer-events-none absolute left-16 right-16 top-1/2 -translate-y-1/2 overflow-hidden text-ellipsis whitespace-nowrap text-center font-serif font-semibold tracking-[-0.02em]" style={{ fontSize: titleSize }}>
          {title}
        </h1>
      </header>
      {children}
    </>
  );
}

function useStoredSet(key: string, initialValues: string[] = []) {
  const [initial] = useState(initialValues);
  const [values, setValues] = useState<string[]>(() => {
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
      return Array.isArray(stored) ? stored.filter((item): item is string => typeof item === "string") : initial;
    } catch {
      return initial;
    }
  });

  useEffect(() => {
    if (key !== "paper-settings-toggles") return;
    const refresh = () => {
      try {
        const stored: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
        const next = Array.isArray(stored) ? stored.filter((item): item is string => typeof item === "string") : initial;
        setValues((current) => JSON.stringify(current) === JSON.stringify(next) ? current : next);
      } catch { /* Keep the last in-memory preference values. */ }
    };
    window.addEventListener("paper-settings-change", refresh);
    return () => window.removeEventListener("paper-settings-change", refresh);
  }, [key, initial]);

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(values));
      if (key === "paper-settings-toggles") notifySettingsChanged();
    } catch {
      // Keep preferences for the current session if storage is unavailable.
    }
  }, [key, values]);

  const toggle = (value: string) => setValues((current) =>
    current.includes(value) ? current.filter((item) => item !== value) : [...current, value],
  );

  return { values, toggle, setValues };
}

function readStoredStringSet(key: string, fallback: string[]) {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : fallback;
  } catch {
    return fallback;
  }
}

function readStoredRecord<T extends Record<string, string>>(key: string, fallback: T): T {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
    return value && typeof value === "object" && !Array.isArray(value) ? value as T : fallback;
  } catch {
    return fallback;
  }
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

function safeLocalStorageGet(key: string, fallback: string) {
  try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; }
}

type ReaderSourceId = "pubs" | "rss" | "yt" | "fedi";
type ReaderSourceEntry = {
  id: string;
  name: string;
  host: string;
  by?: string;
  rate?: string;
  hue?: string;
  latest?: string;
  posts?: { title: string; when: string; excerpt: string }[];
  tabs?: string[];
  pick?: boolean;
};

const READER_PUBLICATIONS: ReaderSourceEntry[] = [
  { id: "zat devlog", name: "zat devlog", host: "zat.dev", by: "@zzstoatzz.io", latest: "building a relay in zig", tabs: ["following", "popular"] },
  { id: "jola.dev", name: "jola.dev", host: "jola.dev", latest: "The time Bluesky tried to kill my server", tabs: ["following", "popular"] },
  { id: "thunderbird.cafe", name: "thunderbird.cafe", host: "thunderbird.cafe", latest: "Wishes, Continued: Shared View Between Two Web Tiles Via External Relay", tabs: ["popular", "picks"] },
  { id: "liebs-log", name: "Lieb’s Log", host: "paullieberman.org", latest: "In the garden", tabs: ["following", "picks"] },
  { id: "drea", name: "Drea", host: "drearicheli.blog", latest: "Vegetable Garden Update", tabs: ["picks"] },
  { id: "spacious-nexus", name: "Spacious nexus", host: "notes.bunnynabbit.com", latest: "List of digital gardening", tabs: ["popular", "picks"] },
  { id: "verworn", name: "verworn.ca", host: "verworn.ca", latest: "The Infrastructure Under the Apps", tabs: ["popular"] },
  { id: "notes-drew", name: "notes", host: "notes.drewmca.net", latest: "Digital Gardening", tabs: ["picks"] },
  { id: "longshore-review", name: "The Longshore Review", host: "thelongshore.org", by: "@wayne.longshore.org" },
  { id: "grain-fixer", name: "Grain & Fixer", host: "grainandfixer.leaflet.pub", by: "@ines.grainandfixer.com" },
];

const READER_FEEDS: Record<Exclude<ReaderSourceId, "pubs">, ReaderSourceEntry[]> = {
  rss: [
    { id: "shingle", name: "Shingle Street Notes", host: "shinglestreet.blog", by: "Hannah Cole", rate: "about 2 posts a week", hue: "#4d6a62", latest: "The groyne at the north end finally gave way", pick: true, posts: [
      { title: "The groyne at the north end finally gave way", when: "3 hours ago", excerpt: "It went in the night, quietly, which is how most of this coast changes. By morning the shingle had already started to move round it." },
      { title: "Counting terns from the sea wall", when: "Tuesday", excerpt: "Forty-one little terns on the spit at low water, which is nine more than last year and the first rise since I started keeping count." },
      { title: "What the council survey left out", when: "Last week", excerpt: "The survey measured the beach. It did not measure the people who walk it every morning, and they have been keeping better records." },
    ] },
    { id: "contact", name: "The Contact Sheet", host: "contactsheet.net", by: "Ade Okafor", rate: "about 1 post a day", hue: "#9a4a2c", latest: "Twelve frames from a roll that sat in a drawer since 2014", posts: [
      { title: "Twelve frames from a roll that sat in a drawer since 2014", when: "40 minutes ago", excerpt: "Expired by a decade and stored badly. Nine frames are fog, three are the best pictures I took that year." },
      { title: "On printing small", when: "Yesterday", excerpt: "A five-by-seven print asks you to step closer. That is most of the argument for it." },
      { title: "A reader asks about pushing HP5", when: "3 days ago", excerpt: "Two stops is fine. Three is a look. Four is a decision you will defend for the rest of the roll." },
    ] },
    { id: "tide", name: "Tide Clock", host: "tideclock.co.uk", by: "Kent Shoreline volunteers", rate: "about 3 posts a week", hue: "#5c6771", latest: "Spring tides this weekend: what to expect at Dungeness", posts: [
      { title: "Spring tides this weekend: what to expect at Dungeness", when: "Yesterday", excerpt: "High water reaches 7.1 metres on Saturday morning. The car park by the old lighthouse floods at anything over 6.8." },
      { title: "Why the gauge reads differently from the table", when: "4 days ago", excerpt: "Tables are predictions from the harmonics. The gauge is what actually turned up, wind and pressure included." },
    ] },
    { id: "slow", name: "Slow Lens", host: "slowlens.org", by: "Marta Ilić", rate: "about 1 post a month", hue: "#755c70", latest: "A year with one lens", posts: [
      { title: "A year with one lens", when: "6 days ago", excerpt: "Fifty millimetres, every day, everything. The constraint stopped feeling like one around March." },
      { title: "Notes on waiting for light", when: "Last month", excerpt: "Most of photography is standing somewhere slightly cold and deciding not to leave yet." },
    ] },
    { id: "bench", name: "Bench & Bevel", host: "benchandbevel.com", by: "Theo Ruiz", rate: "about 1 post a week", hue: "#8a6a2f", latest: "Flattening a slab without a planer", posts: [
      { title: "Flattening a slab without a planer", when: "2 days ago", excerpt: "A router sled, two rails and an afternoon. The shavings get everywhere and the result is better than it has any right to be." },
      { title: "The vice I keep re-fitting", when: "Last week", excerpt: "Third time this year. The problem is the bench, not the vice, and I have known that since the first time." },
    ] },
  ],
  yt: [
    { id: "theo", name: "theo.builds", host: "youtube.com/@theo.builds", by: "Theo Ruiz", rate: "41.2K subscribers", hue: "#8a6a2f", latest: "Rebuilding a workshop bench from one slab", posts: [
      { title: "Rebuilding a workshop bench from one slab", when: "5 days ago · 38:14", excerpt: "From a rough oak slab to a finished bench top, with the mistakes left in." },
      { title: "Sharpening, without the arguments", when: "3 weeks ago · 14:02", excerpt: "Two stones, one strop, and a test that tells you when to stop." },
    ] },
    { id: "hfl", name: "Harbour Film Lab", host: "youtube.com/@harbourfilmlab", by: "Della Nwankwo", rate: "8.4K subscribers", hue: "#3d4a7a", latest: "Developing C-41 at home in a bathroom", posts: [
      { title: "Developing C-41 at home in a bathroom", when: "2 days ago · 22:40", excerpt: "Temperature is the whole game. Here is how to hold 38 degrees with a washing-up bowl." },
      { title: "Scanning negatives with a camera", when: "Last month · 18:11", excerpt: "A macro lens, a light pad and a copy stand made from a broom handle." },
    ] },
    { id: "coast-walks", name: "Coastline Walks", host: "youtube.com/@coastlinewalks", by: "Sam Idris", rate: "23K subscribers", hue: "#2f5d50", latest: "Rye to Dungeness at low tide", posts: [
      { title: "Rye to Dungeness at low tide", when: "Last week · 1:04:12", excerpt: "Eleven miles of shingle, one ferry that did not run, and the best light of the year." },
    ] },
  ],
  fedi: [
    { id: "cw", name: "Coast Writers", host: "@journal@coastwriters.blog", by: "Coast Writers collective", rate: "WriteFreely · about 1 post a week", hue: "#2f5d50", latest: "Notes from the harbour wall, October", pick: true, posts: [
      { title: "Notes from the harbour wall, October", when: "2 days ago", excerpt: "The boats came in early three days running. Nobody on the quay would say why, which usually means the forecast." },
      { title: "On writing about places you love", when: "Last week", excerpt: "The hard part is leaving out the things only you find beautiful." },
    ] },
    { id: "dk", name: "Darkroom Diaries", host: "@diaries@darkroom.ghost.io", by: "Priya Raman", rate: "Ghost · about 2 posts a month", hue: "#9a4a2c", latest: "Mixing fixer from scratch", pick: true, posts: [
      { title: "Mixing fixer from scratch", when: "5 days ago", excerpt: "Sodium thiosulfate, water and patience. It smells worse than the bottled kind and works just as well." },
    ] },
    { id: "tl", name: "Tidelines", host: "@tidelines@tidelines.press", by: "Owen Hale", rate: "WordPress · about 1 post a month", hue: "#5c6771", latest: "A short history of the Dungeness fishing fleet", posts: [
      { title: "A short history of the Dungeness fishing fleet", when: "3 weeks ago", excerpt: "At its peak there were forty boats launched off the shingle. Today there are six, and all of them are older than their skippers." },
    ] },
  ],
};

const READER_SOURCE_GROUPS: { id: ReaderSourceId; label: string; icon: string; intro: string }[] = [
  { id: "pubs", label: "Standard.site", icon: "book-open-text", intro: "Standard.site subscriptions are records on your ATProto account, so they follow you to any app." },
  { id: "rss", label: "RSS feeds", icon: "rss", intro: "A short, hand-kept list of feeds that suit the people on Paper. Nobody pays to be here." },
  { id: "yt", label: "YouTube channels", icon: "youtube", intro: "A short, hand-kept list of channels that suit the people on Paper. Nobody pays to be here." },
  { id: "fedi", label: "Fediverse publications", icon: "fediverse", intro: "Blogs on WriteFreely, Ghost, WordPress and other Fediverse platforms publish full articles." },
];

type ModerationList = { id: string; name: string; by: string; mine: boolean; mode: "Mute" | "Block"; count: number; description: string; people: [string, string, string[]][] };

const MODERATION_LIST_CATALOG: ModerationList[] = [
  { id: "badfaith", name: "Bad-faith replies", by: "@kentshoreline.org", mine: false, mode: "Mute", count: 214, description: "Accounts that turn up under harbour threads to argue rather than read. Kept by hand, reviewed monthly.", people: [["Bossett", "@bossett.social", ["Muted by \"Bad-faith replies\""]], ["DeShawn Carter", "@deshawn.bsky.social", ["Disruptive"]], ["Artwatch", "@artwatch.bsky.social", ["Abusive", "Disinformation"]], ["Kenji Alvarez", "@kenji.bsky.social", []]] },
  { id: "crypto", name: "Crypto spam ring", by: "@artwatch.bsky.social", mine: false, mode: "Block", count: 1880, description: "Coordinated reply spam pushing the same three tokens. Sourced from the network-wide report queue.", people: [["Bossett", "@bossett.social", ["Spam"]], ["Kenji Alvarez", "@kenji.bsky.social", ["Spam", "Disruptive"]], ["DeShawn Carter", "@deshawn.bsky.social", []]] },
  { id: "trolls", name: "Harbour trolls", by: "you", mine: true, mode: "Mute", count: 46, description: "People who follow the harbour tag around to pick fights about the tide gates. Nobody here is reported, only muted.", people: [["DeShawn Carter", "@deshawn.bsky.social", ["Muted by \"Harbour trolls\""]], ["Artwatch", "@artwatch.bsky.social", ["Disruptive"]], ["Bossett", "@bossett.social", []], ["Kenji Alvarez", "@kenji.bsky.social", ["Disinformation"]]] },
];

function ReaderSettingsPage({ onBack, settings, toggleSetting }: { onBack: () => void; settings: string[]; toggleSetting: (id: string) => void }) {
  const ios = getPlatform() === "ios";
  const { values: subscriptions, toggle: toggleSubscription } = useStoredSet("paper-reader-source-subs", ["shingle", "contact", "theo", "cw"]);
  const [screen, setScreen] = useState<{ kind: "main" } | { kind: "source"; source: ReaderSourceId } | { kind: "entry"; source: ReaderSourceId; id: string } | { kind: "text" }>({ kind: "main" });
  const [tab, setTab] = useState("mine");
  const [query, setQuery] = useState("");
  const [ioMessage, setIoMessage] = useState("");
  const [readerSize, setReaderSize] = useState(() => Math.min(4, Math.max(0, Number(safeLocalStorageGet("paper-reader-size", "2")) || 0)));
  const [readerFace, setReaderFace] = useState(() => safeLocalStorageGet("paper-reader-face", "serif"));
  const [readerSpacing, setReaderSpacing] = useState(() => safeLocalStorageGet("paper-reader-spacing", "normal"));
  const selectedGroup = screen.kind === "source" || screen.kind === "entry" ? READER_SOURCE_GROUPS.find((group) => group.id === screen.source) : undefined;
  const entries = selectedGroup ? (selectedGroup.id === "pubs" ? READER_PUBLICATIONS : READER_FEEDS[selectedGroup.id]) : [];
  const selectedEntry = screen.kind === "entry" ? entries.find((entry) => entry.id === screen.id) : undefined;
  const title = screen.kind === "main" ? "Reader." : screen.kind === "text" ? "Text size & style." : screen.kind === "entry" ? selectedEntry?.name ?? selectedGroup?.label ?? "Reader" : `${selectedGroup?.label ?? "Reader"}.`;
  const goBack = () => {
    if (screen.kind === "entry") setScreen({ kind: "source", source: screen.source });
    else if (screen.kind !== "main") setScreen({ kind: "main" });
    else onBack();
  };
  useBackLayer(screen.kind === "main" ? 1 : screen.kind === "entry" ? 3 : 2, goBack);
  const visibleEntries = useMemo(() => {
    if (!selectedGroup) return [];
    const sourceEntries = selectedGroup.id === "pubs" ? READER_PUBLICATIONS : READER_FEEDS[selectedGroup.id];
    const search = query.trim().toLowerCase();
    let list = sourceEntries;
    if (selectedGroup.id === "pubs") {
      if (tab === "mine") list = sourceEntries.filter((entry) => subscriptions.includes(entry.id));
      else list = sourceEntries.filter((entry) => entry.tabs?.includes(tab));
      if (search) list = list.filter((entry) => `${entry.name} ${entry.host} ${entry.by ?? ""} ${entry.latest ?? ""}`.toLowerCase().includes(search));
    } else if (tab === "mine") list = sourceEntries.filter((entry) => subscriptions.includes(entry.id));
    else if (tab === "find") list = search ? sourceEntries.filter((entry) => `${entry.name} ${entry.host} ${entry.by ?? ""}`.toLowerCase().includes(search)) : [];
    else if (tab === "picks") list = sourceEntries.filter((entry) => selectedGroup.id !== "fedi" || entry.pick);
    return list;
  }, [query, selectedGroup, subscriptions, tab]);
  const saveReaderChoice = (key: string, value: string, setter: (value: string) => void) => {
    setter(value);
    try { localStorage.setItem(key, value); } catch { /* Keep this session usable. */ }
  };
  const sourceCount = (id: ReaderSourceId) => (id === "pubs" ? READER_PUBLICATIONS : READER_FEEDS[id]).filter((entry) => subscriptions.includes(entry.id)).length;
  const sourceTabs: [string, string][] = selectedGroup?.id === "pubs"
    ? [["mine", "Subscribed"], ["following", "Following"], ["popular", "Popular"], ["picks", "Picks"]]
    : [["mine", selectedGroup?.id === "yt" ? "My channels" : selectedGroup?.id === "fedi" ? "Mine" : "My feeds"], ["find", "Find"], ["picks", "Picks"]];
  const searchPlaceholder = selectedGroup?.id === "pubs"
    ? ({ mine: "Search your subscriptions", following: "Search people you follow", popular: "Search popular publications", picks: "Search Paper’s picks" } as Record<string, string>)[tab]
    : selectedGroup?.id === "yt" ? "Channel name or address" : selectedGroup?.id === "fedi" ? "@blog@example.com or a website" : "Website, feed address or topic";
  const readerFavicon = (source: ReaderSourceId, entry: ReaderSourceEntry) => source === "pubs" ? designFavicon(entry.host) : null;
  const tabs = (options: string[][]) => <div role="tablist" className="flex gap-1 overflow-x-auto rounded-[10px] bg-chip p-[3px]">{options.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => { setTab(id); setQuery(""); }} className={`min-h-[34px] flex-1 whitespace-nowrap rounded-lg px-2.5 font-mono text-[10px] uppercase tracking-[0.036em] ${tab === id ? "bg-surface text-ink shadow-sm" : "text-ink2"}`}>{label}</button>)}</div>;
  const switchRow = (id: string, title: string, hint: string) => {
    const on = settings.includes(id);
    return <div key={id} className="flex items-center gap-4 border-t border-hair px-5 py-3.5"><div className="min-w-0 flex-1"><div className="text-[14.5px] font-medium">{title}</div>{hint && <div className="mt-0.75 text-[11.5px] leading-[1.45] text-ink2">{hint}</div>}</div><button type="button" role="switch" aria-checked={on} aria-label={title} onClick={() => toggleSetting(id)} className={`flex h-[26px] w-11 shrink-0 items-center rounded-full p-[3px] ${on ? "justify-end bg-accent" : "justify-start bg-rule"}`}><span className="h-5 w-5 rounded-full bg-white shadow-sm"/></button></div>;
  };
  const readerSizes = [15, 16.5, 17.5, 19, 21];
  const readerLineHeight = readerSpacing === "tight" ? 1.5 : readerSpacing === "loose" ? 1.85 : 1.66;
  const saveReaderSize = (value: number) => {
    setReaderSize(value);
    try { localStorage.setItem("paper-reader-size", String(value)); } catch { /* Keep this session usable. */ }
  };

  return <SettingsOverlay title={title} onBack={goBack} titleSize={21}>
    <div className="min-h-0 flex-1 overflow-y-auto pb-[36px]">
      {screen.kind === "main" && <>
        <p className="px-5 pt-[15px] text-[12.5px] leading-[1.5] text-ink2">Long-form from Standard.site publications, RSS feeds and YouTube channels, read in one place with the same text settings.</p>
        <section className="mt-5"><h2 className="px-5 pb-[9px] font-mono text-[11px] uppercase tracking-[0.054em] text-ink2">Sources</h2><div className="border-y border-rule bg-surface">{READER_SOURCE_GROUPS.map((group) => <button key={group.id} type="button" onClick={() => { setTab("mine"); setQuery(""); setScreen({ kind: "source", source: group.id }); }} className="flex min-h-12 w-full items-center gap-3.5 border-t border-hair px-5 py-[11px] text-left first:border-t-0"><Icon name={group.icon} size={19} className="w-[22px] shrink-0 text-ink2"/><span className="min-w-0 flex-1 text-[14.5px] font-medium">{group.label}</span><span className="font-mono text-[11px] text-ink2">{sourceCount(group.id)}</span><Icon name="arrow-right" size={13} className="text-ink2"/></button>)}</div><p className="px-5 pt-2.5 text-[11.5px] leading-[1.5] text-ink2">Standard.site subscriptions stay on your ATProto account. RSS, YouTube and Fediverse subscriptions stay private to you and sync with {ios ? "iCloud" : "your Google account"}.</p></section>
        <section className="mt-5"><h2 className="px-5 pb-[9px] font-mono text-[11px] uppercase tracking-[0.054em] text-ink2">Reading</h2><div className="border-y border-rule bg-surface">
          <button type="button" onClick={() => setScreen({ kind: "text" })} className="flex min-h-12 w-full items-center gap-3.5 border-t border-hair px-5 py-[11px] text-left"><Icon name="text-aa" size={19} className="w-[22px] shrink-0 text-ink2"/><span className="min-w-0 flex-1 text-[14.5px] font-medium">Text size &amp; style</span><Icon name="arrow-right" size={13} className="text-ink2"/></button>
          {switchRow("reader-mark-read", "Mark as read when opened", "")}
          {switchRow("reader-images", "Show images in lists", "")}
          {switchRow("reader-keep-read", "Keep read posts in a feed", "Off hides them once you have opened them")}
          {switchRow("thread-summaries", "Thread summaries", "A written synopsis of the argument above long threads")}
          {switchRow("reader-links", "Open links in the Reader", "Off opens them in your browser")}
        </div></section>
        <section className="mt-5"><h2 className="px-5 pb-[9px] font-mono text-[11px] uppercase tracking-[0.054em] text-ink2">Import &amp; export</h2><div className="border-y border-rule bg-surface"><button type="button" onClick={() => setIoMessage(`Choose an .opml file from ${ios ? "Files" : "your device"} to add its feeds.`)} className="flex min-h-12 w-full items-center gap-3.5 border-t border-hair px-5 py-[11px] text-left"><Icon name="tray-down" size={19} className="w-[22px] shrink-0 text-ink2"/><span className="flex-1 text-[14.5px] font-medium text-accent">Import OPML…</span><Icon name="arrow-right" size={13} className="text-ink2"/></button><button type="button" onClick={() => setIoMessage(`Exported ${sourceCount("rss") + sourceCount("yt")} feeds as paper-feeds.opml.`)} className="flex min-h-12 w-full items-center gap-3.5 border-t border-hair px-5 py-[11px] text-left"><Icon name="tray-up" size={19} className="w-[22px] shrink-0 text-ink2"/><span className="flex-1 text-[14.5px] font-medium text-accent">Export OPML…</span><Icon name="arrow-right" size={13} className="text-ink2"/></button></div><p role={ioMessage ? "status" : undefined} className="px-5 pt-2.5 text-[11.5px] leading-[1.5] text-ink2">{ioMessage || "OPML is the file other readers use. Importing adds feeds and never removes any."}</p></section>
      </>}
      {screen.kind === "source" && selectedGroup && <>
        <div className="px-4 pt-[14px]">{tabs(sourceTabs)}</div>
        {(selectedGroup.id === "pubs" || tab === "find") && <label className="mx-4 mt-3 flex h-10 items-center gap-2 rounded-full bg-chip px-3.5 text-ink2"><Icon name="magnifying-glass" size={15}/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={searchPlaceholder} className="min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-ink2"/></label>}
        {(tab === "picks" || selectedGroup.id === "fedi" && tab === "find") && <p className="px-5 pt-[15px] text-[12.5px] leading-[1.5] text-ink2">{selectedGroup.id === "fedi" && tab === "find" ? "Blogs on WriteFreely, Ghost, WordPress and other Fediverse platforms publish full articles. Paste a handle or the blog’s address." : `A short, hand-kept list of ${selectedGroup.id === "yt" ? "channels" : selectedGroup.id === "fedi" ? "publications" : "feeds"} that suit the people on Paper. Nobody pays to be here.`}</p>}
        {selectedGroup.id === "pubs" && tab !== "mine" && visibleEntries.length > 0 && <h2 className="mt-5 px-5 font-mono text-[11px] uppercase tracking-[0.054em] text-ink2">{({ following: "From people you follow", popular: "Most subscribed this month", picks: "Paper’s picks" } as Record<string, string>)[tab]}</h2>}
        {visibleEntries.length > 0 ? <div className="mt-2 border-y border-rule bg-surface">{visibleEntries.map((entry) => {
          const isOn = subscriptions.includes(entry.id);
          const favicon = readerFavicon(selectedGroup.id, entry);
          const initial = entry.name.replace(/^the\s+/i, "").charAt(0).toUpperCase();
          const identity = <><span className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-[10px] border border-rule font-serif text-[22px] font-semibold text-white" style={{ backgroundColor: entry.hue ?? "#5c6771" }}>{favicon ? <img src={favicon} alt="" width={44} height={44} className="h-full w-full bg-surface object-contain p-1.5"/> : initial}</span><span className="min-w-0 flex-1"><span className="block truncate text-[14.5px] font-semibold text-ink">{entry.name}</span><span className="block truncate font-mono text-[11px] text-ink2">{entry.host}</span>{entry.latest && <span className="mt-1 block truncate text-[11.5px] text-ink2">{selectedGroup.id === "pubs" ? `Latest: ${entry.latest}` : `By ${entry.by ?? entry.name} · ${entry.rate ?? ""}`}</span>}</span></>;
          return <article key={entry.id} className="flex items-center gap-3 border-t border-hair px-5 py-3.5 first:border-t-0">
            {selectedGroup.id === "pubs" ? <div className="flex min-w-0 flex-1 items-center gap-3">{identity}</div> : <button type="button" onClick={() => setScreen({ kind: "entry", source: selectedGroup.id, id: entry.id })} className="flex min-w-0 flex-1 items-center gap-3 text-left">{identity}</button>}
            <button type="button" aria-pressed={isOn} onClick={() => toggleSubscription(entry.id)} className={`shrink-0 rounded-full border px-3.5 py-1.75 text-[12.5px] font-semibold tracking-[-0.005em] ${isOn ? "border-rule bg-transparent text-ink2" : "border-accent bg-accent text-white"}`}>{isOn ? "Subscribed" : "Subscribe"}</button>
          </article>;
        })}</div> : <div className="flex flex-col items-center gap-3 px-9 pt-[90px] text-center"><Icon name={tab === "mine" ? selectedGroup.id === "yt" ? "youtube" : "rss" : "magnifying-glass"} size={34} className="text-ink2"/><p className="max-w-[280px] text-[13.5px] leading-[1.5] text-ink2">{selectedGroup.id === "pubs" && query ? `No publications matched “${query}”.` : selectedGroup.id === "pubs" ? "You haven’t subscribed to any publications yet. Start with the ones people you follow write." : tab === "mine" && selectedGroup.id === "yt" ? "No channels yet. Find one by name or paste a channel address." : tab === "mine" && selectedGroup.id === "fedi" ? "No publications yet. Paste a blog’s Fediverse handle, like @journal@coastwriters.blog." : tab === "mine" ? "No feeds yet. Find one by address or topic, or start from Paper’s picks." : query ? `Nothing matched “${query}”. Paste the full address and Paper will look for its feed.` : selectedGroup.id === "yt" ? "Type a channel name or paste its address." : "Type a website’s address to find its feeds, or a topic to search the directory."}</p></div>}</>}
      {screen.kind === "entry" && selectedEntry && selectedGroup && <>
        <div className="flex items-center gap-[15px] border-b border-rule px-5 py-[20px]"><span className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-[15px] border border-rule font-serif text-[30px] font-semibold text-white" style={{ backgroundColor: selectedEntry.hue ?? "#5c6771" }}>{selectedEntry.name.replace(/^the\s+/i, "").charAt(0).toUpperCase()}</span><span className="min-w-0 flex-1"><span className="block font-serif text-[24px] font-semibold leading-tight">{selectedEntry.name}</span><span className="mt-1 block truncate font-mono text-[11px] text-ink2">{selectedEntry.host}</span><span className="mt-1 block text-[12px] text-ink2">By {selectedEntry.by ?? selectedEntry.name} · {selectedEntry.rate}</span></span></div>
        <div className="flex gap-[9px] border-b border-rule px-5 py-[14px]"><button type="button" aria-pressed={subscriptions.includes(selectedEntry.id)} onClick={() => toggleSubscription(selectedEntry.id)} className={`min-h-10 flex-1 rounded-full border px-3.5 py-2 text-[13.5px] font-semibold tracking-[-0.005em] ${subscriptions.includes(selectedEntry.id) ? "border-rule bg-transparent text-ink2" : "border-accent bg-accent text-white"}`}>{subscriptions.includes(selectedEntry.id) ? "Subscribed" : "Subscribe"}</button></div>
        <h2 className="mt-5 px-5 pb-[9px] font-mono text-[11px] uppercase tracking-[0.054em] text-ink2">Latest</h2>
        <div className="border-y border-rule bg-surface">{selectedEntry.posts?.map((post) => <article key={post.title} className="border-t border-hair px-5 py-[15px] first:border-t-0"><h3 className="font-serif text-[18px] font-semibold leading-[1.25] tracking-[-0.012em]">{post.title}</h3><p className="mt-[5px] font-mono text-[11px] uppercase tracking-[0.036em] text-ink2">{post.when}</p><p className="mt-1.5 line-clamp-2 text-[13px] leading-[1.5] text-ink2">{post.excerpt}</p></article>)}</div>
      </>}
      {screen.kind === "text" && <>
        <section className="mt-5"><h2 className="px-5 pb-[9px] font-mono text-[11px] uppercase tracking-[0.054em] text-ink2">Text size</h2><div className="flex items-center gap-2 border-y border-rule bg-surface px-5 py-4"><span className="font-serif text-[18px] text-ink2">A</span><div role="radiogroup" aria-label="Reader text size" className="flex min-w-0 flex-1 items-center justify-center">{readerSizes.map((size, index) => <button key={size} type="button" role="radio" aria-checked={readerSize === index} aria-label={`Text size ${index + 1} of 5`} onClick={() => saveReaderSize(index)} className={`mx-[7px] h-3 w-3 shrink-0 rounded-full border-2 ${readerSize === index ? "m-0 h-[26px] w-[26px] border-0 bg-white shadow-[0_1px_4px_rgba(0,0,0,.28),0_0_0_1px_var(--rule)]" : "border-rule bg-surface"}`}/>)}</div><span className="font-serif text-[24px] text-ink2">A</span></div></section>
        <article className="mx-4 mt-[18px] rounded-[18px] border border-rule bg-surface px-5 pb-[22px] pt-5"><p className="font-mono text-[11px] tracking-[0.054em] text-ink2">Grain &amp; Fixer · 9 min read</p><h2 className="mt-2 font-serif text-[23px] font-semibold leading-[1.2] tracking-[-0.02em]">A darkroom in a rented flat, five years in</h2><p className="mt-3 text-ink" style={{ fontFamily: readerFace === "serif" ? "Newsreader, Georgia, serif" : "var(--font-interface, system-ui, sans-serif)", fontSize: `${readerSizes[readerSize] ?? 17.5}px`, lineHeight: readerLineHeight }}>The landlord never asked about the blackout blind. Five years on, the bathroom still doubles as a darkroom three nights a week, and the trays live under the bath.</p></article>
        {([ ["Body typeface", [["serif", "Newsreader"], ["ui", "Interface"]]], ["Line spacing", [["tight", "Tight"], ["normal", "Normal"], ["loose", "Loose"]]] ] as [string, string[][]][]).map(([heading, options]) => <section key={heading} className="mt-[22px]"><h2 className="px-5 pb-[9px] font-mono text-[11px] uppercase tracking-[0.054em] text-ink2">{heading}</h2><div className="border-y border-rule bg-surface px-4 py-3"><div role="group" aria-label={heading} className="flex rounded-[10px] bg-chip p-[3px]">{options.map(([value, label]) => { const selected = heading === "Body typeface" ? readerFace === value : readerSpacing === value; return <button key={value} type="button" aria-pressed={selected} onClick={() => heading === "Body typeface" ? saveReaderChoice("paper-reader-face", value, setReaderFace) : saveReaderChoice("paper-reader-spacing", value, setReaderSpacing)} className={`min-h-[34px] flex-1 rounded-lg px-2 font-mono text-[10px] uppercase tracking-[0.036em] ${selected ? "bg-surface text-ink shadow-sm" : "text-ink2"}`}>{label}</button>; })}</div></div></section>)}
        <p className="px-5 pt-3 text-[11.5px] leading-[1.5] text-ink2">Applies to articles and feed posts opened in the Reader. Headlines stay Newsreader.</p>
      </>}
    </div>
  </SettingsOverlay>;
}

export function PacksPage() {
  const ios = getPlatform() === "ios";
  const packs = [
    { id: "harbour", name: "Harbour, in order", by: "Wayne Tsai", handle: "@waynetsai@thelongshore.org", pic: "harbour-pack", desc: "Everyone who has actually read the filings, plus the two feeds that carry the hearings. Start here if you moved to the town this year and cannot work out who is arguing with whom.", members: [["Wayne Tsai", "@waynetsai@thelongshore.org", "Covering the harbour redevelopment since the first consultation. Longshore Review. Filings, not vibes.", ["Follows you"]], ["Harbour Review", "@harbourreview.org", "Local paper, four staff, 111 years old. Council meetings, planning, tides.", ["Verified domain"]], ["Kent Shoreline", "@kentshoreline.org", "Coastal erosion monitoring across east Kent. Data, photographs, and the occasional strong opinion about groynes.", []], ["Sam Idris", "@sam.harbourreview.org", "Reporter at Harbour Review. Send me your council papers.", ["Follows you"]], ["Dana Ferreira", "@dana@writing.exposed", "Writes long about small places. Currently: what happens to a fishing fleet after the fleet goes.", []]], feeds: ["Harbour Watch", "Fediverse Newswire"] },
    { id: "film", name: "Film, developed at home", by: "Della Nwankwo", handle: "@della@photog.social", pic: "film-pack", desc: "Darkroom people who post process, not gear. Chemistry questions get answered here, usually within the hour, usually correctly.", members: [["Della Nwankwo", "@della@photog.social", "Expired stock, pushed two. I run the Expired Film feed. Ask me about Rodinal.", []], ["Priya Raman", "@priyaraman.photo", "Portraits on 120. Darkroom in a converted bathroom. Prints available, slowly.", ["Follows you"]], ["Mara Okonjo", "@mara.paper.social", "Coast, shingle, early light. Mostly Tri-X. Occasionally right about the tide times.", []], ["Theo Ruiz", "@theoruiz.dev", "Building a film scanner that does not cost four thousand pounds. Progress posts on Sundays.", []], ["Tomasz Reid", "@tomaszreid.bsky.social", "Half-frame, full grain. I develop in the kitchen and my flatmate has stopped complaining.", []]], feeds: ["Expired Film", "Quiet Posters"] },
    { id: "coast", name: "The coast at 5am", by: "Mara Okonjo", handle: "@mara.paper.social", pic: "coast-pack", desc: "Tide tables, shingle, and the people who are already out there when the light arrives. Quiet feed. Nobody here is trying to go viral.", members: [["Mara Okonjo", "@mara.paper.social", "Coast, shingle, early light. Mostly Tri-X. Occasionally right about the tide times.", []], ["Kent Shoreline", "@kentshoreline.org", "Coastal erosion monitoring across east Kent. Data, photographs, and strong opinions about groynes.", []], ["Leticia Gonzales", "@leticia.bsky.social", "Sea swimming all year. Water temperature posted daily whether you asked or not.", ["Follows you"]], ["Tomasz Reid", "@tomaszreid.bsky.social", "Half-frame, full grain. Out at Dungeness most Saturdays.", []]], feeds: ["Quiet Posters", "Mutuals"] },
    { id: "sport", name: "Sport, argued properly", by: "Rosa Beltr\u00e1n", handle: "@rosab@hoops.social", pic: "sport-pack", desc: "Long arguments about short games. Nobody here posts highlights without context, and the block list is maintained.", members: [["Rosa Beltr\u00e1n", "@rosab@hoops.social", "Basketball, mostly the boring parts. Box scores and rotations.", []], ["Kenji Alvarez", "@kenji.bsky.social", "I watch every game so you do not have to, then complain about it at length.", ["Follows you"]], ["Ruthie Dunlap", "@ruthie@slam.social", "Women\u2019s game first. Newsletter on Thursdays.", []], ["DeShawn Carter", "@deshawn.bsky.social", "Coaching youth ball. Tactics threads, no hot takes.", []]], feeds: ["Discourse", "Discover"] },
  ] as const;
  const { values: followedPeople, toggle: togglePerson } = useStoredSet("paper-pack-followed-people");
  const { values: followedFeeds, toggle: toggleFeed } = useStoredSet("paper-followed-feeds");
  const { values: followedPacks, toggle: togglePack } = useStoredSet("paper-followed-packs");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<"People" | "Feeds" | "Posts">("People");
  const [query, setQuery] = useState("");
  const selected = packs.find((pack) => pack.id === selectedId);
  useBackLayer(!!selected, () => setSelectedId(null));
  const matches = packs.filter((pack) => `${pack.name} ${pack.desc} ${pack.by} ${pack.members.map((member) => `${member[0]} ${member[1]}`).join(" ")}`.toLowerCase().includes(query.trim().toLowerCase()));
  const setPackFollowing = (pack: (typeof packs)[number], force?: boolean) => {
    const shouldFollow = force ?? !followedPacks.includes(pack.id);
    pack.members.forEach((member) => {
      const isFollowing = followedPeople.includes(member[1]);
      if (isFollowing !== shouldFollow) togglePerson(member[1]);
    });
    const packIsFollowed = followedPacks.includes(pack.id);
    if (packIsFollowed !== shouldFollow) togglePack(pack.id);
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
            <button type="button" onClick={() => setPackFollowing(selected, !allFollowing)} className={`rounded-full border px-3.25 py-1.5 text-[12px] font-semibold ${allFollowing ? "border-rule bg-transparent text-ink2" : "border-accent bg-accent text-white"}`}>{allFollowing ? "Following all" : "Follow all"}</button>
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
        <div className="flex items-center gap-3"><button type="button" onClick={() => goBack("/")} aria-label="Back" className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-rule bg-transparent"><Icon name="arrow-left" size={16} /></button><h2 className="text-[15px] font-bold tracking-[-0.01em]">Starter packs</h2></div>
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
              <button type="button" onClick={(event) => { event.stopPropagation(); setPackFollowing(pack); }} className={`shrink-0 rounded-full border px-3.5 py-1.75 text-[12.5px] font-semibold tracking-[-0.005em] ${allFollowing ? "border-rule bg-transparent text-ink2" : "border-accent bg-accent text-white"}`}>{allFollowing ? "Following" : "Follow all"}</button>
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
  const adultContentEnabled = useStoredSetting("paper-adult-content", "off") === "on";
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
  useBackLayer(selectedId !== null, () => setSelectedId(null));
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
  useEffect(() => {
    const refresh = () => {
      try {
        const stored: unknown = JSON.parse(localStorage.getItem("paper-label-preferences") ?? "{}");
        if (stored && typeof stored === "object" && !Array.isArray(stored)) setPreferences(stored as Record<string, "ignore" | "warn" | "hide">);
      } catch { /* Keep the last in-memory preferences. */ }
    };
    window.addEventListener("paper-settings-change", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("paper-settings-change", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  const selected = labelers.find((item) => item.id === selectedId);
  const settingFor = (id: string) => id === "graphic-media" && !adultContentEnabled ? "hide" : preferences[id] ?? labelDefinitions[id as keyof typeof labelDefinitions].default;

  return (
    <Screen ownHeader>
      <div aria-hidden="true" className={ios ? "h-12.5" : "h-8.5"} />
      <header className="border-b border-rule bg-surface px-4.5 pb-3.25 pt-1.5">
        <div className="relative flex h-8 items-center">
          <button type="button" onClick={() => goBack("/settings/")} aria-label="Back" className="grid h-8 w-8 place-items-center rounded-full border border-rule bg-transparent"><Icon name="arrow-left" size={14} /></button>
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
      <p className="px-5 pb-10 pt-3.5 text-[11.5px] leading-normal text-ink2">Labeler slots: {1 + subscribed.length} of 20 used. Subscribing adds their labels to what you already see from Paper Moderation.</p>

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
              const locked = "adult" in definition && definition.adult && !adultContentEnabled;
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
          {savedPosts.map((post) => <PostCard key={post.id} post={post} filterContext="Subscribed feeds" onOpen={() => go(`/post/${post.id}/`)} />)}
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
  useBackLayer(!!selectedList, () => setSelectedListId(null));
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
          {listPosts.length ? <div className="flex flex-col gap-px border-y border-rule bg-rule">{listPosts.map((post) => <PostCard key={post.id} post={post} filterContext="Subscribed feeds" onOpen={() => go(`/post/${post.id}/`)} />)}</div> : <EmptyState icon="chat-teardrop-text" title="No posts in this list" detail="Add people above and their posts will show up here." />}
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
              <button type="button" onClick={() => setSelectedListId(list.id)} className="mt-3 font-mono text-[10px] uppercase tracking-wider text-accent">Open list <span aria-hidden="true">→</span></button>
            </article>
          ))}
        </div>
      ) : <EmptyState icon="list-bullets" title="No lists yet" detail="Create a list to organize the accounts you follow." />}
    </PageFrame>
  );
}

export function SettingsPage() {
  const { pick, setPick } = useTheme();
  const { values: enabled, toggle } = useStoredSet("paper-settings-toggles", ["hide-tab-bar", "show-notes", "story-home", "story-feeds", "autoplay-video", "clip-pip", "alerts-opt-in", "alt-nag", "thread-summaries", "reader-mark-read", "reader-images", "approve-followers", "live-event-banners"]);
  const [page, setPage] = useState<"settings" | "appearance" | "reader" | "moderation">("settings");
  const [moderationDetail, setModerationDetail] = useState<"interaction" | "lists" | "mutes" | "blocks" | "verification" | null>(null);
  const [keywordFilterCount, setKeywordFilterCount] = useState(() => {
    try {
      const stored: unknown = JSON.parse(localStorage.getItem("paper-keyword-filters") ?? "null");
      return Array.isArray(stored) ? stored.length : 6;
    } catch { return 6; }
  });
  const [alertAudience, setAlertAudience] = useState(() => localStorage.getItem("paper-alert-audience") ?? "anyone");
  const [alertAccounts, setAlertAccounts] = useState<Record<string, boolean>>(() => {
    const defaults = { "@ines@photog.social": true, "@wayne": true, "@priya": false };
    try {
      const stored: unknown = JSON.parse(localStorage.getItem("paper-alert-accounts") ?? "null");
      return stored && typeof stored === "object" && !Array.isArray(stored)
        ? stored as Record<string, boolean>
        : defaults;
    } catch { return defaults; }
  });
  const [accent, setAccent] = useState(() => localStorage.getItem("paper-setting-accent") ?? "#6364ff");
  const [font, setFont] = useState(() => localStorage.getItem("paper-interface-font") ?? "system");
  const [relationshipHighlight, setRelationshipHighlight] = useState(() => localStorage.getItem("paper-relationship-highlight") ?? "border");
  const [replyDefault, setReplyDefault] = useState(() => localStorage.getItem("paper-reply-default") ?? "Anyone");
  const [moderationLists, setModerationLists] = useState(() => readStoredStringSet("paper-moderation-lists", ["Bad-faith replies", "Crypto spam ring"]));
  const [selectedModerationList, setSelectedModerationList] = useState<string | null>(null);
  const [mutedAccounts, setMutedAccounts] = useState(() => readStoredStringSet("paper-muted-accounts", ["@deshawn.bsky.social", "@bossett.social"]));
  const [blockedAccounts, setBlockedAccounts] = useState(() => readStoredStringSet("paper-blocked-accounts", ["@artwatch.bsky.social"]));
  const [trustedSources, setTrustedSources] = useState(() => readStoredStringSet("paper-trusted-verification-sources", ["The Longshore Review", "Harbour Review"]));
  const [adultContent, setAdultContent] = useState(() => localStorage.getItem("paper-adult-content") === "on");
  const [labelPreferences, setLabelPreferences] = useState(() => readStoredRecord<Record<string, "ignore" | "warn" | "hide">>("paper-label-preferences", {}));

  useEffect(() => { document.documentElement.dataset.interfaceFont = font; }, [font]);
  useEffect(() => { document.documentElement.dataset.typeSize = localStorage.getItem("paper-type-size") ?? "default"; }, []);
  useEffect(() => {
    const refresh = () => {
      try {
        const stored: unknown = JSON.parse(localStorage.getItem("paper-keyword-filters") ?? "null");
        setKeywordFilterCount(Array.isArray(stored) ? stored.length : 6);
      } catch { /* Keep the last count shown. */ }
    };
    window.addEventListener("paper-keyword-filters-change", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("paper-keyword-filters-change", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  const setAccentColor = (value: string) => {
    setAccent(value);
    try { localStorage.setItem("paper-setting-accent", value); } catch { /* Keep this session usable. */ }
    document.documentElement.style.setProperty("--accent", value);
  };
  const updateChoice = (key: string, value: string, setter: (value: string) => void) => {
    setter(value);
    try { localStorage.setItem(key, value); } catch { /* Keep this session usable. */ }
    notifySettingsChanged();
  };
  const setAlertAccount = (handle: string) => setAlertAccounts((current) => {
    const next = { ...current, [handle]: !current[handle] };
    try { localStorage.setItem("paper-alert-accounts", JSON.stringify(next)); } catch { /* Keep this session usable. */ }
    notifySettingsChanged();
    return next;
  });
  const persistChoice = (key: string, value: string, setter: (value: string) => void) => {
    setter(value);
    try { localStorage.setItem(key, value); } catch { /* Keep this session usable. */ }
    notifySettingsChanged();
  };
  const toggleStoredValue = (key: string, values: string[], setter: (values: string[]) => void, value: string) => {
    const next = values.includes(value) ? values.filter((item) => item !== value) : [...values, value];
    setter(next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* Keep this session usable. */ }
    notifySettingsChanged();
  };
  const chooseLabelPreference = (id: string, value: "ignore" | "warn" | "hide") => {
    const next = { ...labelPreferences, [id]: value };
    setLabelPreferences(next);
    try { localStorage.setItem("paper-label-preferences", JSON.stringify(next)); } catch { /* Keep this session usable. */ }
    notifySettingsChanged();
  };
  const chooseAdultContent = () => {
    const next = !adultContent;
    setAdultContent(next);
    try { localStorage.setItem("paper-adult-content", next ? "on" : "off"); } catch { /* Keep this session usable. */ }
    notifySettingsChanged();
  };
  const switchRow = (id: string, title: string, hint: string) => {
    const on = enabled.includes(id);
    return <div key={id} className="flex items-center gap-4 border-t border-hair px-5 py-3.5"><div className="min-w-0 flex-1"><div className="text-[14.5px] font-medium">{title}</div><div className="mt-0.75 text-[11.5px] leading-[1.45] text-ink2">{hint}</div></div><button type="button" role="switch" aria-checked={on} aria-label={title} onClick={() => toggle(id)} className={`flex h-[26px] w-11 shrink-0 items-center rounded-full p-[3px] transition-colors ${on ? "justify-end bg-accent" : "justify-start bg-rule"}`}><span className="h-5 w-5 rounded-full bg-white shadow-sm"/></button></div>;
  };
  const segmentedRow = (title: string, hint: string, options: { id: string; label: string }[], selected: string, onSelect: (value: string) => void, disabled = false) => <div className="flex items-center gap-4 border-t border-hair px-5 py-3.5"><div className="min-w-0 flex-1"><div className="text-[14.5px] font-medium">{title}</div>{hint && <div className="mt-0.75 text-[11.5px] leading-[1.45] text-ink2">{hint}</div>}</div><div role="radiogroup" aria-label={title} className={`flex shrink-0 rounded-[10px] bg-chip p-[3px] ${disabled ? "opacity-40" : ""}`}>{options.map((option) => <button key={option.id} type="button" role="radio" aria-checked={selected === option.id} disabled={disabled} onClick={() => onSelect(option.id)} className={`rounded-lg px-3.5 py-1.5 font-mono text-[11px] uppercase tracking-[0.036em] ${selected === option.id ? "bg-surface text-ink shadow-sm" : "text-ink2"}`}>{option.label}</button>)}</div></div>;
  const section = (title: string, rows: ReactNode[]) => <section key={title} className="mt-[18px]"><h2 className="px-5 pb-[9px] font-mono text-[11px] uppercase tracking-[0.054em] text-ink2">{title}</h2><div className="border-y border-rule bg-surface">{rows}</div></section>;
  const openRow = (title: string, hint: string, onClick: () => void) => <button key={title} type="button" onClick={onClick} className="flex w-full items-center gap-4 border-t border-hair px-5 py-3.5 text-left"><span className="min-w-0 flex-1"><span className="block text-[14.5px] font-medium">{title}</span><span className="mt-0.75 block text-[11.5px] leading-[1.45] text-ink2">{hint}</span></span><span className="flex shrink-0 items-center gap-1 font-mono text-[9px] uppercase tracking-[0.08em] text-ink2">Open<Icon name="arrow-right" size={13}/></span></button>;
  const swatches = [["#9a4a2c", "Rust"], ["#2f5d50", "Pine"], ["#3d4a7a", "Indigo"], ["#727c83", "Wolf grey"], ["#6364ff", "Mastodon purple"], ["#57f287", "Discord green"], ["#1da1f2", "Twitter blue"]] as const;
  const fonts = [["system", "System", "SF on iOS, Roboto on Android"], ["inter", "Inter", ""], ["hanken", "Hanken Grotesk", "closest to Fakt Pro"], ["instrument", "Instrument Sans", "closest to Graphik"]] as const;
  const themeOptions = [{ id: "system", label: "System" }, { id: "light", label: "Light" }, { id: "dim", label: "Dim" }, { id: "dark", label: "Dark" }];
  const selectTheme = (value: string) => setPick(value as typeof pick);
  const selectRelationship = (value: string) => persistChoice("paper-relationship-highlight", value, setRelationshipHighlight);
  const moderationTitles = { interaction: "Reply and quote defaults", lists: "Moderation lists", mutes: "Muted accounts", blocks: "Blocked accounts", verification: "Verification" } as const;
  const moderationDetailTitle = moderationDetail ? moderationTitles[moderationDetail] : "Moderation.";
  const contentLabels = [
    { id: "spam", label: "Spam", hint: "Unsolicited posts sent in bulk.", default: "hide" },
    { id: "impersonation", label: "Impersonation", hint: "An account presenting itself as someone it is not.", default: "warn" },
    { id: "graphic-media", label: "Graphic media", hint: "Violent or bloody imagery.", default: "warn", adult: true },
    { id: "rude", label: "Rude", hint: "Posts written to provoke or demean rather than argue.", default: "warn" },
    { id: "ai-generated", label: "AI-generated", hint: "Images or audio produced by a generative model.", default: "warn" },
    { id: "spoiler", label: "Spoiler", hint: "Plot details for something released in the last month.", default: "warn" },
  ] as const;
  const moderationActionRow = (name: string, detail: string, on: boolean, onClick: () => void, onLabel: string, offLabel: string) => <div key={name} className="flex items-center gap-3.5 border-t border-hair px-5 py-3.5"><div className="min-w-0 flex-1"><div className="text-[14.5px] font-medium">{name}</div><div className="mt-0.5 text-[11px] text-ink2">{detail}</div></div><button type="button" onClick={onClick} className={`shrink-0 rounded-full border px-3.5 py-1.5 text-[11.5px] font-semibold ${on ? "border-rule text-ink2" : "border-accent bg-accent text-white"}`}>{on ? onLabel : offLabel}</button></div>;

  const moderationTools = [
    { id: "interaction", icon: "chat-teardrop-text", label: "Reply and quote defaults", hint: "Who can reply to a new post before you change it", count: replyDefault },
    { id: "words", icon: "sliders", label: "Keyword filters", hint: "Hide, warn, blur, dim or tag posts by word, phrase or #Tag", count: String(keywordFilterCount) },
    { id: "lists", icon: "users-three", label: "Moderation lists", hint: "Lists other people keep, applied as mutes or blocks", count: String(moderationLists.length) },
    { id: "mutes", icon: "user", label: "Muted accounts", hint: "Still there, just never in front of you. They are not told.", count: String(mutedAccounts.length) },
    { id: "blocks", icon: "prohibit", label: "Blocked accounts", hint: "No replies, no mentions, no reading each other", count: String(blockedAccounts.length) },
    { id: "verification", icon: "shield-check", label: "Verification", hint: "Which sources you trust to vouch for an identity", count: `${trustedSources.length} trusted` },
  ] as const;
  const accountDetails = {
    mutes: [["DeShawn Carter", "@deshawn.bsky.social"], ["Bossett", "@bossett.social"], ["Kenji Alvarez", "@kenji.bsky.social"]],
    blocks: [["Artwatch", "@artwatch.bsky.social"], ["DeShawn Carter", "@deshawn.bsky.social"]],
  } as const;
  const backSettingsPage = () => {
    if (page === "moderation" && moderationDetail === "lists" && selectedModerationList) setSelectedModerationList(null);
    else if (page === "moderation" && moderationDetail) setModerationDetail(null);
    else if (page === "settings") goBack("/");
    else setPage("settings");
  };
  // Reader handles its own steps, including the one back to Settings
  const settingsDepth = page === "settings" || page === "reader" ? 0
    : page === "moderation" && moderationDetail ? (moderationDetail === "lists" && selectedModerationList ? 3 : 2)
      : 1;
  useBackLayer(settingsDepth, backSettingsPage);

  // One Screen for every section. Framework7 loses track of the page if its
  // element is replaced while it's open.
  return <Screen ownHeader contentClassName="absolute inset-0 z-[7000] flex min-h-0 flex-col overflow-hidden bg-bg p-0 text-ink">{page === "reader" ? <ReaderSettingsPage onBack={() => setPage("settings")} settings={enabled} toggleSetting={toggle} /> : <SettingsOverlay title={page === "appearance" ? "Appearance." : page === "moderation" ? `${selectedModerationList ? MODERATION_LIST_CATALOG.find((item) => item.id === selectedModerationList)?.name ?? moderationDetailTitle : moderationDetailTitle}.` : "Settings."} onBack={backSettingsPage}>
    <div className="min-h-0 flex-1 overflow-y-auto">
      {page === "settings" && <>
      {section("Appearance", [openRow("Appearance", "Theme, accent, relationship highlight, typeface and display options", () => setPage("appearance"))])}
      {section("Moderation", [openRow("Moderation", "Keyword filters, muted and blocked accounts, warnings and media, content filters and labelers", () => setPage("moderation"))])}
      {section("Stories", [switchRow("story-home", "Story previews on Home", "A row of the five people you read most, with a ring when they post"), switchRow("story-feeds", "Feed previews", "Feed tiles cycle through trending tags and recent posts. Tap a tile to preview the feed.")])}
      {section("Posts", [switchRow("autoplay-video", "Autoplay video", "Plays muted inline as you scroll. Off shows a play button and waits for you."), switchRow("clip-pip", "Keep clips playing", "Leaving Clips while a video is playing moves it into the floating player instead of stopping it. Drag it anywhere.")])}
      {section("Requests", [switchRow("approve-followers", "Approve new followers", "Mastodon and other fediverse servers send a request first, and a lock shows next to your name. Bluesky has no approval, so follows there stay open.")])}
      {section("Activity alerts", [switchRow("alerts-opt-in", "Let others get alerts about me", "People can switch on a bell for your posts and replies. Off hides the bell on your profile."), segmentedRow("Who can", enabled.includes("alerts-opt-in") ? "" : "Nobody, while alerts about you are off", [{ id: "anyone", label: "Anyone" }, { id: "follows", label: "People you follow" }], alertAudience, (value) => updateChoice("paper-alert-audience", value, setAlertAudience), !enabled.includes("alerts-opt-in"))])}
      {section("Accounts you get alerts from", [["Ines Whitlock", "@ines@photog.social"], ["Wayne Tsai", "@wayne"], ["Priya Raman", "@priya"]].map(([name, handle]) => <div key={handle} className="flex items-center gap-4 border-t border-hair px-5 py-3.5"><div className="min-w-0 flex-1"><div className="text-[14.5px] font-medium">{name}</div><div className="mt-0.75 text-[11.5px] text-ink2">{handle}</div></div><button type="button" role="switch" aria-checked={!!alertAccounts[handle]} aria-label={`${name} alerts`} onClick={() => setAlertAccount(handle)} className={`flex h-[26px] w-11 shrink-0 items-center rounded-full p-[3px] ${alertAccounts[handle] ? "justify-end bg-accent" : "justify-start bg-rule"}`}><span className="h-5 w-5 rounded-full bg-white shadow-sm"/></button></div>))}
      {section("Live events", [switchRow("live-event-banners", "Live event banners", "Cards at the top of Explore while a game or event is on. They leave Explore when it ends. Muted words hide them too."), switchRow("live-hide-scores", "Hide scores until I open them", "For watching on delay. Covers banners, score posts and live event pages."), <button key="restart-live" type="button" onClick={() => { localStorage.setItem("paper-live-events-restarted-at", String(Date.now())); notifySettingsChanged(); }} className="flex w-full items-center gap-4 border-t border-hair px-5 py-3.5 text-left"><span className="min-w-0 flex-1"><span className="block text-[14.5px] font-medium">Restart live events</span><span className="mt-0.75 block text-[11.5px] leading-[1.45] text-ink2">Prototype only. Replays both games from where they were when you opened Paper.</span></span><span className="font-mono text-[9px] uppercase tracking-[0.08em] text-ink2">Restart</span></button>])}
      {section("Reader", [openRow("Reader", "Standard.site, RSS and YouTube sources, text size, and how read posts behave", () => setPage("reader"))])}
      <div className="px-5 pb-10 pt-[22px] font-mono text-[11px] tracking-[0.041em] text-ink2">Paper · built on ATProto</div>
      </>}
      {page === "appearance" && <>
      {section("Theme and type", [
        segmentedRow("Theme", "System follows your device. Dim is a softer dark for reading, Dark is near-black", themeOptions, pick, selectTheme),
        <div key="accent" className="border-t border-hair px-5 py-3.5"><div className="text-[14.5px] font-medium">Accent</div><div className="mt-0.75 text-[11.5px] text-ink2">Used for active tabs, rings and primary actions.</div><div className="mt-3.5 flex flex-wrap gap-[13px]">{swatches.map(([value, label]) => <button key={value} type="button" aria-label={label} aria-pressed={accent === value} onClick={() => setAccentColor(value)} className="grid h-7 w-7 place-items-center rounded-full text-white" style={{ background: value, boxShadow: accent === value ? `0 0 0 2px var(--surface), 0 0 0 3.5px ${value}` : undefined }}>{accent === value && <Icon name="check" size={12}/>}</button>)}</div></div>,
        segmentedRow("Relationship highlight", "Blue ring for friends (mutuals), green for accounts you follow. Shows in threads, the article carousel, Clips and Chat.", [{ id: "border", label: "Border" }, { id: "glow", label: "Glow" }, { id: "off", label: "Off" }], relationshipHighlight, selectRelationship),
        <div key="font" className="border-t border-hair px-5 py-3.5"><div className="text-[14.5px] font-medium">Interface typeface</div><div className="mt-0.75 text-[11.5px] text-ink2">Headlines stay Newsreader. This sets the chrome and post text.</div><div className="mt-[13px] grid grid-cols-2 gap-[9px]">{fonts.map(([id, label, hint]) => <button key={id} type="button" aria-pressed={font === id} onClick={() => updateChoice("paper-interface-font", id, setFont)} className={`flex min-h-[45px] flex-col gap-0.5 rounded-[11px] border px-3 py-2 text-left ${font === id ? "border-accent bg-accent/10 text-accent" : "border-rule text-ink"}`}><span className="text-[13.5px] font-semibold">{label}</span>{hint && <span className="text-[10px] text-ink2">{hint}</span>}</button>)}</div></div>,
      ])}
      {section("Display", [
        switchRow("hide-tab-bar", "Hide the tab bar while reading", "The bar slides away as you scroll down and returns on the way up"),
        switchRow("show-notes", "Show notes on profiles", "Your private notes sit under the bio. Off keeps them in the ⋯ menu as View Note."),
        switchRow("alt-profile", "Alt text on avatars and banners", "Adds an ALT badge to profile photos and banners. Tap it to read the description."),
      ])}
      <div aria-hidden="true" className="h-10" />
      </>}
      {page === "moderation" && !moderationDetail && <>
        <div className="px-5 pb-1 pt-[15px] text-[12.5px] leading-[1.5] text-ink2">Three layers, in the order they apply: who can reach you, what you never want to see, and who else gets to label things on your behalf.</div>
        {section("Your own filters", moderationTools.map((tool) => <button key={tool.id} type="button" onClick={() => tool.id === "words" ? go("/settings/keyword-filters/") : setModerationDetail(tool.id)} className="flex w-full items-center gap-3.5 border-t border-hair px-5 py-3.5 text-left"><Icon name={tool.icon} size={19} className="shrink-0 text-ink2"/><span className="min-w-0 flex-1"><span className="block text-[14.5px] font-medium">{tool.label}</span><span className="mt-0.5 block text-[11.5px] leading-[1.4] text-ink2">{tool.hint}</span></span><span className="shrink-0 font-mono text-[11px] tracking-[0.027em] text-ink2">{tool.count}</span><Icon name="arrow-right" size={13} className="shrink-0 text-ink2"/></button>))}
        {section("Warnings & media", [switchRow("expand-cw", "Expand content warnings by default", "Post bodies open on arrival. The caution chip stays."), switchRow("reveal-media", "Reveal sensitive media by default", "Skips the veil on other people’s photos, GIFs and video."), switchRow("reveal-spoilers", "Reveal hidden text automatically", "Inline spoilers arrive open. Whole-post warnings are unaffected."), switchRow("alt-always", "Always show alt text", "Descriptions print under every photo instead of sitting behind the ALT badge."), switchRow("alt-nag", "Warn me if I post without alt text", "The composer asks once before an undescribed image goes out.")])}
        {section("Content filters", [
          <div key="adult-content" className="flex items-center gap-4 border-t border-hair px-5 py-3.5"><div className="min-w-0 flex-1"><div className="text-[14.5px] font-medium">Adult content</div><div className="mt-0.75 text-[11.5px] leading-[1.45] text-ink2">Turn this on to choose how adult labels appear in your feed.</div></div><button type="button" role="switch" aria-checked={adultContent} aria-label="Adult content" onClick={chooseAdultContent} className={`flex h-[26px] w-11 shrink-0 items-center rounded-full p-[3px] transition-colors ${adultContent ? "justify-end bg-accent" : "justify-start bg-rule"}`}><span className="h-5 w-5 rounded-full bg-white shadow-sm"/></button></div>,
          ...contentLabels.map((label) => {
            const locked = "adult" in label && label.adult && !adultContent;
            const value = locked ? "hide" : labelPreferences[label.id] ?? label.default;
            return segmentedRow(label.label, locked ? "Hidden while adult content is off." : label.hint, [{ id: "ignore", label: "Off" }, { id: "warn", label: "Warn" }, { id: "hide", label: "Hide" }], value, (next) => chooseLabelPreference(label.id, next as "ignore" | "warn" | "hide"), locked);
          }),
          <p key="content-filter-note" className="border-t border-hair px-5 py-2.5 text-[11.5px] leading-[1.5] text-ink2">Warn keeps the post behind a cover you can open. Hide takes it out of the feed entirely.</p>,
        ])}
        {section("Labelers", [openRow("Labelers", "Choose which labelers apply to your feed and what their labels do", () => go("/labelers/"))])}
      </>}
      {page === "moderation" && moderationDetail && <>
        {moderationDetail === "interaction" && <>
          <div className="px-5 pb-3 pt-[15px] text-[12.5px] leading-[1.5] text-ink2">The setting every new post starts with. You can still change it per post in the composer, and after it is out.</div>
          {section("Default replies", [
            ...[["Anyone", "No restriction"], ["People you follow", "Plus anyone you mention"], ["Mentioned only", "Nobody else can reply"], ["Nobody", "Quotes still allowed"]].map(([name, detail]) => <button key={name} type="button" aria-pressed={replyDefault === name} onClick={() => updateChoice("paper-reply-default", name, setReplyDefault)} className="flex w-full items-center gap-4 border-t border-hair px-5 py-3.5 text-left"><span className="min-w-0 flex-1"><span className="block text-[14.5px] font-medium">{name}</span><span className="mt-0.5 block text-[11.5px] text-ink2">{detail}</span></span><span className={`rounded-full border px-3 py-1 font-mono text-[10px] uppercase tracking-wider ${replyDefault === name ? "border-accent bg-accent text-white" : "border-rule text-ink2"}`}>{replyDefault === name ? "Default" : "Use"}</span></button>),
          ])}
        </>}
        {moderationDetail === "lists" && !selectedModerationList && <>
          <div className="px-5 pb-3 pt-[15px] text-[12.5px] leading-[1.5] text-ink2">Anyone can publish a list. Subscribing applies it to your account only, and you can leave at any time.</div>
          <div className="border-y border-rule bg-surface">
            {MODERATION_LIST_CATALOG.map((list) => {
              const active = moderationLists.includes(list.name);
              const status = active ? list.mode === "Block" ? "Blocked" : "Muted" : "Not applied";
              return <button key={list.id} type="button" onClick={() => setSelectedModerationList(list.id)} className="w-full border-t border-hair px-5 py-[15px] text-left first:border-t-0">
                <span className="flex items-start gap-3.25">
                  <span className="grid h-[46px] w-[46px] shrink-0 place-items-center rounded-[13px] border border-rule bg-chip text-ink2"><Icon name="list-bullets" size={19}/></span>
                  <span className="min-w-0 flex-1"><span className="block font-serif text-[18px] font-semibold tracking-[-0.01em]">{list.name}</span><span className="mt-0.5 block truncate font-mono text-[11px] tracking-[0.023em] text-ink2">Moderation list by {list.by === "you" ? "you" : list.by} · {list.count.toLocaleString("en-GB")} accounts</span></span>
                  <span className={`mt-1 shrink-0 font-mono text-[11px] uppercase tracking-[0.032em] ${active ? "text-accent" : "text-ink2"}`}>{status}</span>
                </span>
                <span className="mt-2 block text-[13px] leading-[1.5] text-ink2">{list.description}</span>
              </button>;
            })}
          </div>
        </>}
        {moderationDetail === "lists" && selectedModerationList && (() => {
          const list = MODERATION_LIST_CATALOG.find((item) => item.id === selectedModerationList);
          if (!list) return null;
          const active = moderationLists.includes(list.name);
          const actionLabel = active ? list.mode === "Block" ? "Unblock list" : "Unmute list" : `${list.mode} list`;
          return <>
            <p className="px-5 pb-3 pt-[15px] text-[12.5px] leading-[1.5] text-ink2">{list.mine ? "Only you can edit this list. Applying it affects your feed alone — the people on it are never told." : `Kept by ${list.by}. You can apply or drop it, but the membership is theirs to change.`}</p>
            <section className="mx-5 rounded-[18px] border border-rule bg-surface p-4">
              <div className="flex items-center gap-3.5"><span className="grid h-[70px] w-[70px] shrink-0 place-items-center rounded-[17px] border border-rule bg-chip text-ink2"><Icon name="list-bullets" size={25}/></span><span className="min-w-0 flex-1"><span className="block font-serif text-[21px] font-semibold leading-tight">{list.name}</span><span className="mt-1 block font-mono text-[11px] text-ink2">Moderation list by {list.by}</span></span></div>
              <p className="mt-3 text-[13px] leading-[1.5] text-ink2">{list.description}</p>
              <button type="button" onClick={() => toggleStoredValue("paper-moderation-lists", moderationLists, setModerationLists, list.name)} className={`mt-4 w-full rounded-full border px-4 py-2.5 text-[13px] font-semibold ${active ? "border-rule bg-transparent text-ink2" : "border-accent bg-accent text-white"}`}>{actionLabel}</button>
            </section>
            <p className="px-5 pt-3 text-[11.5px] leading-[1.5] text-ink2">{list.count.toLocaleString("en-GB")} accounts · {list.mode} list</p>
            <h2 className="px-5 pb-2 pt-5 font-mono text-[11px] uppercase tracking-[0.054em] text-ink2">Accounts in this list</h2>
            <div className="border-y border-rule bg-surface">{list.people.map(([name, handle, tags]) => <div key={handle} className="flex items-center gap-3 border-t border-hair px-5 py-3 first:border-t-0"><Avatar name={name} src={designAvatar(handle)} size={34}/><span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-medium">{name}</span><span className="block truncate font-mono text-[11px] text-ink2">{handle}</span>{tags.map((tag) => <span key={tag} className="mt-1 inline-flex rounded-full border border-hair bg-chip px-2 py-1 font-mono text-[9.5px] uppercase tracking-[0.027em] text-ink2">{tag}</span>)}</span></div>)}</div>
          </>;
        })()}
        {(moderationDetail === "mutes" || moderationDetail === "blocks") && <>
          <div className="px-5 pb-3 pt-[15px] text-[12.5px] leading-[1.5] text-ink2">{moderationDetail === "mutes" ? "Muting is private and reversible. Their posts stop appearing; your replies to each other still work." : "Blocking is visible to them and cuts both directions. Existing replies collapse to a notice."}</div>
          {section(moderationDetail === "mutes" ? "Muted accounts" : "Blocked accounts", accountDetails[moderationDetail].map(([name, handle]) => {
            const key = moderationDetail === "mutes" ? "paper-muted-accounts" : "paper-blocked-accounts";
            const values = moderationDetail === "mutes" ? mutedAccounts : blockedAccounts;
            const setter = moderationDetail === "mutes" ? setMutedAccounts : setBlockedAccounts;
            const active = values.includes(handle);
            return moderationActionRow(name, handle, active, () => toggleStoredValue(key, values, setter, handle), moderationDetail === "mutes" ? "Unmute" : "Unblock", moderationDetail === "mutes" ? "Mute" : "Block");
          }))}
        </>}
        {moderationDetail === "verification" && <>
          <div className="px-5 pb-3 pt-[15px] text-[12.5px] leading-[1.5] text-ink2">Paper checks a link back from the domain itself. Trusted sources can vouch for accounts they host.</div>
          {section("Trusted sources", [moderationActionRow("The Longshore Review", "thelongshore.org · vouches for 9 accounts", trustedSources.includes("The Longshore Review"), () => toggleStoredValue("paper-trusted-verification-sources", trustedSources, setTrustedSources, "The Longshore Review"), "Trusted", "Trust"), moderationActionRow("Harbour Review", "harbourreview.org · vouches for 4 accounts", trustedSources.includes("Harbour Review"), () => toggleStoredValue("paper-trusted-verification-sources", trustedSources, setTrustedSources, "Harbour Review"), "Trusted", "Trust"), moderationActionRow("Photog Social", "photog.social · not trusted", trustedSources.includes("Photog Social"), () => toggleStoredValue("paper-trusted-verification-sources", trustedSources, setTrustedSources, "Photog Social"), "Trusted", "Trust")])}
        </>}
      </>}
    </div>
  </SettingsOverlay>}</Screen>;
}

export function ConnectionsPage() {
  const [sources, setSources] = useState<string[]>(getLivePulseSources);
  const [hiddenSources, setHiddenSources] = useState<string[]>(getLivePulseHiddenSources);
  const [category, setCategory] = useState<string | null>(null);
  const [enabled, setEnabled] = useState(() => localStorage.getItem("paper-livepulse-enabled") !== "off");
  const [layout, setLayout] = useState(() => localStorage.getItem("paper-livepulse-layout") ?? "card");
  const [prefsOn, setPrefsOn] = useState<Record<string, boolean>>(() => Object.fromEntries(["paper-livepulse-beside-posts", "paper-livepulse-pause-after-post", "paper-livepulse-history"].map((key) => [key, localStorage.getItem(key) !== "off"])));
  const catalog = [
    { title: "Music", icon: "music-note", verb: "Listening to", services: ["Spotify", "Apple Music", "SoundCloud", "YouTube Music", "Last.fm"], description: "Tracks you play show as a pulse with the artwork and artist. Scrobbling services report a minute or so behind live playback.", note: "All five expose a now-playing or recently-played endpoint. Apple Music needs a MusicKit token, which the app refreshes in the background." },
    { title: "Gaming", icon: "game-controller", verb: "Playing", services: ["Steam", "Xbox", "PlayStation Network", "Nintendo Switch", "Twitch"], description: "Whatever you launch appears with its cover art and session length, the same way Discord reads an open game.", note: "Steam, Xbox and Twitch publish presence directly. PlayStation reports through its profile API with a short delay. Nintendo has no public presence API, so Switch activity has to be added by hand." },
    { title: "Film & TV", icon: "tv", verb: "Watching", services: ["Plex", "Jellyfin", "Trakt", "Letterboxd", "YouTube", "Netflix"], description: "Films and episodes you are part way through, with the poster and how far in you are.", note: "Plex, Jellyfin and Trakt report live sessions. Letterboxd and YouTube report after the fact. Netflix, Prime and Disney+ have no public playback API — those can be logged through Trakt instead." },
    { title: "Podcasts and books", icon: "microphone", verb: "Listening to", services: ["Pocket Casts", "Overcast", "Audible", "StoryGraph"], description: "Episodes and audiobooks in progress, with the chapter or episode title rather than a timestamp.", note: "Pocket Casts and Overcast sync playback position. Audible and StoryGraph report progress, not live position, so the pulse updates when you pause." },
  ];
  const serviceDetails: Record<string, { icon: string; color: string; account?: string; manual?: string }> = {
    Spotify: { icon: "music-note", color: "#1db954", account: "nellharrow" },
    "Apple Music": { icon: "music-note", color: "#fa2d48", account: "Nell" },
    SoundCloud: { icon: "waveform", color: "#ff5500" }, "YouTube Music": { icon: "play", color: "#ff0033" }, "Last.fm": { icon: "chart-bar", color: "#b90000" },
    Steam: { icon: "game-controller", color: "#66c0f4", account: "nellh" }, Xbox: { icon: "game-controller", color: "#107c10" }, "PlayStation Network": { icon: "game-controller", color: "#0070d1" }, "Nintendo Switch": { icon: "game-controller", color: "#e60012", manual: "No public presence API — add manually" }, Twitch: { icon: "play-circle", color: "#9146ff" },
    Plex: { icon: "tv", color: "#e5a00d", account: "nell" }, Jellyfin: { icon: "tv", color: "#aa5cc3" }, Trakt: { icon: "tv", color: "#ed1c24" }, Letterboxd: { icon: "play-circle", color: "#00e054" }, YouTube: { icon: "play", color: "#ff0033" }, Netflix: { icon: "tv", color: "#e50914", manual: "No public API — log through Trakt" },
    "Pocket Casts": { icon: "microphone", color: "#f43e37", account: "nell" }, Overcast: { icon: "waveform", color: "#fc7e0f" }, Audible: { icon: "headphones", color: "#f8991c" }, StoryGraph: { icon: "book-open-text", color: "#41a05d" },
  };
  const livePreview: Record<string, { title: string; meta: string; icon: string; hue: number }> = {
    Spotify: { title: "An Ending (Ascent) — Brian Eno", meta: "1:12 / 4:21", icon: "music-note", hue: 208 },
    Steam: { title: "Outer Wilds · Giant’s Deep", meta: "Since 18:04 — 2h 14m", icon: "game-controller", hue: 268 },
  };
  const providerFavicons: Record<string, string> = {
    Spotify: designFavicon("open.spotify.com"),
    "Apple Music": designFavicon("music.apple.com"),
    "YouTube Music": designFavicon("youtube.com"),
    YouTube: designFavicon("youtube.com"),
  };
  const selectedCategory = catalog.find((item) => item.title === category);
  useBackLayer(!!selectedCategory, () => setCategory(null));
  useEffect(() => subscribeLivePulse(() => { setSources(getLivePulseSources()); setHiddenSources(getLivePulseHiddenSources()); }), []);
  const toggleSource = (source: string) => setSources(toggleLivePulseSource(source));
  const toggleSourceVisibility = (source: string) => setHiddenSources(toggleLivePulseSourceVisibility(source));
  const select = (key: string, value: string, setter: (value: string) => void) => {
    setter(value);
    try { localStorage.setItem(key, value); } catch { /* Keep this session usable. */ }
    window.dispatchEvent(new Event("paper-livepulse-change"));
  };
  if (selectedCategory) return <PageFrame title={selectedCategory.title} onBack={() => setCategory(null)}>
    <p className="px-5 pb-3 pt-2 text-[13px] leading-[1.5] text-ink2">{selectedCategory.description}</p>
    <h2 className="px-5 pb-2 pt-3 font-mono text-[10px] uppercase tracking-wider text-ink2">Accounts</h2>
    <div className="divide-y divide-hair border-y border-rule bg-surface">{selectedCategory.services.map((source) => {
      const connected = sources.includes(source);
      const hidden = hiddenSources.includes(source);
      const detail = serviceDetails[source];
      const favicon = providerFavicons[source];
      return <article key={source} className="border-t border-hair first:border-t-0">
        <div className="flex min-h-[62px] items-center gap-3 px-5"><span className="grid h-[34px] w-[34px] shrink-0 place-items-center overflow-hidden rounded-[9px]" style={{ backgroundColor: connected ? `${detail.color}26` : "var(--chip)", color: connected ? detail.color : "var(--ink2)" }}>{favicon ? <img src={favicon} alt="" width={34} height={34} className="h-full w-full object-contain p-1"/> : <Icon name={detail.icon} size={17}/>}</span><span className="min-w-0 flex-1"><span className="block text-[14.5px] font-medium">{source}</span><span className="mt-0.5 block truncate text-[11.5px] text-ink2">{detail.manual ?? (connected ? `Connected as ${detail.account ?? "nell"}` : "Not connected")}</span></span><button type="button" disabled={!!detail.manual} aria-pressed={connected} onClick={() => toggleSource(source)} className={`min-h-[34px] shrink-0 rounded-full border px-3.5 text-[12px] font-semibold ${connected || detail.manual ? "border-rule bg-transparent text-ink2" : "border-accent bg-accent text-white"} disabled:cursor-default`}>{detail.manual ? "Manual" : connected ? "Disconnect" : "Connect"}</button></div>
        {connected && !detail.manual && <button type="button" aria-pressed={!hidden} onClick={() => toggleSourceVisibility(source)} className="flex min-h-[34px] items-center gap-2.5 px-[68px] pb-2.5 text-left"><Icon name={hidden ? "circle" : "check-circle"} filled={!hidden} size={14} className={!hidden ? "text-accent" : "text-ink2"}/><span className="text-[11.5px] text-ink2">{hidden ? "Hidden from LivePulse" : "Included in LivePulse"}</span></button>}
      </article>;
    })}</div>
    <p className="px-5 pb-8 pt-4 font-mono text-[10px] leading-[1.5] text-ink2">{selectedCategory.note}</p>
  </PageFrame>;

  const setEnabledState = () => {
    const next = !enabled;
    setEnabled(next);
    try { localStorage.setItem("paper-livepulse-enabled", next ? "on" : "off"); } catch { /* Keep this session usable. */ }
    window.dispatchEvent(new Event("paper-livepulse-change"));
  };
  const prefs = [
    ["paper-livepulse-beside-posts", "Show beside my posts", "A small pulse line under your name in the timeline", "list-bullets"],
    ["paper-livepulse-pause-after-post", "Pause while I post", "Hides the pulse for an hour after you publish", "pause"],
    ["paper-livepulse-history", "Keep an Activity tab", "Adds an Activity tab to your profile", "clock-countdown"],
  ];
  const liveRows = sources.filter((source) => !hiddenSources.includes(source) && !!livePreview[source]).map((source) => ({ source, ...livePreview[source] }));
  return <PageFrame title="Connections">
    <section className="mx-4 mt-2 rounded-[18px] border border-rule bg-surface p-4">
      <div className="flex items-start gap-3"><span className={`mt-0.5 grid h-[34px] w-[34px] shrink-0 place-items-center rounded-full ${enabled ? "bg-accent/10 text-accent" : "bg-chip text-ink2"}`}><span className={`h-[9px] w-[9px] rounded-full ${enabled ? "animate-pulse bg-accent" : "bg-ink2"}`}/></span><span className="min-w-0 flex-1"><span className="block font-serif text-[19px] font-semibold leading-tight">LivePulse</span><span className="mt-1 block text-[12px] leading-[1.5] text-ink2">Share what you are playing, watching or listening to. Anything live stacks on your profile; each row clears a few minutes after you stop.</span></span><button type="button" role="switch" aria-checked={enabled} aria-label="Enable LivePulse" onClick={setEnabledState} className={`mt-1 flex h-[27px] w-11 shrink-0 items-center rounded-full p-[3px] transition-colors ${enabled ? "justify-end bg-accent" : "justify-start bg-rule"}`}><span className="h-[21px] w-[21px] rounded-full bg-white shadow-sm"/></button></div>
      {enabled && liveRows.length > 0 && <div className="mt-3 overflow-hidden rounded-[14px] border border-hair bg-chip/50">{liveRows.map((row, index) => <div key={row.source} className={`flex items-center gap-3 px-3 py-3 ${index ? "border-t border-hair" : ""}`}><span className="relative grid h-11 w-11 shrink-0 place-items-center rounded-[9px] bg-[linear-gradient(145deg,#657d8d,#35454f)] text-white"><Icon name={row.icon} size={18}/><span className="absolute -bottom-1 -right-1 grid h-[17px] w-[17px] place-items-center rounded-full border border-surface bg-surface text-accent"><Icon name={row.icon} size={10}/></span></span><span className="min-w-0 flex-1"><span className="block truncate text-[11.5px] text-ink2">{row.source === "Spotify" ? "Listening to Spotify" : "Playing Outer Wilds"}</span><span className="block truncate text-[14.5px] font-semibold">{row.title}</span><span className="block truncate font-mono text-[10.5px] text-ink2">{row.meta}</span></span><span className="flex h-[9px] items-end gap-[2px]" aria-label="Live activity"><i className="h-2 w-0.5 animate-pulse rounded bg-accent"/><i className="h-[9px] w-0.5 animate-pulse rounded bg-accent [animation-delay:120ms]"/><i className="h-1.5 w-0.5 animate-pulse rounded bg-accent [animation-delay:240ms]"/></span></div>)}</div>}
    </section>
    <h2 className="px-5 pb-2 pt-5 font-mono text-[10px] uppercase tracking-wider text-ink2">Sources</h2>
    <div className="divide-y divide-hair border-y border-rule bg-surface">{catalog.map((item) => { const count = item.services.filter((source) => sources.includes(source)).length; return <button key={item.title} type="button" onClick={() => setCategory(item.title)} className={`flex min-h-[58px] w-full items-center gap-3 px-5 text-left ${enabled ? "" : "opacity-50"}`}><span className={`grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[9px] ${count ? "bg-accent/10 text-accent" : "bg-chip text-ink2"}`}><Icon name={item.icon} size={17}/></span><span className="min-w-0 flex-1"><span className="block text-[14px] font-medium">{item.title}</span><span className="block truncate text-[11px] text-ink2">{count ? `${item.verb} ${count} connected` : "Nothing connected"}</span></span>{count > 0 && <span className="font-mono text-[9px] uppercase tracking-wide text-ink2">{count} linked</span>}<Icon name="caret-right" size={14} className="text-ink2"/></button>; })}</div>
    <h2 className="px-5 pb-2 pt-5 font-mono text-[10px] uppercase tracking-wider text-ink2">Visibility</h2>
    <div className="border-y border-rule bg-surface px-5 py-3.5"><div className="flex items-start gap-3"><Icon name="squares-four" size={17} className="mt-0.5 text-ink2"/><span className="min-w-0 flex-1"><span className="block text-[14px] font-medium">Presence layout</span><span className="mt-1 block text-[11px] leading-[1.45] text-ink2">Stacked shows every live source at once. Carousel cycles one at a time.</span></span></div><div className="mt-3 flex gap-1 rounded-[11px] bg-chip p-[3px]">{[["stack", "Stacked"], ["card", "Carousel"]].map(([id, label]) => <button key={id} type="button" aria-pressed={layout === id} onClick={() => select("paper-livepulse-layout", id, setLayout)} className={`flex-1 rounded-lg px-2 py-2 text-[12px] font-medium ${layout === id ? "bg-surface text-ink shadow-sm" : "text-ink2"}`}>{label}</button>)}</div></div>
    <div className="mt-2 divide-y divide-hair border-y border-rule bg-surface">{prefs.map(([key, title, detail, icon]) => { const active = prefsOn[key] ?? true; return <button key={key} type="button" aria-pressed={active} onClick={() => select(key, active ? "off" : "on", () => setPrefsOn((current) => ({ ...current, [key]: !active })))} className="flex min-h-[60px] items-center gap-3 px-5 text-left"><Icon name={icon} size={17} className="shrink-0 text-ink2"/><span className="min-w-0 flex-1"><span className="block text-[13px] font-medium">{title}</span><span className="mt-0.5 block text-[11px] text-ink2">{detail}</span></span><span className={`relative h-[24px] w-10 rounded-full ${active ? "bg-accent" : "bg-rule"}`}><span className={`absolute top-[3px] h-[18px] w-[18px] rounded-full bg-white transition-all ${active ? "left-[19px]" : "left-[3px]"}`}/></span></button>; })}</div>
    <p className="px-5 pb-8 pt-4 font-mono text-[10px] leading-[1.5] text-ink2">Activity stays on your device until LivePulse publishes it. Disconnecting a source removes its history from your profile straight away.</p>
  </PageFrame>;
}
