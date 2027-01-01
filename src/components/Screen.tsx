import type { ReactNode } from "react";
import { Page } from "framework7-react";
import TopBar from "./TopBar";
import { useShell } from "./shell";

type Props = {
 
  ownHeader?: boolean;
 
  fab?: ReactNode;
 
  edgeToEdge?: boolean;
  /** With edgeToEdge: on the app's background, as in the design's profiles, not on Home's lighter surface. */
  onBackground?: boolean;
  
  contentClassName?: string;
  /** Pull to refresh: call `done` once the refresh has finished. */
  onPullRefresh?: (done: () => void) => void;
  /** Called when the reader scrolls near the end of the page, to load the next page. */
  onReachEnd?: () => void;
  /** A swipe from the edge doesn't go back: the page asks first when something would be lost. */
  stay?: boolean;
  children: ReactNode;
};

export default function Screen({ ownHeader = false, fab, edgeToEdge = false, onBackground = false, contentClassName, onPullRefresh, onReachEnd, stay, children }: Props) {
  const { openDrawer } = useShell();
  return (
    <Page
      noNavbar
      noSwipeback={stay}
      className={edgeToEdge ? `edge-to-edge-screen${onBackground ? " on-background" : ""}` : undefined}
      ptr={Boolean(onPullRefresh)}
      onPtrRefresh={onPullRefresh}
      infinite={Boolean(onReachEnd)}
      infiniteDistance={600}
      infinitePreloader={false}
      onInfinite={onReachEnd}
    >
      {!ownHeader && <TopBar onMenu={openDrawer} />}
      <div className={contentClassName ?? (ownHeader ? "pb-32" : "px-4 pb-32 pt-2")}>{children}</div>
      {fab && <div slot="fixed">{fab}</div>}
    </Page>
  );
}
