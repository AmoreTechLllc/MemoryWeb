import { useState } from "react";
import Avatar from "../../components/ui/Avatar";
import Icon from "../../components/ui/Icon";
import Screen from "../../components/Screen";
import { useShell } from "../../components/shell";
import { designAvatar } from "../../lib/designAssets";
import { go } from "../../lib/nav";
import { followRequests, useFollowRequests } from "../../lib/followRequests";
import { useSettingEnabled, useStoredSetting } from "../../lib/settings";

type ActivityKind = "react" | "reply" | "follow" | "accepted" | "quote" | "repost" | "mention";
type ActivityItem = {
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

const activityItems: ActivityItem[] = [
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

const activityCopy: Record<ActivityKind, string> = {
  react: "reacted to your post",
  reply: "replied to your post",
  follow: "followed you",
  accepted: "accepted your follow request",
  quote: "quoted your post",
  repost: "reposted your post",
  mention: "mentioned you",
};

const activityIcon: Record<ActivityKind, string> = {
  react: "hand-heart",
  reply: "chat-teardrop-text",
  follow: "user-plus",
  accepted: "user-check",
  quote: "quotes",
  repost: "repeat",
  mention: "at",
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

export default function ActivityPage() {
  const { openDrawer } = useShell();
  const [read, setRead] = useState<string[]>([]);
  const [expanded, setExpanded] = useState<string[]>([]);
  const [following, setFollowing] = useState<string[]>(["Kenji Alvarez", "Theo Ruiz"]);
  const { states: requestStates, pending: pendingRequests } = useFollowRequests();
  const requestsEnabled = useSettingEnabled("approve-followers", true);
  const alertAccountSnapshot = useStoredSetting("paper-alert-accounts", "");
  let alertPreferences: Record<string, boolean> = {};
  try {
    const parsed: unknown = JSON.parse(alertAccountSnapshot);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) alertPreferences = parsed as Record<string, boolean>;
  } catch { /* Unconfigured alert preferences leave the activity list unchanged. */ }
  const alertPreferenceByName: Record<string, string> = { "Ines Whitlock": "@ines@photog.social", "Wayne Tsai": "@wayne", "Priya Raman": "@priya" };
  const visibleActivityItems = activityItems.map((item) => ({
    ...item,
    people: item.people.filter((name) => {
      const handle = alertPreferenceByName[name];
      return !handle || alertPreferences[handle] !== false;
    }),
  })).filter((item) => item.people.length > 0);
  const markAllRead = () => setRead(visibleActivityItems.filter((item) => item.unread).map((item) => item.id));

  const openActivity = (item: ActivityItem) => {
    setRead((current) => current.includes(item.id) ? current : [...current, item.id]);
    if (item.kind === "follow" || item.kind === "accepted") go("/activity/profile/");
    else if (item.postId) go(`/activity/post/${item.postId}/`);
  };

  return (
    <Screen ownHeader contentClassName="p-0 pb-[calc(68px+env(safe-area-inset-bottom))]">
      <header className="flex items-center justify-between gap-3 px-5 pb-3 pt-[calc(env(safe-area-inset-top)+6px)]">
        <button type="button" aria-label="Open menu" onClick={openDrawer} className="grid h-8.5 w-8.5 place-items-center rounded-full bg-chip"><Icon name="sidebar-simple" size={17}/></button>
        <h1 className="font-serif text-[28px] font-semibold tracking-[-0.02em]">Activity.</h1>
        <button type="button" onClick={markAllRead} className="rounded-full border border-rule bg-surface px-3.5 py-2 text-[12px] font-semibold text-ink">Mark all read</button>
      </header>

      {requestsEnabled && pendingRequests > 0 && <button type="button" onClick={() => go("/requests/")} className="flex w-full items-center gap-3 border-y border-rule bg-surface px-5 py-3 text-left transition-colors active:bg-chip">
        <span className="flex shrink-0 pl-2">{followRequests.filter((request) => !requestStates[request.id]).slice(0, 3).map((request, index) => <span key={request.id} className={`relative rounded-full border-2 border-surface ${index ? "-ml-2" : ""}`} style={{ zIndex: 3 - index }}><Avatar name={request.name} src={designAvatar(request.name)} size={30}/></span>)}</span>
        <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold">Follow requests</span><span className="block truncate text-[13px] text-ink2">{pendingRequests} {pendingRequests === 1 ? "person wants" : "people want"} to follow you{followRequests.some((request) => request.alreadyFollowing && !requestStates[request.id]) ? " · 1 you follow" : ""}</span></span>
        <Icon name="caret-right" size={16} className="shrink-0 text-ink2"/>
      </button>}

      {(["Today", "This week"] as const).map((section) => <section key={section}>
        <h2 className="border-b border-rule px-5 pb-2 pt-4 font-mono text-[11px] uppercase tracking-wider text-ink2">{section}</h2>
        <div>
          {visibleActivityItems.filter((item) => item.section === section).map((item) => {
            const grouped = item.kind === "react" || item.kind === "repost" || item.kind === "follow";
            const isExpanded = expanded.includes(item.id);
            const others = item.people.length - 1;
            const kindColor = item.kind === "reply" || item.kind === "quote" || item.kind === "mention" ? "text-ink2" : item.kind === "repost" || item.kind === "accepted" ? "text-[#43815f]" : "text-accent";
            return <article key={item.id} onClick={() => openActivity(item)} className="flex cursor-pointer items-start gap-2 border-b border-hair bg-surface py-3 pl-0 pr-5">
              <div className="flex w-5.5 flex-none justify-center pt-3"><span className={`h-1.75 w-1.75 rounded-full ${item.unread && !read.includes(item.id) ? "bg-accent" : "bg-transparent"}`}/></div>
              <div className={`flex h-7.5 w-6.5 flex-none items-center justify-center ${kindColor}`}>
                {item.emoji ? <span className="text-[17px] leading-none">{item.emoji}</span> : <Icon name={activityIcon[item.kind]} size={18} filled={item.kind === "follow"}/>}
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-1.75">
                {grouped && <div className="flex items-center">
                  {item.people.slice(0, 5).map((name, index) => <button key={name} type="button" aria-label={`Open ${name}`} onClick={(event) => { event.stopPropagation(); go("/profile/"); }} className={`relative h-7.5 w-7.5 shrink-0 overflow-hidden rounded-full border-2 border-surface ${index ? "-ml-1.75" : ""}`}><Avatar name={name} src={designAvatar(name)} size={30}/></button>)}
                  {item.people.length > 1 && <button type="button" aria-label={isExpanded ? "Hide people" : `Show all ${item.people.length} people`} aria-expanded={isExpanded} onClick={(event) => { event.stopPropagation(); setExpanded((current) => isExpanded ? current.filter((id) => id !== item.id) : [...current, item.id]); }} className="ml-1 flex h-11 min-w-11 items-center gap-1 text-ink2"><Icon name={isExpanded ? "arrow-up" : "caret-down"} size={15}/>{item.people.length > 5 && !isExpanded && <span className="font-mono text-xs">+{item.people.length - 5}</span>}</button>}
                </div>}

                {isExpanded && grouped && <div className="-mt-1 mb-1 flex flex-col">
                  {item.people.map((name) => <div key={name} className="flex items-center gap-2.75 py-1.5" onClick={(event) => event.stopPropagation()}>
                    <Avatar name={name} src={designAvatar(name)} size={34}/><div className="min-w-0 flex-1"><span className="block truncate text-[14px] font-semibold">{name}</span><span className="block truncate font-mono text-[10px] text-ink2">{activityHandles[name]}</span></div>
                    <button type="button" aria-label={following.includes(name) ? "Following" : "Follow back"} onClick={() => setFollowing((current) => current.includes(name) ? current.filter((person) => person !== name) : [...current, name])} className={`grid h-9.5 w-9.5 place-items-center rounded-full border ${following.includes(name) ? "border-[#43815f]/30 bg-[#43815f]/10 text-[#43815f]" : "border-rule bg-surface text-ink"}`}><Icon name={following.includes(name) ? "check" : item.kind === "follow" ? "users" : "user-plus"} size={16} filled={following.includes(name)}/></button>
                  </div>)}
                </div>}

                <p className="text-[13.5px] leading-[1.4] text-ink"><strong className="font-bold">{item.people[0]}</strong>{grouped && others > 0 ? ` and ${others} ${others === 1 ? "other" : "others"} ` : " "}{activityCopy[item.kind]} <span className="whitespace-nowrap font-mono text-[11px] text-ink2">· {item.when}</span></p>
                {item.via && <div className="-mt-1 flex flex-wrap items-center gap-x-1.5 text-[12.5px] leading-[1.4] text-ink2"><span>via {item.via.type}</span><button type="button" onClick={(event) => { event.stopPropagation(); go(item.via?.type === "Starter Pack" ? "/starter-packs/" : "/lists/"); }} className="flex min-h-11 items-center gap-1 font-semibold text-ink"><Icon name={item.via.type === "Starter Pack" ? "users-three" : "list-bullets"} size={14} className="text-accent"/>{item.via.name}</button></div>}
                {item.reply && <p className="font-serif text-[16px] leading-[1.35]">{item.reply}</p>}
                {item.post && <p className="font-mono text-[11px] leading-[1.45] text-ink2">“{item.post}”</p>}
              </div>
            </article>;
          })}
        </div>
      </section>)}
    </Screen>
  );
}
