import type { ReactNode } from "react";
import { ShellCtx } from "./shellContext";
import type { ShellContext } from "./shellContext";

export default function ShellProvider({ value, children }: { value: ShellContext; children: ReactNode }) {
  return <ShellCtx.Provider value={value}>{children}</ShellCtx.Provider>;
}
