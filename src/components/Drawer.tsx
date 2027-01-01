import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { f7 } from "framework7-react";
import AccountRow from "./AccountRow";
import Avatar from "./ui/Avatar";
import ChoiceDialog, { type Choice } from "./ui/ChoiceDialog";
import Icon from "./ui/Icon";
import type { TabId } from "./TabBar";
import { designAvatar } from "../lib/designAssets";
import { backToRoot } from "../lib/nav";
import { useSideRail } from "../lib/sideRail";
import { getPlatform } from "../lib/platform";
import { useSettingEnabled } from "../lib/settings";
import { prepareClipTabChange } from "../lib/clipPlayback";
import { MemoryApiRequestError } from "../lib/api/client";
import { useActivityBadge } from "../lib/api/activity";
import { useChatBadge } from "../lib/chatUnread";
import { actorCount, actorImageUrl, currentProfileHandle, currentProfileName, useCurrentProfile } from "../lib/api/profile";
import { isWriting } from "../lib/appUpdate";
import { rememberFace, type DeviceAccount } from "../lib/deviceAccounts";
import { formatLocale } from "../lib/i18n/format";
import { addAccount, switchAccount, useOtherAccounts } from "../lib/switchAccount";
import { toast } from "../lib/toast";

const primaryLinks = [
  { to: "/", icon: "house", label: t`Home`, end: true },
  { to: "/clips/", icon: "play-circle", label: t`Clips` },
  { to: "/feeds/", icon: "squares-four", label: t`Feeds` },
  { to: "/activity/", icon: "bell", label: t`Activity`, badge: "4" },
  { to: "/profile/", icon: "user", label: t`Profile` },
];

const libraryLinks = [
  { icon: "chat-teardrop-dots", label: t`Messages`, badge: "9+", to: "/messages/" },
  { icon: "bookmark-simple", label: t`Saved`, to: "/saved/" },
  { icon: "list-bullets", label: t`Lists`, to: "/feeds/" },
  { icon: "users-three", label: t`Starter packs`, to: "/starter-packs/" },
  { icon: "shield-check", label: t`Labelers`, to: "/labelers/" },
];

const tabForPath: Partial<Record<string, TabId>> = {
  "/": "home",
  "/clips/": "clips",
  "/feeds/": "feeds",
  "/messages/": "messages",
  "/profile/": "profile",
};

const profileAvatar = designAvatar("@dame.papersns.social", 180);

type DrawerProps = {
  open: boolean;
  persistent?: boolean;
  onClose: () => void;
  /** `all`: every account on this device. */
  onSignOut: (all: boolean) => void;
  activeTab: TabId;
};

