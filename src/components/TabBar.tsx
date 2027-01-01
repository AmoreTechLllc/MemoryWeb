import { t } from "@lingui/core/macro";
import { useEffect, useState } from "react";
import { f7 } from "framework7-react";
import Avatar from "./ui/Avatar";
import Icon from "./ui/Icon";
import { showBars, useBarsHidden } from "../lib/barScroll";
import { backToRoot } from "../lib/nav";
import { designAvatar } from "../lib/designAssets";
import { useSettingEnabled } from "../lib/settings";
import { prepareClipTabChange } from "../lib/clipPlayback";
import type { Platform } from "../lib/platform";
import { useStripButton, type SideRail } from "../lib/sideRail";
import { actorImageUrl, currentProfileName, useCurrentProfile } from "../lib/api/profile";
import { useChatBadge } from "../lib/chatUnread";

export type TabId =
  | "home"
  | "groups"
  | "clips"
  | "feeds"
  | "messages"
  | "profile";

type Tab = {
  id: TabId;
  label: string;
  icon?: string;
  avatar?: boolean;
};

const tabs: Tab[] = [
  { id: "home", label: t`Home`, icon: "house" },
  { id: "groups", label: t`Groups`, icon: "users-three" },
  { id: "clips", label: t`Clips`, icon: "play-circle" },
  { id: "feeds", label: t`Feeds`, icon: "squares-four" },
  { id: "messages", label: t`Chat`, icon: "chat-teardrop-dots" },
  { id: "profile", label: t`Profile`, avatar: true },
];

const profileAvatar = designAvatar("Damon Outlaw", 180);

