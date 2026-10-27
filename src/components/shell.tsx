import { useContext } from "react";
import { ShellCtx } from "./shellContext";
import type { ShellContext } from "./shellContext";

// Replaces useOutletContext<ShellContext>() in your pages
export function useShell(): ShellContext {
  const value = useContext(ShellCtx);
  if (!value) throw new Error("useShell must be used inside <ShellProvider>");
  return value;
}
