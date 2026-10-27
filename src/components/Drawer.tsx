import { f7 } from "framework7-react";
import Avatar from "./ui/Avatar";
import Icon from "./ui/Icon";
import type { TabId } from "./TabBar";
import { designAvatar } from "../lib/designAssets";

const primaryLinks = [
  { to: "/", icon: "house", label: "Home", end: true },
  { to: "/clips/", icon: "play-circle", label: "Clips" },
  { to: "/feeds/", icon: "squares-four", label: "Feeds" },
  { to: "/activity/", icon: "bell", label: "Activity", badge: "4" },
  { to: "/profile/", icon: "user", label: "Profile" },
];

const libraryLinks = [
  { icon: "chat-teardrop-dots", label: "Messages", badge: "9+", to: "/messages/" },
  { icon: "bookmark-simple", label: "Saved", to: "/saved/" },
  { icon: "list-bullets", label: "Lists", to: "/feeds/" },
  { icon: "users-three", label: "Starter packs", to: "/starter-packs/" },
  { icon: "shield-check", label: "Labelers", to: "/labelers/" },
];

const tabForPath: Partial<Record<string, TabId>> = {
  "/": "home",
  "/clips/": "clips",
  "/feeds/": "feeds",
  "/messages/": "messages",
  "/profile/": "profile",
};

const profileAvatar = designAvatar("@mara@coast.social", 180);

type DrawerProps = {
  open: boolean;
  onClose: () => void;
  activeTab: TabId;
};

export default function Drawer({ open, onClose, activeTab }: DrawerProps) {
  const currentPath = f7.views.main?.router?.currentRoute?.path ?? "/";
  const normalizedCurrent = currentPath === "/" ? "/" : currentPath.replace(/\/+$/, "");

  const navigate = (to: string) => {
    onClose();
    if (to === "/saved/") {
      f7.tab.show("#view-profile");
      f7.views.current.router.navigate(to);
      return;
    }
    const tab = tabForPath[to];
    if (tab) {
      if (tab === "home" && currentPath !== "/") {
        f7.views.main.router.navigate("/");
      }
      f7.tab.show(`#view-${tab}`);
      return;
    }

    // Activity and drawer-only destinations live on the main view's stack.
    f7.tab.show("#view-home");
    if (to !== currentPath) f7.views.main.router.navigate(to);
  };

  const linkClass = (active: boolean) =>
    `flex h-[42px] w-full items-center gap-3 rounded-xl px-3 text-left text-[14px] font-medium transition-colors ${
      active ? "bg-chip text-ink" : "text-ink2 hover:bg-chip/70 hover:text-ink"
    }`;

  const renderLink = (link: (typeof primaryLinks)[number]) => {
    const normalizedTarget = link.to === "/" ? "/" : link.to.replace(/\/+$/, "");
    const active = link.to === "/activity/"
      ? normalizedCurrent === normalizedTarget
      : activeTab === (link.to === "/" ? "home" : link.to.slice(1, -1));

    return (
      <button key={link.to} type="button" onClick={() => navigate(link.to)} className={linkClass(active)}>
        <Icon name={link.icon} size={20} className={active ? "text-accent" : ""} />
        <span className="flex-1">{link.label}</span>
        {"badge" in link && link.badge && (
          <span className="grid h-4.5 min-w-4.5 place-items-center rounded-full bg-[#c8412a] px-1 font-mono text-[10px] font-semibold text-white">
            {link.badge}
          </span>
        )}
      </button>
    );
  };

  return (
    <div className={`fixed inset-0 z-6000 h-dvh ${open ? "" : "pointer-events-none"}`} aria-hidden={!open}>
      <div
        onClick={onClose}
        className={`absolute inset-0 bg-black/55 transition-opacity duration-300 ${open ? "opacity-100" : "opacity-0"}`}
      />

      <aside
        className={`absolute left-0 top-0 flex h-full min-h-0 w-75 max-w-[85%] flex-col border-r border-rule bg-surface shadow-2xl transition-transform duration-300 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center gap-3 px-5 pb-4 pt-[calc(env(safe-area-inset-top)+20px)]">
          <Avatar name="Mara Okonjo" src={profileAvatar} size={54} />
          <button type="button" onClick={() => navigate("/profile/")} className="min-w-0 flex-1 text-left">
            <span className="block truncate font-serif text-[20px] font-semibold leading-tight">Mara Okonjo</span>
            <span className="mt-1 block truncate font-mono text-[10px] text-ink2">@mara@coast.social</span>
          </button>
          <button
            onClick={onClose}
            aria-label="Close panel"
            className="grid h-8.5 w-8.5 shrink-0 place-items-center rounded-full border border-rule text-ink2"
          >
            <Icon name="x" size={17} />
          </button>
        </div>

        <div className="flex items-center gap-4 px-5 pb-4 font-mono text-[11px] text-ink2">
          <span><strong className="font-semibold text-ink">1,208</strong> followers</span>
          <span><strong className="font-semibold text-ink">412</strong> following</span>
        </div>

        <nav aria-label="Main menu" className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-3 pb-3">
          <div className="flex flex-col gap-1">{primaryLinks.map(renderLink)}</div>

          <div className="my-3 border-t border-hair" />

          <div className="flex flex-col gap-1">
            {libraryLinks.map((link) => {
              const to = link.to;
              const badge = "badge" in link ? link.badge : undefined;
              return (
                <button
                  key={link.label}
                  type="button"
                  onClick={() => navigate(to)}
                  className={linkClass(activeTab === (to === "/messages/" ? "messages" : "") || normalizedCurrent === to.replace(/\/+$/, ""))}
                >
                  <Icon name={link.icon} size={20} />
                  <span className="flex-1">{link.label}</span>
                  {badge && (
                    <span className="grid h-4.5 min-w-4.5 place-items-center rounded-full bg-[#c8412a] px-1 font-mono text-[10px] font-semibold text-white">
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="my-3 border-t border-hair" />

          <button type="button" onClick={() => navigate("/settings/")} className={linkClass(normalizedCurrent === "/settings")}>
            <Icon name="settings" size={20} />
            <span className="flex-1">Settings</span>
          </button>
        </nav>

        <div className="sticky bottom-0 z-10 flex shrink-0 items-center border-t border-hair bg-surface px-4 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-2">
          <button type="button" onClick={onClose} className="flex min-h-11 flex-1 items-center gap-2.5 px-1 text-left text-[12px] text-ink2">
            <Icon name="sign-out" size={17} />
            Sign out
          </button>
          <span className="font-mono text-[9px] text-ink2">v1.4</span>
        </div>
      </aside>
    </div>
  );
}
