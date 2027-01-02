import { followAccountLanguage } from "./lib/i18n/accountLanguage";
import { useEffect, useMemo, useRef, useState } from "react";
import { App as F7App, f7ready, Views, View } from "framework7-react";
import ThemeProvider from "./theme/ThemeProvider";
import TabBar, { type TabId } from "./components/TabBar";
import AccountChangedNotice from "./components/AccountChangedNotice";
import Drawer from "./components/Drawer";
import MiniPlayer from "./components/MiniPlayer";
import QuickLook from "./components/QuickLook";
import PostFeedSheets from "./features/feeds/PostFeedSheets";
import ReportSheet from "./components/ReportSheet";
import TasteNotice from "./components/TasteNotice";
import ShellProvider from "./components/ShellProvider";
import { getPlatform } from "./lib/platform";
import OnboardingPage from "./features/onboarding/OnboardingPage";
import { isPodLaunch, isPodSignInCallback, leavePodSignInCallback, POD_LAUNCH_PATH, POD_SIGN_IN_CALLBACK_PATH, refreshSignedInUser } from "./lib/api/auth";
import { followAccountChanges } from "./lib/api/accountSync";
import { markReturnedFromApproval, useMemoryAppApproval } from "./lib/api/memoryApp";
import MemoryAppApprovalBanner from "./components/MemoryAppApprovalBanner";
import { readApiSession, useSignedInUserId } from "./lib/api/session";
import { claimDevice } from "./lib/deviceAccounts";
import { startPush } from "./lib/push";
import { signOutHere } from "./lib/switchAccount";
import { closeMiniPlayer } from "./lib/miniPlayer";
import { go } from "./lib/nav";
import { keepForReopening, keepOpenedLink, takeOpenedLink } from "./lib/openLink";
import { useSideRail } from "./lib/sideRail";
import routes from "./routes";

const platform = getPlatform();

const f7params = {
  name: "Paper",
  theme: platform === "ios" ? ("ios" as const) : ("md" as const),
  colors: { primary: "#6364ff" },
  // Framework7 cancels a tap on every link it isn't told is external, before the link's own handler runs.
  clicks: { externalLinks: '.external, a[target="_blank"]' },
  routes,
};

