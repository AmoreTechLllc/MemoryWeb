import { useMemo, useState } from "react";
import { App as F7App, Views, View } from "framework7-react";
import ThemeProvider from "./theme/ThemeProvider";
import TabBar, { type TabId } from "./components/TabBar";
import Drawer from "./components/Drawer";
import ShellProvider from "./components/ShellProvider";
import { getPlatform } from "./lib/platform";
import OnboardingPage from "./features/onboarding/OnboardingPage";
import routes from "./routes";

const platform = getPlatform();

const f7params = {
  name: "Paper",
  
  theme: platform === "ios" ? ("ios" as const) : ("md" as const),
  routes,
};

export default function App() {
  const [drawer, setDrawer] = useState(false);
  const [tab, setTab] = useState<TabId>("home");
  const [onboarded, setOnboarded] = useState(
    () => localStorage.getItem("paper-onboarding-complete") === "yes",
  );
  const shell = useMemo(
    () => ({ openDrawer: () => setDrawer(true), platform }),
    [],
  );

  return (
    <ThemeProvider>
      <ShellProvider value={shell}>
        <F7App {...f7params}>
          {!onboarded ? (
            <OnboardingPage onComplete={() => setOnboarded(true)} />
          ) : <Views tabs>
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
            <TabBar platform={platform} active={tab} />
          </Views>}
          {onboarded && <Drawer open={drawer} onClose={() => setDrawer(false)} activeTab={tab} />}
        </F7App>
      </ShellProvider>
    </ThemeProvider>
  );
}
