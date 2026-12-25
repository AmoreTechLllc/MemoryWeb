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
import { actorImageUrl, currentProfileName, useCurrentProfile } from "../lib/api/profile";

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
  badge?: string;
  avatar?: boolean;
};

const tabs: Tab[] = [
  { id: "home", label: "Home", icon: "house" },
  { id: "groups", label: "Groups", icon: "users-three" },
  { id: "clips", label: "Clips", icon: "play-circle" },
  { id: "feeds", label: "Feeds", icon: "squares-four" },
  { id: "messages", label: "Chat", icon: "chat-teardrop-dots", badge: "9+" },
  { id: "profile", label: "Profile", avatar: true },
];

const profileAvatar = designAvatar("Damon Outlaw", 180);

export default function TabBar({
  platform,
  active,
}: {
  platform: Platform;
  active: TabId;
}) {
  const { session, profile } = useCurrentProfile();
  const ios = platform === "ios";
  const hidden = useBarsHidden();
  const keepClipsPlaying = useSettingEnabled("clip-pip", true);
  const accountName = session ? currentProfileName(profile, session) : "Damon Outlaw";
  const accountAvatar = session ? actorImageUrl(profile?.icon) : profileAvatar;
  // Settings and the composer use the bottom of the screen themselves, in whichever tab they were opened.
  const [routeHides, setRouteHides] = useState(false);

  useEffect(() => {
    const syncRoute = () => {
      const path = f7.views.current?.router?.currentRoute?.path ?? "";
      setRouteHides(path.startsWith("/settings/") || path.startsWith("/compose/"));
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

  // Switching tabs always brings the bar back
  useEffect(() => {
    showBars();
  }, [active]);

  const wrap = ios
    ? "h-[62px] w-[calc(100%-28px)] max-w-[452px] rounded-[31px] border border-glass-border bg-glass-bg p-1 backdrop-blur-[9px] backdrop-saturate-[1.9] shadow-[0_8px_28px_rgba(20,16,12,.12),inset_0_1px_0_rgba(255,255,255,.5)]"
    : "bottom-0 h-[66px] w-full max-w-[480px] items-start bg-bar px-1 pt-[9px]";

  // The highlight behind the active tab
  const pill = (isActive: boolean, avatar?: boolean) =>
    ios
      ? `h-[54px] w-full rounded-[27px] ${isActive ? "bg-pill-ios" : ""}`
      : `h-[34px] rounded-full ${isActive && !avatar ? "w-16 bg-pill-md" : "w-[54px]"}`;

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
      {tabs.map((t) => {
        const isActive = active === t.id;
        return (
          <button
            key={t.id}
            type="button"
            aria-label={t.label}
            aria-current={isActive ? "page" : undefined}
            onClick={() => selectTab(t.id)}
            className={`flex min-w-0 flex-1 items-center justify-center ${
              ios ? "h-full" : "h-10.5"
            } ${isActive ? (ios ? "text-accent-ico" : "text-ink") : "text-ink2"}`}
          >
            <span
              className={`relative flex items-center justify-center transition-[background-color,width] duration-450 ${pill(isActive, t.avatar)}`}
            >
              {t.avatar ? (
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
                  name={t.icon ?? "user"}
                  filled={isActive}
                  size={ios ? 24 : 23}
                />
              )}
              {t.badge && !session && (
                <span className="absolute right-2 top-px grid h-4 min-w-4 place-items-center rounded-full border-[1.5px] border-surface bg-[#c8412a] px-1 font-mono text-[11px] font-semibold leading-none text-white">
                  {t.badge}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
