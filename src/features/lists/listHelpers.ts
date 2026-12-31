import { t } from "@lingui/core/macro";
import { useEffect, useState } from "react";
import { MemoryApiRequestError } from "../../lib/api/client";

const TYPING_PAUSE_MS = 350;

export const whyNot = (error: unknown) => (error instanceof MemoryApiRequestError && error.message ? error.message : t`That couldn't be saved. Try again in a moment.`);

/** What is typed, once the typing pauses. */
export function useSettled(typed: string) {
  const [settled, setSettled] = useState("");
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(typed), typed ? TYPING_PAUSE_MS : 0);
    return () => window.clearTimeout(timer);
  }, [typed]);
  return settled;
}
