import { LanguageRow } from "./LanguageRow";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { STORY_PEOPLE_SETTING, useStoryPeople } from "../../lib/api/stories";
import { useEffect, useMemo, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import Avatar from "../../components/ui/Avatar";
import { setKnownToFeeds, useKnownToFeeds } from "../../lib/knownToFeeds";
import Icon from "../../components/ui/Icon";
import PageHeader from "../../components/Pageheader";
import PostCard from "../../components/PostCard";
import PostList from "../../components/PostList";
import { KeepsPosts } from "../../lib/leaving";
import { usePostStyle } from "../../lib/postStyle";
import Screen from "../../components/Screen";
import { go, openPost } from "../../lib/nav";
import { useSavedPosts } from "../../lib/savedPosts";
import { useLiveSavedPosts } from "../../lib/api/bookmarks";
import { readApiSession, useSignedInUserId } from "../../lib/api/session";
import AlertsSettings from "./AlertsSettings";
import AuthorCreditSettings from "./AuthorCreditSettings";
import IntelligenceSettings from "./IntelligenceSettings";
import TranslationSettings from "./TranslationSettings";
import ChatEncryptionSettings from "./ChatEncryptionSettings";
import { readKeywordFilters } from "../../lib/api/keywordFilterSync";
import { usePodModeration } from "../../lib/api/moderation";
import { useInboxNews } from "../../lib/moderationInbox";
import ModerationInbox from "./ModerationInbox";
import TasteChoices from "./TasteChoices";
import { usePodModerationLists } from "../../lib/api/moderationLists";
import { PodModerationListEditor, PodModerationListsOverview } from "./PodModerationLists";
import { ContentFilterRows, PodLabelsNotice, WarningsMediaRows } from "./ContentLabelSettings";
import NotificationRows from "./NotificationSettings";
import { useContentLabelSettings } from "../../lib/api/contentLabels";
import { posts } from "../../mocks/posts";
import { designAvatar, designFavicon } from "../../lib/designAssets";
import { getPlatform } from "../../lib/platform";
import { useTheme } from "../../theme/themeContext";
import { getLivePulseHiddenSources, getLivePulseSources, subscribeLivePulse, toggleLivePulseSource, toggleLivePulseSourceVisibility } from "../../lib/livePulse";
import { notifySettingsChanged, storeSetting } from "../../lib/settings";
import { accountCount } from "../../lib/i18n/counts";
import { knownLimit, QUOTE_LIMITS, REPLY_LIMITS } from "../../lib/postLimits";
import { named } from "../../lib/i18n/named";

function PageFrame({ title, children, onBack }: { title: string; children: ReactNode; onBack?: () => void }) {
  return (
    <Screen ownHeader>
      {onBack ? <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-hair bg-bg/90 px-4 pb-2.5 pt-[calc(env(safe-area-inset-top)+12px)] backdrop-blur"><button type="button" aria-label={t`Back to connections`} onClick={onBack} className="grid h-8.5 w-8.5 place-items-center rounded-full bg-chip"><Icon name="arrow-left" size={18}/></button><span className="font-mono text-[11px] uppercase tracking-wider text-ink2">{title}</span></header> : <PageHeader title={title} />}
      {children}
    </Screen>
  );
}

function SettingsOverlay({ title, onBack, children, titleSize = 23 }: { title: string; onBack: () => void; children: ReactNode; titleSize?: 21 | 23 }) {
  const ios = getPlatform() === "ios";
  return (
    <Screen ownHeader contentClassName="absolute inset-0 z-[7000] flex min-h-0 flex-col overflow-hidden bg-bg p-0 text-ink">
      <div aria-hidden="true" className="shrink-0" style={{ height: ios ? 50 : 34 }} />
      <header className="relative flex shrink-0 items-center gap-3 border-b border-rule bg-surface px-[18px] pb-[13px] pt-[6px]">
        <button type="button" aria-label={t`Back`} onClick={onBack} className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-rule bg-transparent">
          <Icon name="arrow-left" size={14} />
        </button>
        <h1 className="pointer-events-none absolute left-16 right-16 top-1/2 -translate-y-1/2 overflow-hidden text-ellipsis whitespace-nowrap text-center font-serif font-semibold tracking-[-0.02em]" style={{ fontSize: titleSize }}>
          {title}
        </h1>
      </header>
      {children}
    </Screen>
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

// Signed in, the Pod's filters; signed out, the device's (6 samples until the screen is first opened).
function countKeywordFilters() {
  if (readApiSession()) return readKeywordFilters().length;
  try {
    const stored: unknown = JSON.parse(localStorage.getItem("paper-keyword-filters") ?? "null");
    return Array.isArray(stored) ? stored.length : 6;
  } catch { return 6; }
}

function readStoredStringSet(key: string, fallback: string[]) {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : fallback;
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
  { id: "pubs", label: "Standard.site", icon: "book-open-text", intro: t`Standard.site subscriptions are records on your ATProto account, so they follow you to any app.` },
  { id: "rss", label: t`RSS feeds`, icon: "rss", intro: t`A short, hand-kept list of feeds that suit the people on Paper. Nobody pays to be here.` },
  { id: "yt", label: t`YouTube channels`, icon: "youtube", intro: t`A short, hand-kept list of channels that suit the people on Paper. Nobody pays to be here.` },
  { id: "fedi", label: t`Fediverse publications`, icon: "fediverse", intro: t`Blogs on WriteFreely, Ghost, WordPress and other Fediverse platforms publish full articles.` },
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
  const title = screen.kind === "main" ? t`Reader.` : screen.kind === "text" ? t`Text size & style.` : screen.kind === "entry" ? selectedEntry?.name ?? selectedGroup?.label ?? t`Reader` : `${selectedGroup?.label ?? t`Reader`}.`;
  const goBack = () => {
    if (screen.kind === "entry") setScreen({ kind: "source", source: screen.source });
    else if (screen.kind !== "main") setScreen({ kind: "main" });
    else onBack();
  };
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
    ? [["mine", t`Subscribed`], ["following", t`Following`], ["popular", t`Popular`], ["picks", t`Picks`]]
    : [["mine", selectedGroup?.id === "yt" ? t`My channels` : selectedGroup?.id === "fedi" ? t`Mine` : t`My feeds`], ["find", t`Find`], ["picks", t`Picks`]];
  const searchPlaceholder = selectedGroup?.id === "pubs"
    ? ({ mine: t`Search your subscriptions`, following: t`Search people you follow`, popular: t`Search popular publications`, picks: t`Search Paper’s picks` } as Record<string, string>)[tab]
    : selectedGroup?.id === "yt" ? t`Channel name or address` : selectedGroup?.id === "fedi" ? t`@blog@example.com or a website` : t`Website, feed address or topic`;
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
        <p className="px-5 pt-[15px] text-[12.5px] leading-[1.5] text-ink2"><Trans>Long-form from Standard.site publications, RSS feeds and YouTube channels, read in one place with the same text settings.</Trans></p>
        <section className="mt-5"><h2 className="px-5 pb-[9px] font-mono text-[11px] uppercase tracking-[0.054em] text-ink2"><Trans>Sources</Trans></h2><div className="border-y border-rule bg-surface">{READER_SOURCE_GROUPS.map((group) => <button key={group.id} type="button" onClick={() => { setTab("mine"); setQuery(""); setScreen({ kind: "source", source: group.id }); }} className="flex min-h-12 w-full items-center gap-3.5 border-t border-hair px-5 py-[11px] text-left first:border-t-0"><Icon name={group.icon} size={19} className="w-[22px] shrink-0 text-ink2"/><span className="min-w-0 flex-1 text-[14.5px] font-medium">{group.label}</span><span className="font-mono text-[11px] text-ink2">{sourceCount(group.id)}</span><Icon name="arrow-right" size={13} className="text-ink2"/></button>)}</div><p className="px-5 pt-2.5 text-[11.5px] leading-[1.5] text-ink2"><Trans>Standard.site subscriptions stay on your ATProto account. RSS, YouTube and Fediverse subscriptions stay private to you and sync with {ios ? "iCloud" : t`your Google account`}.</Trans></p></section>
        <section className="mt-5"><h2 className="px-5 pb-[9px] font-mono text-[11px] uppercase tracking-[0.054em] text-ink2"><Trans>Reading</Trans></h2><div className="border-y border-rule bg-surface">
          <button type="button" onClick={() => setScreen({ kind: "text" })} className="flex min-h-12 w-full items-center gap-3.5 border-t border-hair px-5 py-[11px] text-left"><Icon name="text-aa" size={19} className="w-[22px] shrink-0 text-ink2"/><span className="min-w-0 flex-1 text-[14.5px] font-medium"><Trans>Text size &amp; style</Trans></span><Icon name="arrow-right" size={13} className="text-ink2"/></button>
          {switchRow("reader-mark-read", t`Mark as read when opened`, "")}
          {switchRow("reader-images", t`Show images in lists`, "")}
          {switchRow("reader-keep-read", t`Keep read posts in a feed`, t`Off hides them once you have opened them`)}
          {switchRow("thread-summaries", t`Thread summaries`, t`A written synopsis of the argument above long threads`)}
          {switchRow("reader-links", t`Open links in the Reader`, t`Off opens them in your browser`)}
        </div></section>
        <section className="mt-5"><h2 className="px-5 pb-[9px] font-mono text-[11px] uppercase tracking-[0.054em] text-ink2"><Trans>Import &amp; export</Trans></h2><div className="border-y border-rule bg-surface"><button type="button" onClick={() => setIoMessage(t`Choose an .opml file from ${ios ? t`Files` : t`your device`} to add its feeds.`)} className="flex min-h-12 w-full items-center gap-3.5 border-t border-hair px-5 py-[11px] text-left"><Icon name="tray-down" size={19} className="w-[22px] shrink-0 text-ink2"/><span className="flex-1 text-[14.5px] font-medium text-accent"><Trans>Import OPML…</Trans></span><Icon name="arrow-right" size={13} className="text-ink2"/></button><button type="button" onClick={() => setIoMessage(t`Exported ${sourceCount("rss") + sourceCount("yt")} feeds as paper-feeds.opml.`)} className="flex min-h-12 w-full items-center gap-3.5 border-t border-hair px-5 py-[11px] text-left"><Icon name="tray-up" size={19} className="w-[22px] shrink-0 text-ink2"/><span className="flex-1 text-[14.5px] font-medium text-accent"><Trans>Export OPML…</Trans></span><Icon name="arrow-right" size={13} className="text-ink2"/></button></div><p role={ioMessage ? "status" : undefined} className="px-5 pt-2.5 text-[11.5px] leading-[1.5] text-ink2">{ioMessage || t`OPML is the file other readers use. Importing adds feeds and never removes any.`}</p></section>
      </>}
      {screen.kind === "source" && selectedGroup && <>
        <div className="px-4 pt-[14px]">{tabs(sourceTabs)}</div>
        {(selectedGroup.id === "pubs" || tab === "find") && <label className="mx-4 mt-3 flex h-10 items-center gap-2 rounded-full bg-chip px-3.5 text-ink2"><Icon name="magnifying-glass" size={15}/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={searchPlaceholder} className="min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-ink2"/></label>}
        {(tab === "picks" || selectedGroup.id === "fedi" && tab === "find") && <p className="px-5 pt-[15px] text-[12.5px] leading-[1.5] text-ink2">{selectedGroup.id === "fedi" && tab === "find" ? t`Blogs on WriteFreely, Ghost, WordPress and other Fediverse platforms publish full articles. Paste a handle or the blog’s address.` : selectedGroup.intro}</p>}
        {selectedGroup.id === "pubs" && tab !== "mine" && visibleEntries.length > 0 && <h2 className="mt-5 px-5 font-mono text-[11px] uppercase tracking-[0.054em] text-ink2">{({ following: t`From people you follow`, popular: t`Most subscribed this month`, picks: t`Paper’s picks` } as Record<string, string>)[tab]}</h2>}
        {visibleEntries.length > 0 ? <div className="mt-2 border-y border-rule bg-surface">{visibleEntries.map((entry) => {
          const isOn = subscriptions.includes(entry.id);
          const favicon = readerFavicon(selectedGroup.id, entry);
          const initial = entry.name.replace(/^the\s+/i, "").charAt(0).toUpperCase();
          const identity = <><span className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-[10px] border border-rule font-serif text-[22px] font-semibold text-white" style={{ backgroundColor: entry.hue ?? "#5c6771" }}>{favicon ? <img src={favicon} alt="" width={44} height={44} className="h-full w-full bg-surface object-contain p-1.5"/> : initial}</span><span className="min-w-0 flex-1"><span className="block truncate text-[14.5px] font-semibold text-ink">{entry.name}</span><span className="block truncate font-mono text-[11px] text-ink2">{entry.host}</span>{entry.latest && <span className="mt-1 block truncate text-[11.5px] text-ink2">{selectedGroup.id === "pubs" ? t`Latest: ${entry.latest}` : t`By ${entry.by ?? entry.name} · ${entry.rate ?? ""}`}</span>}</span></>;
          return <article key={entry.id} className="flex items-center gap-3 border-t border-hair px-5 py-3.5 first:border-t-0">
            {selectedGroup.id === "pubs" ? <div className="flex min-w-0 flex-1 items-center gap-3">{identity}</div> : <button type="button" onClick={() => setScreen({ kind: "entry", source: selectedGroup.id, id: entry.id })} className="flex min-w-0 flex-1 items-center gap-3 text-left">{identity}</button>}
            <button type="button" aria-pressed={isOn} onClick={() => toggleSubscription(entry.id)} className={`shrink-0 rounded-full border px-3.5 py-1.75 text-[12.5px] font-semibold tracking-[-0.005em] ${isOn ? "border-rule bg-transparent text-ink2" : "border-accent bg-accent text-white"}`}>{isOn ? t`Subscribed` : t`Subscribe`}</button>
          </article>;
        })}</div> : <div className="flex flex-col items-center gap-3 px-9 pt-[90px] text-center"><Icon name={tab === "mine" ? selectedGroup.id === "yt" ? "youtube" : "rss" : "magnifying-glass"} size={34} className="text-ink2"/><p className="max-w-[280px] text-[13.5px] leading-[1.5] text-ink2">{selectedGroup.id === "pubs" && query ? t`No publications matched “${query}”.` : selectedGroup.id === "pubs" ? t`You haven’t subscribed to any publications yet. Start with the ones people you follow write.` : tab === "mine" && selectedGroup.id === "yt" ? t`No channels yet. Find one by name or paste a channel address.` : tab === "mine" && selectedGroup.id === "fedi" ? t`No publications yet. Paste a blog’s Fediverse handle, like @journal@coastwriters.blog.` : tab === "mine" ? t`No feeds yet. Find one by address or topic, or start from Paper’s picks.` : query ? t`Nothing matched “${query}”. Paste the full address and Paper will look for its feed.` : selectedGroup.id === "yt" ? t`Type a channel name or paste its address.` : t`Type a website’s address to find its feeds, or a topic to search the directory.`}</p></div>}</>}
      {screen.kind === "entry" && selectedEntry && selectedGroup && <>
        <div className="flex items-center gap-[15px] border-b border-rule px-5 py-[20px]"><span className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-[15px] border border-rule font-serif text-[30px] font-semibold text-white" style={{ backgroundColor: selectedEntry.hue ?? "#5c6771" }}>{selectedEntry.name.replace(/^the\s+/i, "").charAt(0).toUpperCase()}</span><span className="min-w-0 flex-1"><span className="block font-serif text-[24px] font-semibold leading-tight">{selectedEntry.name}</span><span className="mt-1 block truncate font-mono text-[11px] text-ink2">{selectedEntry.host}</span><span className="mt-1 block text-[12px] text-ink2"><Trans>By {selectedEntry.by ?? selectedEntry.name} · {selectedEntry.rate}</Trans></span></span></div>
        <div className="flex gap-[9px] border-b border-rule px-5 py-[14px]"><button type="button" aria-pressed={subscriptions.includes(selectedEntry.id)} onClick={() => toggleSubscription(selectedEntry.id)} className={`min-h-10 flex-1 rounded-full border px-3.5 py-2 text-[13.5px] font-semibold tracking-[-0.005em] ${subscriptions.includes(selectedEntry.id) ? "border-rule bg-transparent text-ink2" : "border-accent bg-accent text-white"}`}>{subscriptions.includes(selectedEntry.id) ? t`Subscribed` : t`Subscribe`}</button></div>
        <h2 className="mt-5 px-5 pb-[9px] font-mono text-[11px] uppercase tracking-[0.054em] text-ink2"><Trans>Latest</Trans></h2>
        <div className="border-y border-rule bg-surface">{selectedEntry.posts?.map((post) => <article key={post.title} className="border-t border-hair px-5 py-[15px] first:border-t-0"><h3 className="font-serif text-[18px] font-semibold leading-[1.25] tracking-[-0.012em]">{post.title}</h3><p className="mt-[5px] font-mono text-[11px] uppercase tracking-[0.036em] text-ink2">{post.when}</p><p className="mt-1.5 line-clamp-2 text-[13px] leading-[1.5] text-ink2">{post.excerpt}</p></article>)}</div>
      </>}
      {screen.kind === "text" && <>
        <section className="mt-5"><h2 className="px-5 pb-[9px] font-mono text-[11px] uppercase tracking-[0.054em] text-ink2"><Trans>Text size</Trans></h2><div className="flex items-center gap-2 border-y border-rule bg-surface px-5 py-4"><span className="font-serif text-[18px] text-ink2">A</span><div role="radiogroup" aria-label={t`Reader text size`} className="flex min-w-0 flex-1 items-center justify-center">{readerSizes.map((size, index) => <button key={size} type="button" role="radio" aria-checked={readerSize === index} aria-label={t`Text size ${index + 1} of 5`} onClick={() => saveReaderSize(index)} className={`mx-[7px] h-3 w-3 shrink-0 rounded-full border-2 ${readerSize === index ? "m-0 h-[26px] w-[26px] border-0 bg-white shadow-[0_1px_4px_rgba(0,0,0,.28),0_0_0_1px_var(--rule)]" : "border-rule bg-surface"}`}/>)}</div><span className="font-serif text-[24px] text-ink2">A</span></div></section>
        <article className="mx-4 mt-[18px] rounded-[18px] border border-rule bg-surface px-5 pb-[22px] pt-5"><p className="font-mono text-[11px] tracking-[0.054em] text-ink2"><Trans>Grain &amp; Fixer · 9 min read</Trans></p><h2 className="mt-2 font-serif text-[23px] font-semibold leading-[1.2] tracking-[-0.02em]"><Trans>A darkroom in a rented flat, five years in</Trans></h2><p className="mt-3 text-ink" style={{ fontFamily: readerFace === "serif" ? "Newsreader, Georgia, serif" : "var(--font-interface, system-ui, sans-serif)", fontSize: `${readerSizes[readerSize] ?? 17.5}px`, lineHeight: readerLineHeight }}><Trans>The landlord never asked about the blackout blind. Five years on, the bathroom still doubles as a darkroom three nights a week, and the trays live under the bath.</Trans></p></article>
        {([ ["face", t`Body typeface`, [["serif", "Newsreader"], ["ui", t`Interface`]]], ["spacing", t`Line spacing`, [["tight", t`Tight`], ["normal", t`Normal`], ["loose", t`Loose`]]] ] as [string, string, string[][]][]).map(([id, heading, options]) => <section key={id} className="mt-[22px]"><h2 className="px-5 pb-[9px] font-mono text-[11px] uppercase tracking-[0.054em] text-ink2">{heading}</h2><div className="border-y border-rule bg-surface px-4 py-3"><div role="group" aria-label={heading} className="flex rounded-[10px] bg-chip p-[3px]">{options.map(([value, label]) => { const selected = id === "face" ? readerFace === value : readerSpacing === value; return <button key={value} type="button" aria-pressed={selected} onClick={() => id === "face" ? saveReaderChoice("paper-reader-face", value, setReaderFace) : saveReaderChoice("paper-reader-spacing", value, setReaderSpacing)} className={`min-h-[34px] flex-1 rounded-lg px-2 font-mono text-[10px] uppercase tracking-[0.036em] ${selected ? "bg-surface text-ink shadow-sm" : "text-ink2"}`}>{label}</button>; })}</div></div></section>)}
        <p className="px-5 pt-3 text-[11.5px] leading-[1.5] text-ink2"><Trans>Applies to articles and feed posts opened in the Reader. Headlines stay Newsreader.</Trans></p>
      </>}
    </div>
  </SettingsOverlay>;
}

export function SavedPage() {
  const { savedIds } = useSavedPosts();
  const signedIn = useSignedInUserId() !== null;
  const live = useLiveSavedPosts();
  const samplePosts = useMemo(() => savedIds.map((id) => posts.find((post) => post.id === id)).filter((post) => post !== undefined), [savedIds]);
  // Signed in, Saved shows the account's saved posts from the Memory API; signed out, the sample ones.
  const savedPosts = signedIn ? live.posts : samplePosts;

  return (
    <PageFrame title={t`Saved`}>
      <div className="px-5 pb-3 pt-5">
        <h1 className="font-serif text-2xl font-semibold"><Trans>Saved posts</Trans></h1>
        <p className="mt-1 text-sm text-ink2"><Trans>Only you can see the posts you save.</Trans></p>
      </div>
      {savedPosts.length ? (
        <KeepsPosts.Provider value>
        <PostList>
          {savedPosts.map((post) => <PostCard key={post.id} post={post} filterContext="Subscribed feeds" onOpen={() => openPost(post)} />)}
        </PostList>
        </KeepsPosts.Provider>
      ) : signedIn && live.loading ? (
        <p className="px-5 py-6 text-sm text-ink2"><Trans>Loading saved posts…</Trans></p>
      ) : (
        <EmptyState icon="bookmark-simple" title={t`Nothing saved yet`} detail={t`Tap the bookmark on a post to keep it here for later.`} />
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
    setLists((current) => [{ id: `list-${Date.now()}`, name: cleanName, description: description.trim() || t`A list you created.`, members: [] }, ...current]);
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
          <button type="button" onClick={() => setSelectedListId(null)} className="mb-4 flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-ink2"><Icon name="arrow-left" size={15} /><Trans>All lists</Trans></button>
          <h1 className="font-serif text-2xl font-semibold">{selectedList.name}</h1>
          <p className="mt-1 text-sm text-ink2">{selectedList.description}</p>
          <p className="mt-2 font-mono text-[10px] uppercase tracking-wider text-ink2"><Trans>{selectedList.members.length} members · {listPosts.length} posts</Trans></p>
        </div>
        <section className="border-y border-rule bg-surface px-5 py-4">
          <h2 className="font-mono text-[11px] uppercase tracking-wider text-ink2"><Trans>Add people</Trans></h2>
          <div className="mt-3 flex flex-col gap-1">
            {suggestedPeople.map((person) => {
              const included = selectedList.members.includes(person.name);
              return <div key={person.name} className="flex items-center gap-2 py-1.5"><Avatar name={person.name} src={person.avatar} size={32} /><span className="min-w-0 flex-1 truncate text-sm font-medium">{person.name}</span><button type="button" onClick={() => updateMembers(person.name)} className="rounded-full border border-rule px-3 py-1 text-xs font-semibold">{included ? t`Remove` : t`Add`}</button></div>;
            })}
          </div>
        </section>
        <div className="mt-4">
          <h2 className="px-5 pb-2 font-mono text-[11px] uppercase tracking-wider text-ink2"><Trans>List feed</Trans></h2>
          {listPosts.length ? <PostList>{listPosts.map((post) => <PostCard key={post.id} post={post} filterContext="Subscribed feeds" onOpen={() => go(`/post/${post.id}/`)} />)}</PostList> : <EmptyState icon="chat-teardrop-text" title={t`No posts in this list`} detail={t`Add people above and their posts will show up here.`} />}
        </div>
      </PageFrame>
    );
  }

  return (
    <PageFrame title={t`Lists`}>
      <div className="flex items-start justify-between gap-3 px-5 pb-4 pt-5">
        <div><h1 className="font-serif text-2xl font-semibold"><Trans>Your lists</Trans></h1><p className="mt-1 text-sm text-ink2"><Trans>Group accounts and keep their posts close.</Trans></p></div>
        <button type="button" onClick={() => setCreating((open) => !open)} aria-expanded={creating} className="flex shrink-0 items-center gap-1.5 rounded-full bg-ink px-3 py-2 text-xs font-semibold text-bg"><Icon name={creating ? "x" : "plus"} size={16} />{creating ? t`Cancel` : t`New list`}</button>
      </div>
      {creating && (
        <form onSubmit={createList} className="mx-5 mb-4 rounded-2xl border border-rule bg-surface p-4">
          <label className="block text-xs font-semibold"><Trans>List name</Trans><input autoFocus value={name} onChange={(event) => setName(event.target.value)} maxLength={40} required placeholder={t`e.g. Local photographers`} className="mt-1.5 w-full rounded-xl border border-rule bg-bg px-3 py-2.5 text-sm outline-none" /></label>
          <label className="mt-3 block text-xs font-semibold"><Trans>Description <span className="font-normal text-ink2">(optional)</span></Trans><textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={120} rows={2} placeholder={t`What is this list for?`} className="mt-1.5 w-full resize-none rounded-xl border border-rule bg-bg px-3 py-2.5 text-sm outline-none" /></label>
          <button type="submit" className="mt-3 rounded-full bg-ink px-4 py-2 text-sm font-semibold text-bg"><Trans>Create list</Trans></button>
        </form>
      )}
      {lists.length ? (
        <div className="flex flex-col gap-px border-y border-rule bg-rule">
          {lists.map((list) => (
            <article key={list.id} className="bg-surface px-5 py-4">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-chip text-ink2"><Icon name="list-bullets" size={21} /></span>
                <div className="min-w-0 flex-1"><h2 className="font-semibold">{list.name}</h2><p className="font-mono text-[10px] text-ink2"><Trans>{list.members.length} members</Trans></p></div>
              {!list.id.startsWith("list-") || list.id === "list-coast" || list.id === "list-film" ? null : <button type="button" aria-label={t`Delete ${list.name}`} onClick={() => setLists((current) => current.filter((item) => item.id !== list.id))} className="grid h-9 w-9 place-items-center rounded-full text-ink2"><Icon name="trash" size={18} /></button>}
              </div>
              <p className="mt-3 text-sm text-ink2">{list.description}</p>
              {list.members.length > 0 && <div className="mt-3 flex items-center gap-2">{list.members.slice(0, 3).map((member) => <Avatar key={member} name={member} size={27} />)}<span className="text-xs text-ink2">{list.members.join(" · ")}</span></div>}
              <button type="button" onClick={() => setSelectedListId(list.id)} className="mt-3 font-mono text-[10px] uppercase tracking-wider text-accent"><Trans>Open list <span aria-hidden="true">→</span></Trans></button>
            </article>
          ))}
        </div>
      ) : <EmptyState icon="list-bullets" title={t`No lists yet`} detail={t`Create a list to organize the accounts you follow.`} />}
    </PageFrame>
  );
}

export function SettingsPage() {
  const settingsSignedIn = useSignedInUserId() !== null;
  const knownToFeeds = useKnownToFeeds();
  const { pick, setPick } = useTheme();
  const { values: enabled, toggle } = useStoredSet("paper-settings-toggles", ["hide-tab-bar", "show-notes", "story-home", "story-feeds", "autoplay-video", "clip-pip", "alerts-opt-in", "alt-nag", "thread-summaries", "reader-mark-read", "reader-images", "approve-followers", "live-event-banners"]);
  const [page, setPage] = useState<"settings" | "appearance" | "reader" | "moderation" | "chat" | "credit" | "translation" | "intelligence" | "taste">("settings");
  const [moderationDetail, setModerationDetail] = useState<"interaction" | "lists" | "mutes" | "blocks" | "reports" | "verification" | null>(null);
  const [keywordFilterCount, setKeywordFilterCount] = useState(countKeywordFilters);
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
  const [postStyle, setPostStyle] = usePostStyle();
  const [relationshipHighlight, setRelationshipHighlight] = useState(() => localStorage.getItem("paper-relationship-highlight") ?? "border");
  const [replyDefault, setReplyDefault] = useState(() => knownLimit(REPLY_LIMITS, localStorage.getItem("paper-reply-default") ?? "Anyone"));
  const [quoteDefault, setQuoteDefault] = useState(() => knownLimit(QUOTE_LIMITS, localStorage.getItem("paper-quote-default") ?? "Anyone"));
  const [moderationLists, setModerationLists] = useState(() => readStoredStringSet("paper-moderation-lists", ["Bad-faith replies", "Crypto spam ring"]));
  const [selectedModerationList, setSelectedModerationList] = useState<string | null>(null);
  const podLists = usePodModerationLists();
  const contentLabels = useContentLabelSettings();
  const [mutedAccounts, setMutedAccounts] = useState(() => readStoredStringSet("paper-muted-accounts", ["@deshawn.bsky.social", "@bossett.social"]));
  const [blockedAccounts, setBlockedAccounts] = useState(() => readStoredStringSet("paper-blocked-accounts", ["@artwatch.bsky.social"]));
  // Signed in, blocks and mutes are the account's own, on its Pod; signed out, the screens keep their samples.
  const podMutes = usePodModeration("mute");
  const podBlocks = usePodModeration("block");
  const inboxNews = useInboxNews(page === "moderation");
  const inboxCount = inboxNews.reports + inboxNews.account;
  // Read the list again on opening it: another app or the Pod's Settings may have changed it meanwhile.
  const openMutes = podMutes.open, openBlocks = podBlocks.open;
  useEffect(() => {
    if (moderationDetail === "mutes") void openMutes();
    if (moderationDetail === "blocks") void openBlocks();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on opening a list, not on every change to it
  }, [moderationDetail]);
  const [trustedSources, setTrustedSources] = useState(() => readStoredStringSet("paper-trusted-verification-sources", ["The Longshore Review", "Harbour Review"]));

  useEffect(() => { document.documentElement.dataset.interfaceFont = font; }, [font]);
  useEffect(() => { document.documentElement.dataset.typeSize = localStorage.getItem("paper-type-size") ?? "default"; }, []);
  useEffect(() => {
    const refresh = () => setKeywordFilterCount(countKeywordFilters());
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
  const storyPeople = useStoryPeople();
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
  const switchRow = (id: string, title: string, hint: string, on = enabled.includes(id), change = () => toggle(id)) => {
    return <div key={id} className="flex items-center gap-4 border-t border-hair px-5 py-3.5"><div className="min-w-0 flex-1"><div className="text-[14.5px] font-medium">{title}</div><div className="mt-0.75 text-[11.5px] leading-[1.45] text-ink2">{hint}</div></div><button type="button" role="switch" aria-checked={on} aria-label={title} onClick={change} className={`flex h-[26px] w-11 shrink-0 items-center rounded-full p-[3px] transition-colors ${on ? "justify-end bg-accent" : "justify-start bg-rule"}`}><span className="h-5 w-5 rounded-full bg-white shadow-sm"/></button></div>;
  };
  const segmentedRow = (title: string, hint: string, options: { id: string; label: string }[], selected: string, onSelect: (value: string) => void, disabled = false) => <div className="flex items-center gap-4 border-t border-hair px-5 py-3.5"><div className="min-w-0 flex-1"><div className="text-[14.5px] font-medium">{title}</div>{hint && <div className="mt-0.75 text-[11.5px] leading-[1.45] text-ink2">{hint}</div>}</div><div role="radiogroup" aria-label={title} className={`flex shrink-0 rounded-[10px] bg-chip p-[3px] ${disabled ? "opacity-40" : ""}`}>{options.map((option) => <button key={option.id} type="button" role="radio" aria-checked={selected === option.id} disabled={disabled} onClick={() => onSelect(option.id)} className={`rounded-lg px-3.5 py-1.5 font-mono text-[11px] uppercase tracking-[0.036em] ${selected === option.id ? "bg-surface text-ink shadow-sm" : "text-ink2"}`}>{option.label}</button>)}</div></div>;
  const section = (title: string, rows: ReactNode[]) => <section key={title} className="mt-[18px]"><h2 className="px-5 pb-[9px] font-mono text-[11px] uppercase tracking-[0.054em] text-ink2">{title}</h2><div className="border-y border-rule bg-surface">{rows}</div></section>;
  const openRow = (title: string, hint: string, onClick: () => void) => <button key={title} type="button" onClick={onClick} className="flex w-full items-center gap-4 border-t border-hair px-5 py-3.5 text-left"><span className="min-w-0 flex-1"><span className="block text-[14.5px] font-medium">{title}</span><span className="mt-0.75 block text-[11.5px] leading-[1.45] text-ink2">{hint}</span></span><span className="flex shrink-0 items-center gap-1 font-mono text-[9px] uppercase tracking-[0.08em] text-ink2"><Trans>Open</Trans><Icon name="arrow-right" size={13}/></span></button>;
  const linkRow = (title: string, hint: string, href: string) => <a key={href} href={href} target="_blank" rel="noopener noreferrer" className="flex w-full items-center gap-4 border-t border-hair px-5 py-3.5 text-left"><span className="min-w-0 flex-1"><span className="block text-[14.5px] font-medium">{title}</span>{hint && <span className="mt-0.75 block text-[11.5px] leading-[1.45] text-ink2">{hint}</span>}</span><Icon name="arrow-up-right" size={15} className="shrink-0 text-ink2"/></a>;
  const swatches = [["#9a4a2c", t`Rust`], ["#2f5d50", t`Pine`], ["#3d4a7a", t`Indigo`], ["#727c83", t`Wolf grey`], ["#6364ff", t`Mastodon purple`], ["#57f287", t`Discord green`], ["#1da1f2", t`Twitter blue`]] as const;
  const fonts = [["system", t`System`, t`SF on iOS, Roboto on Android`], ["inter", "Inter", ""], ["hanken", "Hanken Grotesk", t`closest to Fakt Pro`], ["instrument", "Instrument Sans", t`closest to Graphik`]] as const;
  const themeOptions = [{ id: "system", label: t`System` }, { id: "light", label: t`Light` }, { id: "dim", label: t`Dim` }, { id: "dark", label: t`Dark` }];
  const selectTheme = (value: string) => setPick(value as typeof pick);
  const selectRelationship = (value: string) => persistChoice("paper-relationship-highlight", value, setRelationshipHighlight);
  const moderationTitles = { interaction: t`Reply and quote defaults`, lists: t`Moderation lists`, mutes: t`Muted accounts`, blocks: t`Blocked accounts`, reports: t`Moderation inbox`, verification: t`Verification` } as const;
  const moderationDetailTitle = moderationDetail ? moderationTitles[moderationDetail] : t`Moderation`;
  const moderationActionRow = (name: string, detail: string, on: boolean, onClick: () => void, onLabel: string, offLabel: string) => <div key={name} className="flex items-center gap-3.5 border-t border-hair px-5 py-3.5"><div className="min-w-0 flex-1"><div className="text-[14.5px] font-medium">{name}</div><div className="mt-0.5 text-[11px] text-ink2">{detail}</div></div><button type="button" onClick={onClick} className={`shrink-0 rounded-full border px-3.5 py-1.5 text-[11.5px] font-semibold ${on ? "border-rule text-ink2" : "border-accent bg-accent text-white"}`}>{on ? onLabel : offLabel}</button></div>;

  const limitRow = (name: string, detail: string, on: boolean, onClick: () => void) => <button key={name} type="button" aria-pressed={on} onClick={onClick} className="flex w-full items-center gap-4 border-t border-hair px-5 py-3.5 text-left"><span className="min-w-0 flex-1"><span className="block text-[14.5px] font-medium">{named(name)}</span><span className="mt-0.5 block text-[11.5px] text-ink2">{detail}</span></span><span className={`rounded-full border px-3 py-1 font-mono text-[10px] uppercase tracking-wider ${on ? "border-accent bg-accent text-white" : "border-rule text-ink2"}`}>{on ? t`Default` : t`Use`}</span></button>;

  const moderationTools = [
    { id: "interaction", icon: "chat-teardrop-text", label: t`Reply and quote defaults`, hint: t`Who can reply to a new post before you change it`, count: named(replyDefault) },
    { id: "words", icon: "sliders", label: t`Keyword filters`, hint: t`Hide, warn, blur, dim or tag posts by word, phrase or #Tag`, count: String(keywordFilterCount) },
    { id: "lists", icon: "users-three", label: t`Moderation lists`, hint: t`Lists other people keep, applied as mutes or blocks`, count: String(podLists.signedIn ? podLists.subscriptions.filter((row) => row.on).length : moderationLists.length) },
    { id: "mutes", icon: "user", label: t`Muted accounts`, hint: t`Still there, just never in front of you. They are not told.`, count: String(podMutes.signedIn ? podMutes.count : mutedAccounts.length) },
    { id: "blocks", icon: "prohibit", label: t`Blocked accounts`, hint: t`No replies, no mentions, no reading each other`, count: String(podBlocks.signedIn ? podBlocks.count : blockedAccounts.length) },
    ...(settingsSignedIn ? [{ id: "reports" as const, icon: "flag", label: t`Moderation inbox`, hint: t`What came of your reports, and decisions about your own posts`, count: inboxCount > 0 ? t`${inboxCount} new` : "" }] : []),
    { id: "verification", icon: "shield-check", label: t`Verification`, hint: t`Which sources you trust to vouch for an identity`, count: t`${trustedSources.length} trusted` },
  ] as const;
  const accountDetails = {
    mutes: [["DeShawn Carter", "@deshawn.bsky.social"], ["Bossett", "@bossett.social"], ["Kenji Alvarez", "@kenji.bsky.social"]],
    blocks: [["Artwatch", "@artwatch.bsky.social"], ["DeShawn Carter", "@deshawn.bsky.social"]],
  } as const;
  const backSettingsPage = () => {
    if (page === "moderation" && moderationDetail === "lists" && selectedModerationList) setSelectedModerationList(null);
    else if (page === "moderation" && moderationDetail) setModerationDetail(null);
    else if (page === "settings") go("/");
    else setPage("settings");
  };

  if (page === "reader") return <ReaderSettingsPage onBack={() => setPage("settings")} settings={enabled} toggleSetting={toggle} />;

  return <SettingsOverlay title={page === "chat" ? t`Chat encryption.` : page === "credit" ? t`Author credit.` : page === "translation" ? t`Translation.` : page === "taste" ? t`More and less like this.` : page === "intelligence" ? t`Intelligence.` : page === "appearance" ? t`Appearance.` : page === "moderation" ? `${selectedModerationList ? podLists.signedIn ? selectedModerationList === "new" ? t`New list` : t`Edit list` : MODERATION_LIST_CATALOG.find((item) => item.id === selectedModerationList)?.name ?? moderationDetailTitle : moderationDetailTitle}.` : t`Settings.`} onBack={backSettingsPage}>
    <div className="min-h-0 flex-1 overflow-y-auto">
      {page === "settings" && <>
      {section(t`Language`, [<LanguageRow key="language"/>, openRow(t`Translation`, t`Translate posts, the languages you read, and your own translation key`, () => setPage("translation"))])}
      {settingsSignedIn && section(t`Intelligence`, [openRow(t`Intelligence`, t`A second look at your posts before they go out, and your own AI key`, () => setPage("intelligence"))])}
      {section(t`Appearance`, [openRow(t`Appearance`, t`Theme, accent, relationship highlight, typeface and display options`, () => setPage("appearance"))])}
      {section(t`Moderation`, [openRow(t`Moderation`, t`Keyword filters, muted and blocked accounts, warnings and media, content filters and labelers`, () => setPage("moderation"))])}
      {settingsSignedIn && section(t`Chat`, [openRow(t`Chat encryption`, t`Encrypted messages on this device, your recovery passkey and recovery phrase`, () => setPage("chat"))])}
      {section(t`Stories`, [switchRow("story-home", t`Story previews on Home`, t`The row at the top of Home. Off, new posts from people whose bell is on come as notifications. A story can still be seen on its author’s profile.`), ...(settingsSignedIn ? [segmentedRow(t`Who is on Home`, storyPeople === "close" ? t`People whose bell is on, and those you interact with most. They aren’t told.` : t`Everyone you follow who has a story up, and new posts from people whose bell is on.`, [{ id: "close", label: t`Closest` }, { id: "following", label: t`Following` }], storyPeople, (value) => storeSetting(STORY_PEOPLE_SETTING, value), !enabled.includes("story-home")), openRow(t`Past stories`, t`Your own stories after their 24 hours. Only you can see them.`, () => go("/stories/past/"))] : []), switchRow("story-feeds", t`Feed previews`, t`Feed tiles cycle through trending tags and recent posts. Tap a tile to preview the feed.`)])}
      {section(t`Posts`, [switchRow("autoplay-video", t`Autoplay video`, t`Plays muted inline as you scroll. Off shows a play button and waits for you.`), switchRow("clip-pip", t`Keep videos playing`, t`Leaving Clips, or a video you are listening to, moves it into the floating player instead of stopping it. Drag it anywhere.`)])}
      {settingsSignedIn && section(t`Feeds`, [switchRow("known-to-feeds", t`Let feeds know it’s you`, t`Feeds you open can pick posts for you, and whoever runs a feed can see when your account opens it. Off, feeds that pick posts for each reader stay empty.`, knownToFeeds, () => setKnownToFeeds(!knownToFeeds)), openRow(t`More and less like this`, t`The posts you asked for more or less like, and taking that back`, () => setPage("taste"))])}
      {section(t`Requests`, [switchRow("approve-followers", t`Approve new followers`, t`Mastodon and other fediverse servers send a request first, and a lock shows next to your name. Bluesky has no approval, so follows there stay open.`)])}
      {section(t`Notifications`, [<NotificationRows key="notification-rows" />])}
      {settingsSignedIn ? <AlertsSettings key="alerts-settings" /> : <>
      {section(t`Activity alerts`, [switchRow("alerts-opt-in", t`Let others get alerts about me`, t`People can switch on a bell for your posts and replies. Off hides the bell on your profile.`), segmentedRow(t`Who can`, enabled.includes("alerts-opt-in") ? "" : t`Nobody, while alerts about you are off`, [{ id: "anyone", label: "Anyone" }, { id: "follows", label: t`People you follow` }], alertAudience, (value) => updateChoice("paper-alert-audience", value, setAlertAudience), !enabled.includes("alerts-opt-in"))])}
      {section(t`Accounts you get alerts from`, [["Ines Whitlock", "@ines@photog.social"], ["Wayne Tsai", "@wayne"], ["Priya Raman", "@priya"]].map(([name, handle]) => <div key={handle} className="flex items-center gap-4 border-t border-hair px-5 py-3.5"><div className="min-w-0 flex-1"><div className="text-[14.5px] font-medium">{name}</div><div className="mt-0.75 text-[11.5px] text-ink2">{handle}</div></div><button type="button" role="switch" aria-checked={!!alertAccounts[handle]} aria-label={t`${name} alerts`} onClick={() => setAlertAccount(handle)} className={`flex h-[26px] w-11 shrink-0 items-center rounded-full p-[3px] ${alertAccounts[handle] ? "justify-end bg-accent" : "justify-start bg-rule"}`}><span className="h-5 w-5 rounded-full bg-white shadow-sm"/></button></div>))}
      </>}
      {section(t`Live events`, [switchRow("live-event-banners", t`Live event banners`, t`Cards at the top of Explore while a game or event is on. They leave Explore when it ends. Muted words hide them too.`), switchRow("live-hide-scores", t`Hide scores until I open them`, t`For watching on delay. Covers banners, score posts and live event pages.`), <button key="restart-live" type="button" onClick={() => { localStorage.setItem("paper-live-events-restarted-at", String(Date.now())); notifySettingsChanged(); }} className="flex w-full items-center gap-4 border-t border-hair px-5 py-3.5 text-left"><span className="min-w-0 flex-1"><span className="block text-[14.5px] font-medium"><Trans>Restart live events</Trans></span><span className="mt-0.75 block text-[11.5px] leading-[1.45] text-ink2"><Trans>Prototype only. Replays both games from where they were when you opened Paper.</Trans></span></span><span className="font-mono text-[9px] uppercase tracking-[0.08em] text-ink2"><Trans>Restart</Trans></span></button>])}
      {settingsSignedIn && section(t`Author credit`, [openRow(t`Sites that may credit you`, t`Show your name and a follow button on links to pages you made`, () => setPage("credit"))])}
      {section(t`Reader`, [openRow(t`Reader`, t`Standard.site, RSS and YouTube sources, text size, and how read posts behave`, () => setPage("reader"))])}
      {/* YouTube's developer policies ask apps that play its videos for these two links. */}
      {section("YouTube", [
        linkRow(t`YouTube Terms of Service`, t`YouTube videos play in YouTube’s own player. By playing one in Paper, you agree to these terms.`, "https://www.youtube.com/t/terms"),
        linkRow(t`Google Privacy Policy`, t`What Google does with what it learns when you play a YouTube video`, "https://policies.google.com/privacy"),
      ])}
      <div className="px-5 pb-10 pt-[22px] font-mono text-[11px] tracking-[0.041em] text-ink2"><Trans>Paper · built on ATProto</Trans></div>
      </>}
      {page === "taste" && settingsSignedIn && <TasteChoices />}
      {page === "credit" && <AuthorCreditSettings section={section} />}
      {page === "translation" && <TranslationSettings section={section} signedIn={settingsSignedIn} />}
      {page === "intelligence" && settingsSignedIn && <IntelligenceSettings section={section} />}
      {page === "chat" && <ChatEncryptionSettings section={section} />}
      {page === "appearance" && <>
      {section(t`Theme and type`, [
        segmentedRow(t`Theme`, t`System follows your device. Dim is a softer dark for reading, Dark is near-black`, themeOptions, pick, selectTheme),
        <div key="accent" className="border-t border-hair px-5 py-3.5"><div className="text-[14.5px] font-medium"><Trans>Accent</Trans></div><div className="mt-0.75 text-[11.5px] text-ink2"><Trans>Used for active tabs, rings and primary actions.</Trans></div><div className="mt-3.5 flex flex-wrap gap-[13px]">{swatches.map(([value, label]) => <button key={value} type="button" aria-label={label} aria-pressed={accent === value} onClick={() => setAccentColor(value)} className="grid h-7 w-7 place-items-center rounded-full text-white" style={{ background: value, boxShadow: accent === value ? `0 0 0 2px var(--surface), 0 0 0 3.5px ${value}` : undefined }}>{accent === value && <Icon name="check" size={12}/>}</button>)}</div></div>,
        segmentedRow(t`Relationship highlight`, t`Blue ring for friends (mutuals), green for accounts you follow. Shows in threads, the article carousel, Clips and Chat.`, [{ id: "border", label: t`Border` }, { id: "glow", label: t`Glow` }, { id: "off", label: t`Off` }], relationshipHighlight, selectRelationship),
        <div key="font" className="border-t border-hair px-5 py-3.5"><div className="text-[14.5px] font-medium"><Trans>Interface typeface</Trans></div><div className="mt-0.75 text-[11.5px] text-ink2"><Trans>Headlines stay Newsreader. This sets the chrome and post text.</Trans></div><div className="mt-[13px] grid grid-cols-2 gap-[9px]">{fonts.map(([id, label, hint]) => <button key={id} type="button" aria-pressed={font === id} onClick={() => updateChoice("paper-interface-font", id, setFont)} className={`flex min-h-[45px] flex-col gap-0.5 rounded-[11px] border px-3 py-2 text-left ${font === id ? "border-accent bg-accent/10 text-accent" : "border-rule text-ink"}`}><span className="text-[13.5px] font-semibold">{label}</span>{hint && <span className="text-[10px] text-ink2">{hint}</span>}</button>)}</div></div>,
      ])}
      {section(t`Display`, [
        switchRow("hide-tab-bar", t`Hide the tab bar while reading`, t`The bar slides away as you scroll down and returns on the way up`),
        switchRow("show-notes", t`Show notes on profiles`, t`Your private notes sit under the bio. Off keeps them in the ⋯ menu as View Note.`),
        switchRow("alt-profile", t`Alt text on avatars and banners`, t`Adds an ALT badge to profile photos and banners. Tap it to read the description.`),
      ])}
      {section(t`Posts`, [segmentedRow(t`Post style`, t`Cards put each post on its own rounded card. Flat runs posts edge to edge with dividers.`, [{ id: "cards", label: t`Cards` }, { id: "flat", label: t`Flat` }], postStyle, (value) => setPostStyle(value === "flat" ? "flat" : "cards"))])}
      <div aria-hidden="true" className="h-10" />
      </>}
      {page === "moderation" && !moderationDetail && <>
        <div className="px-5 pb-1 pt-[15px] text-[12.5px] leading-[1.5] text-ink2"><Trans>Three layers, in the order they apply: who can reach you, what you never want to see, and who else gets to label things on your behalf.</Trans></div>
        {section(t`Your own filters`, moderationTools.map((tool) => <button key={tool.id} type="button" onClick={() => tool.id === "words" ? go("/settings/keyword-filters/") : setModerationDetail(tool.id)} className="flex w-full items-center gap-3.5 border-t border-hair px-5 py-3.5 text-left"><Icon name={tool.icon} size={19} className="shrink-0 text-ink2"/><span className="min-w-0 flex-1"><span className="block text-[14.5px] font-medium">{tool.label}</span><span className="mt-0.5 block text-[11.5px] leading-[1.4] text-ink2">{tool.hint}</span></span><span className="shrink-0 font-mono text-[11px] tracking-[0.027em] text-ink2">{tool.count}</span><Icon name="arrow-right" size={13} className="shrink-0 text-ink2"/></button>))}
        {section(t`Warnings & media`, [<WarningsMediaRows key="pod-warnings" localSwitch={switchRow}/>, switchRow("reveal-spoilers", t`Reveal hidden text automatically`, t`Inline spoilers arrive open. Whole-post warnings are unaffected.`), switchRow("alt-always", t`Always show alt text`, t`Descriptions print under every photo instead of sitting behind the ALT badge.`), switchRow("alt-nag", t`Warn me if I post without alt text`, t`The composer asks once before an undescribed image goes out.`)])}
        <PodLabelsNotice pod={contentLabels} what={t`your content filters`}/>
        {section(t`Content filters`, [<ContentFilterRows key="pod-content-filters"/>])}
        {section(t`Labelers`, [openRow(t`Labelers`, t`Choose which labelers apply to your feed and what their labels do`, () => go("/labelers/"))])}
      </>}
      {page === "moderation" && moderationDetail && <>
        {moderationDetail === "interaction" && <>
          <div className="px-5 pb-3 pt-[15px] text-[12.5px] leading-[1.5] text-ink2"><Trans>The setting every new post starts with. You can still change it per post in the composer, until it is out.</Trans></div>
          {section(t`Default replies`, [["Anyone", t`No restriction`], ["Your followers", t`Plus anyone you mention`], ["People you follow", t`Plus anyone you mention`], ["Mentioned only", t`Nobody else can reply`], ["Nobody", t`People you mention still can`]].map(([name, detail]) => limitRow(name, detail, replyDefault === name, () => updateChoice("paper-reply-default", name, setReplyDefault))))}
          {section(t`Default quotes`, [["Anyone", t`No restriction`], ["Your followers", t`On Bluesky, nobody can`], ["Nobody", t`Replies still allowed`]].map(([name, detail]) => limitRow(name, detail, quoteDefault === name, () => updateChoice("paper-quote-default", name, setQuoteDefault))))}
        </>}
        {moderationDetail === "lists" && podLists.signedIn && !selectedModerationList && <PodModerationListsOverview lists={podLists} onOpen={setSelectedModerationList}/>}
        {moderationDetail === "lists" && podLists.signedIn && selectedModerationList && <PodModerationListEditor key={selectedModerationList} lists={podLists} id={selectedModerationList} onDone={() => setSelectedModerationList(null)}/>}
        {moderationDetail === "lists" && !podLists.signedIn && !selectedModerationList && <>
          <div className="px-5 pb-3 pt-[15px] text-[12.5px] leading-[1.5] text-ink2"><Trans>Anyone can publish a list. Subscribing applies it to your account only, and you can leave at any time.</Trans></div>
          <div className="border-y border-rule bg-surface">
            {MODERATION_LIST_CATALOG.map((list) => {
              const active = moderationLists.includes(list.name);
              const status = active ? list.mode === "Block" ? t`Blocked` : t`Muted` : t`Not applied`;
              return <button key={list.id} type="button" onClick={() => setSelectedModerationList(list.id)} className="w-full border-t border-hair px-5 py-[15px] text-left first:border-t-0">
                <span className="flex items-start gap-3.25">
                  <span className="grid h-[46px] w-[46px] shrink-0 place-items-center rounded-[13px] border border-rule bg-chip text-ink2"><Icon name="list-bullets" size={19}/></span>
                  <span className="min-w-0 flex-1"><span className="block font-serif text-[18px] font-semibold tracking-[-0.01em]">{list.name}</span><span className="mt-0.5 block truncate font-mono text-[11px] tracking-[0.023em] text-ink2">{list.by === "you" ? t`Moderation list by you` : t`Moderation list by ${list.by}`} · {accountCount(list.count)}</span></span>
                  <span className={`mt-1 shrink-0 font-mono text-[11px] uppercase tracking-[0.032em] ${active ? "text-accent" : "text-ink2"}`}>{status}</span>
                </span>
                <span className="mt-2 block text-[13px] leading-[1.5] text-ink2">{list.description}</span>
              </button>;
            })}
          </div>
        </>}
        {moderationDetail === "lists" && !podLists.signedIn && selectedModerationList && (() => {
          const list = MODERATION_LIST_CATALOG.find((item) => item.id === selectedModerationList);
          if (!list) return null;
          const active = moderationLists.includes(list.name);
          const actionLabel = active ? list.mode === "Block" ? t`Unblock list` : t`Unmute list` : list.mode === "Block" ? t`Block list` : t`Mute list`;
          return <>
            <p className="px-5 pb-3 pt-[15px] text-[12.5px] leading-[1.5] text-ink2">{list.mine ? t`Only you can edit this list. Applying it affects your feed alone — the people on it are never told.` : t`Kept by ${list.by}. You can apply or drop it, but the membership is theirs to change.`}</p>
            <section className="mx-5 rounded-[18px] border border-rule bg-surface p-4">
              <div className="flex items-center gap-3.5"><span className="grid h-[70px] w-[70px] shrink-0 place-items-center rounded-[17px] border border-rule bg-chip text-ink2"><Icon name="list-bullets" size={25}/></span><span className="min-w-0 flex-1"><span className="block font-serif text-[21px] font-semibold leading-tight">{list.name}</span><span className="mt-1 block font-mono text-[11px] text-ink2"><Trans>Moderation list by {list.by}</Trans></span></span></div>
              <p className="mt-3 text-[13px] leading-[1.5] text-ink2">{list.description}</p>
              <button type="button" onClick={() => toggleStoredValue("paper-moderation-lists", moderationLists, setModerationLists, list.name)} className={`mt-4 w-full rounded-full border px-4 py-2.5 text-[13px] font-semibold ${active ? "border-rule bg-transparent text-ink2" : "border-accent bg-accent text-white"}`}>{actionLabel}</button>
            </section>
            <p className="px-5 pt-3 text-[11.5px] leading-[1.5] text-ink2">{accountCount(list.count)} · {list.mode === "Block" ? t`Block list` : t`Mute list`}</p>
            <h2 className="px-5 pb-2 pt-5 font-mono text-[11px] uppercase tracking-[0.054em] text-ink2"><Trans>Accounts in this list</Trans></h2>
            <div className="border-y border-rule bg-surface">{list.people.map(([name, handle, tags]) => <div key={handle} className="flex items-center gap-3 border-t border-hair px-5 py-3 first:border-t-0"><Avatar name={name} src={designAvatar(handle)} size={34}/><span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-medium">{name}</span><span className="block truncate font-mono text-[11px] text-ink2">{handle}</span>{tags.map((tag) => <span key={tag} className="mt-1 inline-flex rounded-full border border-hair bg-chip px-2 py-1 font-mono text-[9.5px] uppercase tracking-[0.027em] text-ink2">{tag}</span>)}</span></div>)}</div>
          </>;
        })()}
        {(moderationDetail === "mutes" || moderationDetail === "blocks") && <>
          <div className="px-5 pb-3 pt-[15px] text-[12.5px] leading-[1.5] text-ink2">{moderationDetail === "mutes" ? t`Muting is private and reversible. Their posts stop appearing; your replies to each other still work.` : t`Blocking cuts both directions. A block that applies everywhere can be seen by others. A private one stays in your Pod and works in Paper only.`}</div>
          {(moderationDetail === "mutes" ? podMutes : podBlocks).signedIn ? (() => {
            const pod = moderationDetail === "mutes" ? podMutes : podBlocks;
            const mutes = moderationDetail === "mutes";
            if (pod.status === "loading" && pod.rows.length === 0) return <p className="px-5 py-4 text-[12.5px] text-ink2"><Trans>Reading your Pod…</Trans></p>;
            if (pod.status === "error" && pod.rows.length === 0) return <div className="px-5 py-4 text-[12.5px] text-ink2"><Trans>Your Pod didn't answer.</Trans><button type="button" onClick={() => { void pod.reload(); }} className="ml-2 font-semibold text-accent"><Trans>Try again</Trans></button></div>;
            if (pod.rows.length === 0) return <p className="px-5 py-4 text-[12.5px] text-ink2">{mutes ? t`You haven't muted anyone.` : t`You haven't blocked anyone.`}</p>;
            return <>
              {section(mutes ? t`Muted accounts` : t`Blocked accounts`, pod.rows.map((row) => <div key={row.subjectId} className="flex items-center gap-3.5 border-t border-hair px-5 py-3.5">
                <Avatar name={row.name} src={row.avatar} size={34}/>
                <div className="min-w-0 flex-1"><div className="truncate text-[14.5px] font-medium">{row.name}</div><div className="mt-0.5 truncate font-mono text-[11px] text-ink2">{!mutes && row.private ? t`Private · ` : ""}{row.handle}</div></div>
                <button type="button" disabled={pod.busy} onClick={() => { void pod.toggle(row); }} className={`shrink-0 rounded-full border px-3.5 py-1.5 text-[11.5px] font-semibold disabled:opacity-60 ${row.on ? "border-rule text-ink2" : "border-accent bg-accent text-white"}`}>{row.on ? (mutes ? t`Unmute` : t`Unblock`) : (mutes ? t`Mute` : t`Block`)}</button>
              </div>))}
              {(pod.error || pod.status === "error") && <div role="alert" className="px-5 pt-3 text-[12px] text-ink2">{pod.error ?? t`Your Pod didn't answer, so this list may be out of date.`}<button type="button" disabled={pod.pending !== null} onClick={() => { void pod.reload(); }} className="ml-2 font-semibold text-accent disabled:opacity-60"><Trans>Try again</Trans></button></div>}
            </>;
          })() : section(moderationDetail === "mutes" ? t`Muted accounts` : t`Blocked accounts`, accountDetails[moderationDetail].map(([name, handle]) => {
            const key = moderationDetail === "mutes" ? "paper-muted-accounts" : "paper-blocked-accounts";
            const values = moderationDetail === "mutes" ? mutedAccounts : blockedAccounts;
            const setter = moderationDetail === "mutes" ? setMutedAccounts : setBlockedAccounts;
            const active = values.includes(handle);
            return moderationActionRow(name, handle, active, () => toggleStoredValue(key, values, setter, handle), moderationDetail === "mutes" ? t`Unmute` : t`Unblock`, moderationDetail === "mutes" ? t`Mute` : t`Block`);
          }))}
        </>}
        {moderationDetail === "reports" && <ModerationInbox news={inboxNews}/>}
        {moderationDetail === "verification" && <>
          <div className="px-5 pb-3 pt-[15px] text-[12.5px] leading-[1.5] text-ink2"><Trans>Paper checks a link back from the domain itself. Trusted sources can vouch for accounts they host.</Trans></div>
          {section(t`Trusted sources`, [moderationActionRow("The Longshore Review", t`thelongshore.org · vouches for 9 accounts`, trustedSources.includes("The Longshore Review"), () => toggleStoredValue("paper-trusted-verification-sources", trustedSources, setTrustedSources, "The Longshore Review"), t`Trusted`, t`Trust`), moderationActionRow("Harbour Review", t`harbourreview.org · vouches for 4 accounts`, trustedSources.includes("Harbour Review"), () => toggleStoredValue("paper-trusted-verification-sources", trustedSources, setTrustedSources, "Harbour Review"), t`Trusted`, t`Trust`), moderationActionRow("Photog Social", t`photog.social · not trusted`, trustedSources.includes("Photog Social"), () => toggleStoredValue("paper-trusted-verification-sources", trustedSources, setTrustedSources, "Photog Social"), t`Trusted`, t`Trust`)])}
        </>}
      </>}
    </div>
  </SettingsOverlay>;
}

export function ConnectionsPage() {
  const [sources, setSources] = useState<string[]>(getLivePulseSources);
  const [hiddenSources, setHiddenSources] = useState<string[]>(getLivePulseHiddenSources);
  const [category, setCategory] = useState<string | null>(null);
  const [enabled, setEnabled] = useState(() => localStorage.getItem("paper-livepulse-enabled") !== "off");
  const [layout, setLayout] = useState(() => localStorage.getItem("paper-livepulse-layout") ?? "card");
  const [prefsOn, setPrefsOn] = useState<Record<string, boolean>>(() => Object.fromEntries(["paper-livepulse-beside-posts", "paper-livepulse-pause-after-post", "paper-livepulse-history"].map((key) => [key, localStorage.getItem(key) !== "off"])));
  const catalog = [
    { title: t`Music`, icon: "music-note", verb: t`Listening to`, services: ["Spotify", "Apple Music", "SoundCloud", "YouTube Music", "Last.fm"], description: t`Tracks you play show as a pulse with the artwork and artist. Scrobbling services report a minute or so behind live playback.`, note: t`All five expose a now-playing or recently-played endpoint. Apple Music needs a MusicKit token, which the app refreshes in the background.` },
    { title: t`Gaming`, icon: "game-controller", verb: t`Playing`, services: ["Steam", "Xbox", "PlayStation Network", "Nintendo Switch", "Twitch"], description: t`Whatever you launch appears with its cover art and session length, the same way Discord reads an open game.`, note: t`Steam, Xbox and Twitch publish presence directly. PlayStation reports through its profile API with a short delay. Nintendo has no public presence API, so Switch activity has to be added by hand.` },
    { title: t`Film & TV`, icon: "tv", verb: t`Watching`, services: ["Plex", "Jellyfin", "Trakt", "Letterboxd", "YouTube", "Netflix"], description: t`Films and episodes you are part way through, with the poster and how far in you are.`, note: t`Plex, Jellyfin and Trakt report live sessions. Letterboxd and YouTube report after the fact. Netflix, Prime and Disney+ have no public playback API — those can be logged through Trakt instead.` },
    { title: t`Podcasts and books`, icon: "microphone", verb: t`Listening to`, services: ["Pocket Casts", "Overcast", "Audible", "StoryGraph"], description: t`Episodes and audiobooks in progress, with the chapter or episode title rather than a timestamp.`, note: t`Pocket Casts and Overcast sync playback position. Audible and StoryGraph report progress, not live position, so the pulse updates when you pause.` },
  ];
  const serviceDetails: Record<string, { icon: string; color: string; account?: string; manual?: string }> = {
    Spotify: { icon: "music-note", color: "#1db954", account: "nellharrow" },
    "Apple Music": { icon: "music-note", color: "#fa2d48", account: "Nell" },
    SoundCloud: { icon: "waveform", color: "#ff5500" }, "YouTube Music": { icon: "play", color: "#ff0033" }, "Last.fm": { icon: "chart-bar", color: "#b90000" },
    Steam: { icon: "game-controller", color: "#66c0f4", account: "nellh" }, Xbox: { icon: "game-controller", color: "#107c10" }, "PlayStation Network": { icon: "game-controller", color: "#0070d1" }, "Nintendo Switch": { icon: "game-controller", color: "#e60012", manual: t`No public presence API — add manually` }, Twitch: { icon: "play-circle", color: "#9146ff" },
    Plex: { icon: "tv", color: "#e5a00d", account: "nell" }, Jellyfin: { icon: "tv", color: "#aa5cc3" }, Trakt: { icon: "tv", color: "#ed1c24" }, Letterboxd: { icon: "play-circle", color: "#00e054" }, YouTube: { icon: "play", color: "#ff0033" }, Netflix: { icon: "tv", color: "#e50914", manual: t`No public API — log through Trakt` },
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
    <h2 className="px-5 pb-2 pt-3 font-mono text-[10px] uppercase tracking-wider text-ink2"><Trans>Accounts</Trans></h2>
    <div className="divide-y divide-hair border-y border-rule bg-surface">{selectedCategory.services.map((source) => {
      const connected = sources.includes(source);
      const hidden = hiddenSources.includes(source);
      const detail = serviceDetails[source];
      const favicon = providerFavicons[source];
      return <article key={source} className="border-t border-hair first:border-t-0">
        <div className="flex min-h-[62px] items-center gap-3 px-5"><span className="grid h-[34px] w-[34px] shrink-0 place-items-center overflow-hidden rounded-[9px]" style={{ backgroundColor: connected ? `${detail.color}26` : "var(--chip)", color: connected ? detail.color : "var(--ink2)" }}>{favicon ? <img src={favicon} alt="" width={34} height={34} className="h-full w-full object-contain p-1"/> : <Icon name={detail.icon} size={17}/>}</span><span className="min-w-0 flex-1"><span className="block text-[14.5px] font-medium">{source}</span><span className="mt-0.5 block truncate text-[11.5px] text-ink2">{detail.manual ?? (connected ? t`Connected as ${detail.account ?? "nell"}` : t`Not connected`)}</span></span><button type="button" disabled={!!detail.manual} aria-pressed={connected} onClick={() => toggleSource(source)} className={`min-h-[34px] shrink-0 rounded-full border px-3.5 text-[12px] font-semibold ${connected || detail.manual ? "border-rule bg-transparent text-ink2" : "border-accent bg-accent text-white"} disabled:cursor-default`}>{detail.manual ? t`Manual` : connected ? t`Disconnect` : t`Connect`}</button></div>
        {connected && !detail.manual && <button type="button" aria-pressed={!hidden} onClick={() => toggleSourceVisibility(source)} className="flex min-h-[34px] items-center gap-2.5 px-[68px] pb-2.5 text-left"><Icon name={hidden ? "circle" : "check-circle"} filled={!hidden} size={14} className={!hidden ? "text-accent" : "text-ink2"}/><span className="text-[11.5px] text-ink2">{hidden ? t`Hidden from LivePulse` : t`Included in LivePulse`}</span></button>}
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
    ["paper-livepulse-beside-posts", t`Show beside my posts`, t`A small pulse line under your name in the timeline`, "list-bullets"],
    ["paper-livepulse-pause-after-post", t`Pause while I post`, t`Hides the pulse for an hour after you publish`, "pause"],
    ["paper-livepulse-history", t`Keep an Activity tab`, t`Adds an Activity tab to your profile`, "clock-countdown"],
  ];
  const liveRows = sources.filter((source) => !hiddenSources.includes(source) && !!livePreview[source]).map((source) => ({ source, ...livePreview[source] }));
  return <PageFrame title={t`Connections`}>
    <section className="mx-4 mt-2 rounded-[18px] border border-rule bg-surface p-4">
      <div className="flex items-start gap-3"><span className={`mt-0.5 grid h-[34px] w-[34px] shrink-0 place-items-center rounded-full ${enabled ? "bg-accent/10 text-accent" : "bg-chip text-ink2"}`}><span className={`h-[9px] w-[9px] rounded-full ${enabled ? "animate-pulse bg-accent" : "bg-ink2"}`}/></span><span className="min-w-0 flex-1"><span className="block font-serif text-[19px] font-semibold leading-tight"><Trans>LivePulse</Trans></span><span className="mt-1 block text-[12px] leading-[1.5] text-ink2"><Trans>Share what you are playing, watching or listening to. Anything live stacks on your profile; each row clears a few minutes after you stop.</Trans></span></span><button type="button" role="switch" aria-checked={enabled} aria-label={t`Enable LivePulse`} onClick={setEnabledState} className={`mt-1 flex h-[27px] w-11 shrink-0 items-center rounded-full p-[3px] transition-colors ${enabled ? "justify-end bg-accent" : "justify-start bg-rule"}`}><span className="h-[21px] w-[21px] rounded-full bg-white shadow-sm"/></button></div>
      {enabled && liveRows.length > 0 && <div className="mt-3 overflow-hidden rounded-[14px] border border-hair bg-chip/50">{liveRows.map((row, index) => <div key={row.source} className={`flex items-center gap-3 px-3 py-3 ${index ? "border-t border-hair" : ""}`}><span className="relative grid h-11 w-11 shrink-0 place-items-center rounded-[9px] bg-[linear-gradient(145deg,#657d8d,#35454f)] text-white"><Icon name={row.icon} size={18}/><span className="absolute -bottom-1 -right-1 grid h-[17px] w-[17px] place-items-center rounded-full border border-surface bg-surface text-accent"><Icon name={row.icon} size={10}/></span></span><span className="min-w-0 flex-1"><span className="block truncate text-[11.5px] text-ink2">{row.source === "Spotify" ? t`Listening to Spotify` : t`Playing Outer Wilds`}</span><span className="block truncate text-[14.5px] font-semibold">{row.title}</span><span className="block truncate font-mono text-[10.5px] text-ink2">{row.meta}</span></span><span className="flex h-[9px] items-end gap-[2px]" aria-label={t`Live activity`}><i className="h-2 w-0.5 animate-pulse rounded bg-accent"/><i className="h-[9px] w-0.5 animate-pulse rounded bg-accent [animation-delay:120ms]"/><i className="h-1.5 w-0.5 animate-pulse rounded bg-accent [animation-delay:240ms]"/></span></div>)}</div>}
    </section>
    <h2 className="px-5 pb-2 pt-5 font-mono text-[10px] uppercase tracking-wider text-ink2"><Trans>Sources</Trans></h2>
    <div className="divide-y divide-hair border-y border-rule bg-surface">{catalog.map((item) => { const count = item.services.filter((source) => sources.includes(source)).length; return <button key={item.title} type="button" onClick={() => setCategory(item.title)} className={`flex min-h-[58px] w-full items-center gap-3 px-5 text-left ${enabled ? "" : "opacity-50"}`}><span className={`grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[9px] ${count ? "bg-accent/10 text-accent" : "bg-chip text-ink2"}`}><Icon name={item.icon} size={17}/></span><span className="min-w-0 flex-1"><span className="block text-[14px] font-medium">{item.title}</span><span className="block truncate text-[11px] text-ink2">{count ? t`${item.verb} ${count} connected` : t`Nothing connected`}</span></span>{count > 0 && <span className="font-mono text-[9px] uppercase tracking-wide text-ink2"><Trans>{count} linked</Trans></span>}<Icon name="caret-right" size={14} className="text-ink2"/></button>; })}</div>
    <h2 className="px-5 pb-2 pt-5 font-mono text-[10px] uppercase tracking-wider text-ink2"><Trans>Visibility</Trans></h2>
    <div className="border-y border-rule bg-surface px-5 py-3.5"><div className="flex items-start gap-3"><Icon name="squares-four" size={17} className="mt-0.5 text-ink2"/><span className="min-w-0 flex-1"><span className="block text-[14px] font-medium"><Trans>Presence layout</Trans></span><span className="mt-1 block text-[11px] leading-[1.45] text-ink2"><Trans>Stacked shows every live source at once. Carousel cycles one at a time.</Trans></span></span></div><div className="mt-3 flex gap-1 rounded-[11px] bg-chip p-[3px]">{[["stack", t`Stacked`], ["card", t`Carousel`]].map(([id, label]) => <button key={id} type="button" aria-pressed={layout === id} onClick={() => select("paper-livepulse-layout", id, setLayout)} className={`flex-1 rounded-lg px-2 py-2 text-[12px] font-medium ${layout === id ? "bg-surface text-ink shadow-sm" : "text-ink2"}`}>{label}</button>)}</div></div>
    <div className="mt-2 divide-y divide-hair border-y border-rule bg-surface">{prefs.map(([key, title, detail, icon]) => { const active = prefsOn[key] ?? true; return <button key={key} type="button" aria-pressed={active} onClick={() => select(key, active ? "off" : "on", () => setPrefsOn((current) => ({ ...current, [key]: !active })))} className="flex min-h-[60px] items-center gap-3 px-5 text-left"><Icon name={icon} size={17} className="shrink-0 text-ink2"/><span className="min-w-0 flex-1"><span className="block text-[13px] font-medium">{title}</span><span className="mt-0.5 block text-[11px] text-ink2">{detail}</span></span><span className={`relative h-[24px] w-10 rounded-full ${active ? "bg-accent" : "bg-rule"}`}><span className={`absolute top-[3px] h-[18px] w-[18px] rounded-full bg-white transition-all ${active ? "left-[19px]" : "left-[3px]"}`}/></span></button>; })}</div>
    <p className="px-5 pb-8 pt-4 font-mono text-[10px] leading-[1.5] text-ink2"><Trans>Activity stays on your device until LivePulse publishes it. Disconnecting a source removes its history from your profile straight away.</Trans></p>
  </PageFrame>;
}

export { LabelersPage } from "./ContentLabelSettings";
