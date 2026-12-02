import type { ReactNode } from "react";
import { Page } from "framework7-react";
import TopBar from "./TopBar";
import { useShell } from "./shell";

type Props = {
 
  ownHeader?: boolean;
 
  fab?: ReactNode;
 
  edgeToEdge?: boolean;
  
  contentClassName?: string;
  children: ReactNode;
};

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