export default function TabBar({
  platform,
  active,
  rail = null,
}: {
  platform: Platform;
  active: TabId;
  /** iPhone Duo: the tabs and New post go down the side, under the clock. */
  rail?: SideRail | null;
}) {
  const { session, profile } = useCurrentProfile();
  const chatBadge = useChatBadge();
  const ios = platform === "ios";
  const hidden = useBarsHidden();
  const keepClipsPlaying = useSettingEnabled("clip-pip", true);
  const accountName = session ? currentProfileName(profile, session) : "Damon Outlaw";
  const accountAvatar = session ? actorImageUrl(profile?.icon) : profileAvatar;
  // Settings, the composer and a conversation use the bottom of the screen themselves, in whichever tab they were opened.
  const [path, setPath] = useState("");
  const composing = path.startsWith("/compose/");
  const makingFeed = /^\/feeds\/(new|edit)\//.test(path);
  const stripButton = useStripButton();
  const routeHides = path.startsWith("/settings/") || makingFeed || /^\/(thread|post|activity\/post)\//.test(path) || composing;

  useEffect(() => {
    const syncRoute = () => {
      setPath(f7.views.current?.router?.currentRoute?.path ?? "");
    };
    f7.on("routeChange", syncRoute);
    syncRoute();
    return () => f7.off("routeChange", syncRoute);
  }, [active]);

  const selectTab = (next: TabId) => {
    if (active === "clips" && next !== "clips")
      prepareClipTabChange(false, keepClipsPlaying);
    if (next === "clips") prepareClipTabChange(true, keepClipsPlaying);
    // Pages such as Explore open on top of a tab. Home always goes to the feed; other tabs go back to their
    // first page when tapped again.
    if (next === "home" || next === active) backToRoot(next);
    f7.tab.show(`#view-${next}`);
  };

  const compose = () => {
    if (active === "clips") prepareClipTabChange(false, keepClipsPlaying);
    f7.tab.show("#view-home");
    if (!f7.views.main.router.currentRoute.path.startsWith("/compose/")) f7.views.main.router.navigate("/compose/");
  };

  // Switching tabs always brings the bar back
  useEffect(() => {
    showBars();
  }, [active]);

  const wrap = ios
    ? "h-[62px] w-[calc(100%-28px)] max-w-[452px] rounded-[31px] border border-glass-border bg-glass-bg p-1 backdrop-blur-[9px] backdrop-saturate-[1.9] shadow-[0_8px_28px_rgba(20,16,12,.12),inset_0_1px_0_rgba(255,255,255,.5)]"
    : "bottom-0 h-[66px] w-full max-w-[480px] items-start bg-bar px-1 pt-[9px]";

  // The highlight behind the active tab
  const pill = (isActive: boolean, avatar?: boolean) =>
    rail
      ? `app-rail-item w-11 rounded-full ${isActive ? "bg-pill-ios" : ""}`
      : ios
      ? `h-[54px] w-full rounded-[27px] ${isActive ? "bg-pill-ios" : ""}`
      : `h-[34px] rounded-full ${isActive && !avatar ? "w-16 bg-pill-md" : "w-[54px]"}`;

  const items = tabs.map((entry) => {
    const isActive = active === entry.id;
    const badge = entry.id === "messages" ? chatBadge : undefined;
    return (
      <button
        key={entry.id}
        type="button"
        aria-label={badge ? t`${entry.label}, ${badge} unread` : entry.label}
        aria-current={isActive ? "page" : undefined}
        onClick={() => selectTab(entry.id)}
        className={`flex min-w-0 items-center justify-center ${
          rail ? "w-full" : ios ? "h-full flex-1" : "h-10.5 flex-1"
        } ${isActive ? (ios ? "text-accent-ico" : "text-ink") : "text-ink2"}`}
      >
        <span
          className={`relative flex items-center justify-center transition-[background-color,width] duration-450 ${pill(isActive, entry.avatar)}`}
        >
          {entry.avatar ? (
            <span className="relative block h-6.75 w-6.75">
              <Avatar name={accountName} src={accountAvatar} size={27} />
              <span
                className="absolute inset-0 rounded-full"
                style={{
                  boxShadow: isActive
                    ? `inset 0 0 0 2px ${ios ? "var(--accent)" : "var(--ink)"}`
                    : "inset 0 0 0 1px var(--rule)",
                }}
              />
            </span>
          ) : (
            <Icon
              name={entry.icon ?? "user"}
              filled={isActive}
              size={ios ? 24 : 23}
            />
          )}
          {badge && (
            <span className="absolute right-2 top-px grid h-4 min-w-4 place-items-center rounded-full border-[1.5px] border-surface bg-[#c8412a] px-1 font-mono text-[11px] font-semibold leading-none text-white">
              {badge}
            </span>
          )}
        </span>
      </button>
    );
  });

  if (rail && makingFeed && stripButton)
    return (
      <div className="app-rail app-rail-one">
        <button type="button" aria-label={stripButton.label} onClick={stripButton.onClick} className="app-rail-item grid w-11 shrink-0 place-items-center rounded-full bg-chip text-ink">
          <Icon name={stripButton.icon} size={20} />
        </button>
      </div>
    );

  if (rail)
    return (
      <div className="app-rail">
        <button
          type="button"
          aria-label={t`New post`}
          disabled={composing}
          onClick={compose}
          className="app-rail-item grid w-11 shrink-0 place-items-center rounded-full border border-white/35 bg-accent text-[#fffefb] transition-opacity active:opacity-80 disabled:opacity-40"
        >
          <Icon name="pencil-simple-line" size={19} />
        </button>
        <nav className="app-rail-tabs">{items}</nav>
      </div>
    );

  return (
    <nav
      className={`app-tabbar fixed left-1/2 z-5100 flex ${wrap} ${routeHides ? "pointer-events-none" : ""}`}
      aria-hidden={routeHides}
      style={{
        bottom: ios ? "22px" : undefined,
        transform: `translateX(-50%) translateY(${hidden || routeHides ? "calc(100% + 40px)" : "0px"})`,
        transition: "transform .4s cubic-bezier(.32,.72,0,1)",
      }}
    >
      {items}
    </nav>
  );
}
