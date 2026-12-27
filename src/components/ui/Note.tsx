import { Trans } from "@lingui/react/macro";
import type { ReactNode } from "react";

/** A line where a list would be: it is loading, empty or didn't load. */
export default function Note({ children, onRetry }: { children: ReactNode; onRetry?: () => void }) {
  return (
    <p role="status" className="px-3.5 py-4 text-[13px] text-ink2">
      {children}
      {onRetry && <button type="button" onClick={onRetry} className="ml-2 font-semibold text-accent"><Trans>Try again</Trans></button>}
    </p>
  );
}