export default function Drawer({ open, persistent = false, onClose, onSignOut, activeTab }: DrawerProps) {
  const { session, profile, counts } = useCurrentProfile();
  const unreadActivity = useActivityBadge();
  const unreadChat = useChatBadge();
  // The samples' badges are for signed-out visitors.
  const badgeOf = (link: { to: string; badge?: string }) => (!session ? link.badge : link.to === "/activity/" ? unreadActivity : link.to === "/messages/" ? unreadChat : undefined);
  const ios = getPlatform() === "ios";
  const standalone = window.matchMedia("(display-mode: standalone)").matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const rail = useSideRail();
  const compactBrowser = !standalone && window.innerHeight < 780;
  const keepClipsPlaying = useSettingEnabled("clip-pip", true);
  const currentPath = f7.views.main?.router?.currentRoute?.path ?? "/";
  const normalizedCurrent = currentPath === "/" ? "/" : currentPath.replace(/\/+$/, "");
  const accountName = session ? currentProfileName(profile, session) : "Damon Outlaw";
  const accountHandle = session ? currentProfileHandle(profile, session) : "@dame.papersns.social";
  const accountAvatar = session ? actorImageUrl(profile?.icon) : profileAvatar;
  const followers = session ? counts?.followers ?? actorCount(profile?.followers) : 1208;
  const following = session ? counts?.following ?? actorCount(profile?.following) : 412;

  const others = useOtherAccounts();
  const [accountsOpen, setAccountsOpen] = useState(false);
  const [changing, setChanging] = useState(false);
  const [asking, setAsking] = useState<{ title: string; text?: string; choices: Choice[] } | null>(null);
  const accountId = session?.user.id;
  const faceLoaded = Boolean(profile);
  useEffect(() => {
    if (accountId !== undefined && faceLoaded) rememberFace(accountId, { name: accountName, handle: accountHandle, avatar: accountAvatar });
  }, [accountId, faceLoaded, accountName, accountHandle, accountAvatar]);

  const change = (start: () => Promise<unknown>) => {
    const go = () => {
      setChanging(true);
      start()
        .catch((error) => toast(error instanceof MemoryApiRequestError ? error.message : t`Paper couldn’t change accounts. This device may be out of space.`))
        .finally(() => setChanging(false));
    };
    // On a wide screen the menu stays beside what is being written.
    if (!isWriting(document)) return go();
    setAsking({
      title: t`Change accounts?`,
      text: t`What you’re writing here isn’t saved and will be lost.`,
      choices: [{ label: t`Change accounts`, onPick: go, look: "danger" }],
    });
  };
  const pick = (account: DeviceAccount) => change(async () => {
    if (account.ended || !(await switchAccount(account.id))) await addAccount();
  });
  const askSignOut = () => {
    if (!session || !others.length) return onSignOut(false);
    setAsking({
      title: t`Sign out`,
      choices: [
        { label: t`Sign out of ${accountName}`, onPick: () => onSignOut(false), look: "main" },
        { label: t`Sign out of all accounts`, onPick: () => onSignOut(true), look: "danger" },
      ],
    });
  };

  const navigate = (to: string) => {
    onClose();
    if (activeTab === "clips" && to !== "/clips/") prepareClipTabChange(false, keepClipsPlaying);
    if (to === "/saved/") {
      f7.tab.show("#view-profile");
      f7.views.current.router.navigate(to);
      return;
    }
    const tab = tabForPath[to];
    if (tab) {
      if (tab === "clips") prepareClipTabChange(true, keepClipsPlaying);
      if (tab === "home" || tab === activeTab) backToRoot(tab);
      f7.tab.show(`#view-${tab}`);
      return;
    }

    // Activity and drawer-only destinations live on the main view's stack.
    f7.tab.show("#view-home");
    if (to !== currentPath) f7.views.main.router.navigate(to);
  };

  const linkClass = (active: boolean) =>
    `flex ${compactBrowser ? "h-[38px]" : "h-[42px]"} w-full items-center gap-3 rounded-xl px-3 text-left text-[14px] font-medium transition-colors ${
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
        {badgeOf(link) && (
          <span className="grid h-4.5 min-w-4.5 place-items-center rounded-full bg-[#c8412a] px-1 font-mono text-[10px] font-semibold text-white">
            {badgeOf(link)}
          </span>
        )}
      </button>
    );
  };

  return (
    <div className={`app-drawer fixed inset-0 z-6000 h-dvh ${open ? "" : "pointer-events-none"}`} aria-hidden={!open}>
      <div
        onClick={onClose}
        className={`app-drawer-backdrop absolute inset-0 bg-black/55 transition-opacity duration-300 ${open && !persistent ? "opacity-100" : "opacity-0"}`}
      />

      <aside
        className={`app-drawer-panel absolute left-0 top-0 flex h-full min-h-0 w-75 max-w-[85%] flex-col border-r border-rule bg-surface shadow-2xl transition-transform duration-300 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div aria-hidden="true" className="shrink-0" style={{ height: rail ? 14 : standalone ? (ios ? 50 : 34) : 0 }} />
        <div className={`shrink-0 px-[18px] ${compactBrowser ? "pb-[10px] pt-[2px]" : "pb-[15px] pt-[6px]"}`}>
          <div className="flex items-start justify-between">
            <Avatar name={accountName} src={accountAvatar} size={54} />
            <button
              onClick={onClose}
              aria-label={t`Close panel`}
              className="grid h-[30px] w-[30px] shrink-0 place-items-center rounded-full border border-rule bg-transparent text-ink2"
            >
              <Icon name="x" size={13} />
            </button>
          </div>
          <button
            type="button"
            disabled={!session}
            aria-expanded={session ? accountsOpen : undefined}
            aria-label={session ? t`${accountName}, ${accountHandle}. Change account` : undefined}
            onClick={() => setAccountsOpen((now) => !now)}
            className={`${compactBrowser ? "mt-2" : "mt-3"} flex w-full items-center gap-2 border-0 bg-transparent p-0 text-left text-ink`}
          >
            <span className="min-w-0 flex-1">
              <span className="block max-w-full truncate font-serif text-[21px] font-semibold leading-tight tracking-[-0.02em]">{accountName}</span>
              <span className="mt-1 block truncate font-mono text-[11px] tracking-[0.023em] text-ink2">{accountHandle}</span>
            </span>
            {session && <Icon name="caret-down" size={15} className={`shrink-0 text-ink2 transition-transform ${accountsOpen ? "rotate-180" : ""}`} />}
          </button>
          {session && accountsOpen && (
            <div role="group" aria-label={t`Accounts`} className="no-scrollbar mt-2 max-h-[232px] overflow-y-auto rounded-xl border border-rule px-3 py-1">
              {others.map((account) => <AccountRow key={account.id} account={account} disabled={changing} onPick={() => pick(account)} />)}
              <button type="button" disabled={changing} onClick={() => change(addAccount)} className="flex min-h-[44px] w-full items-center gap-3 text-left text-[14px] font-medium text-accent disabled:opacity-50">
                <span className="grid w-[34px] shrink-0 place-items-center"><Icon name="plus" size={18} /></span>
                <Trans>Add another account</Trans>
              </button>
            </div>
          )}
          <div className={`${compactBrowser ? "mt-[9px]" : "mt-[13px]"} flex items-baseline gap-4 font-mono text-[11px] text-ink2`}>
            <span><Trans><strong className="mr-[5px] text-[13px] font-semibold text-ink">{followers?.toLocaleString(formatLocale()) ?? "–"}</strong>followers</Trans></span>
            <span><Trans><strong className="mr-[5px] text-[13px] font-semibold text-ink">{following?.toLocaleString(formatLocale()) ?? "–"}</strong>following</Trans></span>
          </div>
        </div>

        <nav aria-label={t`Main menu`} className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-3 pb-3">
          <div className={`flex flex-col ${compactBrowser ? "gap-0" : "gap-1"}`}>{primaryLinks.map(renderLink)}</div>

          <div className={`${compactBrowser ? "my-2" : "my-3"} border-t border-hair`} />

          <div className={`flex flex-col ${compactBrowser ? "gap-0" : "gap-1"}`}>
            {libraryLinks.map((link) => {
              const to = link.to;
              const badge = badgeOf(link);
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

          <div className={`${compactBrowser ? "my-2" : "my-3"} border-t border-hair`} />

          <button type="button" onClick={() => navigate("/settings/")} className={linkClass(normalizedCurrent === "/settings")}>
            <Icon name="settings" size={20} />
            <span className="flex-1"><Trans>Settings</Trans></span>
          </button>
        </nav>

        <div className="flex flex-none items-center justify-between border-t border-rule bg-surface px-[18px] pb-[calc(env(safe-area-inset-bottom)+18px)] pt-[13px]">
          <button type="button" onClick={askSignOut} className="flex items-center gap-2 text-left text-[13px] font-medium text-ink2">
            <Icon name="sign-out" size={17} />
            <Trans>Sign out</Trans>
          </button>
          <span className="font-mono text-[11px] tracking-[0.041em] text-ink2">v1.4</span>
        </div>
      </aside>
      {asking && createPortal(
        <ChoiceDialog
          {...asking}
          choices={[...asking.choices.map((choice) => ({ ...choice, onPick: () => { setAsking(null); choice.onPick(); } })), { label: t`Cancel`, onPick: () => setAsking(null) }]}
          onDismiss={() => setAsking(null)}
        />,
        document.body,
      )}
    </div>
  );
}