export default function App() {
  const [drawer, setDrawer] = useState(false);
  const rail = useSideRail();
  const [bookLayout, setBookLayout] = useState(
    () => window.matchMedia("(horizontal-viewport-segments: 2)").matches,
  );
  const [wideLayout, setWideLayout] = useState(
    () => window.matchMedia("(min-width: 760px)").matches
      && !window.matchMedia("(horizontal-viewport-segments: 2)").matches
      && !window.matchMedia("(vertical-viewport-segments: 2)").matches,
  );
  const [tab, setTab] = useState<TabId>("home");
  // Opened from the Pod's Apps page: someone already signed in here goes straight in, anyone else signs in first.
  const [launching] = useState(() => isPodLaunch() && !readApiSession());
  // The Pod provider's sign-in page sends the browser back to the onboarding screen, which finishes the sign-in.
  const [onboarded, setOnboarded] = useState(
    () => localStorage.getItem("paper-onboarding-complete") === "yes" && !isPodSignInCallback() && !launching,
  );
  const shell = useMemo(
    () => ({ openDrawer: () => setDrawer(true), platform }),
    [],
  );
  const handleSignOut = (all: boolean) => {
    setDrawer(false);
    void signOutHere({ all }).then((another) => { if (!another) setOnboarded(false); }, () => setOnboarded(false));
  };

  // Leave the launch address, so a reload or the Back button doesn't start another sign-in.
  useEffect(() => {
    if (window.location.pathname.replace(/\/+$/, "") === POD_LAUNCH_PATH) window.history.replaceState(null, "", "/");
  }, []);

  // The Pod also sends the browser to the callback address after approving Memory's permissions; the
  // approval check below runs again on this load and finishes Memory's setup on the Pod.
  useEffect(() => {
    if (window.location.pathname.replace(/\/+$/, "") === POD_SIGN_IN_CALLBACK_PATH && !isPodSignInCallback()) {
      markReturnedFromApproval();
      leavePodSignInCallback();
    }
  }, []);
  const memoryApproval = useMemoryAppApproval();

  // What is kept on this device is the signed-in account's, before another one is added.
  useEffect(() => claimDevice(), []);
  // Pushes: a tapped one opens its screen, and this device's subscription follows the account's choices.
  useEffect(() => startPush(), []);
  // A link to a pack opens that pack, after signing in when that comes first.
  useEffect(() => keepOpenedLink(), []);
  const linkedPage = useRef<string | null>(null);
  useEffect(() => {
    if (!onboarded) return;
    const page = takeOpenedLink();
    if (!page) return;
    linkedPage.current = page;
    // Once Framework7 has made the views.
    f7ready(() => setTimeout(() => go(page), 0));
  }, [onboarded]);
  // A filter, mute, follow or bookmark made on another device shows here too.
  useEffect(() => followAccountChanges(), []);
  // On a new device Paper speaks the account's language. Asked once Paper is entered: the answer can open it again,
  // which would interrupt a sign-in or sign-up.
  useEffect(() => {
    if (!onboarded) return;
    const controller = new AbortController();
    void followAccountLanguage(controller.signal, () => {
      if (linkedPage.current) keepForReopening(linkedPage.current);
    });
    return () => controller.abort();
  }, [onboarded]);
  // The account's Bluesky identity is often linked after sign-in: pick it up once Paper opens.
  useEffect(() => void refreshSignedInUser({ force: true }), []);

  // A screen whose session has ended (or that shows sample posts while signed out) asks for sign-in again.
  useEffect(() => {
    const showSignIn = () => {
      localStorage.removeItem("paper-onboarding-complete");
      setOnboarded(false);
    };
    window.addEventListener("paper:sign-in", showSignIn);
    return () => window.removeEventListener("paper:sign-in", showSignIn);
  }, []);

  // What the account was playing stops when it signs out, here or in another tab, or another one signs in.
  const accountId = useSignedInUserId();
  useEffect(() => closeMiniPlayer, [onboarded, accountId]);

  useEffect(() => {
    const settingsKey = "paper-settings-toggles";
    const migrationKey = "paper-alt-always-default-off-v2";
    const profileAltMigrationKey = "paper-profile-alt-default-off-v1";
    try {
      if (localStorage.getItem(migrationKey) !== "yes") {
        const stored: unknown = JSON.parse(localStorage.getItem(settingsKey) ?? "null");
        const previousDefaults = ["hide-tab-bar", "show-notes", "alt-profile", "story-home", "story-feeds", "autoplay-video", "clip-pip", "alerts-opt-in", "alt-nag", "alt-always", "thread-summaries", "reader-mark-read", "reader-images", "approve-followers", "live-event-banners"];
        if (Array.isArray(stored) && stored.length === previousDefaults.length && previousDefaults.every((item) => stored.includes(item))) {
          localStorage.setItem(settingsKey, JSON.stringify(stored.filter((item) => item !== "alt-always")));
          window.dispatchEvent(new Event("paper-settings-change"));
        }
        localStorage.setItem(migrationKey, "yes");
      }
      if (localStorage.getItem(profileAltMigrationKey) !== "yes") {
        const stored: unknown = JSON.parse(localStorage.getItem(settingsKey) ?? "null");
        if (Array.isArray(stored) && stored.includes("alt-profile")) {
          localStorage.setItem(settingsKey, JSON.stringify(stored.filter((item) => item !== "alt-profile")));
          window.dispatchEvent(new Event("paper-settings-change"));
        }
        localStorage.setItem(profileAltMigrationKey, "yes");
      }
    } catch {
      // Leave the existing preference in place if browser storage is unavailable.
    }
    const root = document.documentElement;
    root.dataset.typeSize = localStorage.getItem("paper-type-size") ?? "default";
    root.dataset.labelFloor = localStorage.getItem("paper-type-label-floor") === "off" ? "off" : "on";
  }, []);

  useEffect(() => {
    const bookQuery = window.matchMedia("(horizontal-viewport-segments: 2)");
    const wideQuery = window.matchMedia("(min-width: 760px)");
    const tabletopQuery = window.matchMedia("(vertical-viewport-segments: 2)");
    const updateLayouts = () => {
      setBookLayout(bookQuery.matches);
      setWideLayout(wideQuery.matches && !bookQuery.matches && !tabletopQuery.matches);
    };
    bookQuery.addEventListener("change", updateLayouts);
    wideQuery.addEventListener("change", updateLayouts);
    tabletopQuery.addEventListener("change", updateLayouts);
    return () => {
      bookQuery.removeEventListener("change", updateLayouts);
      wideQuery.removeEventListener("change", updateLayouts);
      tabletopQuery.removeEventListener("change", updateLayouts);
    };
  }, []);

  return (
    <ThemeProvider>
      <ShellProvider value={shell}>
        <F7App {...f7params}>
          <div className={`app-shell ${bookLayout ? "app-shell-book" : ""} ${wideLayout ? "app-shell-wide" : ""}`}>
            <Views tabs>
            <View
              id="view-home"
              main
              tab
              tabActive
              url="/"
              onTabShow={() => setTab("home")}
            />
            <View
              id="view-groups"
              tab
              url="/groups/"
              onTabShow={() => setTab("groups")}
            />
            <View
              id="view-clips"
              tab
              url="/clips/"
              onTabShow={() => setTab("clips")}
            />
            <View
              id="view-feeds"
              tab
              url="/feeds/"
              onTabShow={() => setTab("feeds")}
            />
            <View
              id="view-messages"
              tab
              url="/messages/"
              onTabShow={() => setTab("messages")}
            />
            <View
              id="view-profile"
              tab
              url="/profile/"
              onTabShow={() => setTab("profile")}
            />
            {!wideLayout && !rail && <TabBar platform={platform} active={tab} />}
            </Views>
            <Drawer open={drawer || bookLayout || wideLayout} persistent={bookLayout || wideLayout} onClose={() => setDrawer(false)} onSignOut={handleSignOut} activeTab={tab} />
            {rail && onboarded && <TabBar platform={platform} active={tab} rail={rail} />}
          </div>
          {onboarded && <MiniPlayer />}
          {onboarded && memoryApproval.needed && <MemoryAppApprovalBanner {...memoryApproval.needed} onDismiss={memoryApproval.dismiss} />}
          {onboarded && <QuickLook />}
          {onboarded && <PostFeedSheets />}
          {onboarded && <ReportSheet />}
          {onboarded && <TasteNotice />}
          {!onboarded && <OnboardingPage launch={launching} onComplete={() => setOnboarded(true)} />}
          <AccountChangedNotice />
        </F7App>
      </ShellProvider>
    </ThemeProvider>
  );
}
