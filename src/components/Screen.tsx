import type { ReactNode } from "react";
import { Page } from "framework7-react";
import TopBar from "./TopBar";
import { useShell } from "./shell";

type Props = {
  /** Home, thread and compose draw their own header, like before */
  ownHeader?: boolean;
  /** Floating button that must not scroll with the page (e.g. <ComposeFab />) */
  fab?: ReactNode;
  /** Let the page background extend behind the device status bar. */
  edgeToEdge?: boolean;
  /** Override the inner scroll area's spacing for screens with their own bottom layout. */
  contentClassName?: string;
  children: ReactNode;
};

// What AppShell used to do around <Outlet />, now once per screen.
// Wrap each *Page's returned JSX in this.
export default function Screen({ ownHeader = false, fab, edgeToEdge = false, contentClassName, children }: Props) {
  const { openDrawer } = useShell();
  return (
    <Page noNavbar className={edgeToEdge ? "edge-to-edge-screen" : undefined}>
      {!ownHeader && <TopBar onMenu={openDrawer} />}
      <div className={contentClassName ?? (ownHeader ? "pb-32" : "px-4 pb-32 pt-2")}>{children}</div>
      {fab && <div slot="fixed">{fab}</div>}
    </Page>
  );
}
