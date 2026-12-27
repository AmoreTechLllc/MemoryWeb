import { useEffect, useSyncExternalStore } from "react";
import { apiRequest } from "./client";
import { readApiSession, subscribeToSession } from "./session";

export type TranslationService = { id: string; name: string; url: string };
export type TranslationStatus = {
  available: boolean;
  /** Who translates for this account: its own service, else its Pod provider's. */
  service: TranslationService | null;
  providerService: TranslationService | null;
  /** `free` is DeepL's free plan; `readable` is false when the key has to be entered again. */
  own: { service: TranslationService; url: string | null; free: boolean; readable: boolean } | null;
  /** The services the account can set itself. */
  ownServices: TranslationService[];
};
export type OwnService = { service: string; key?: string; url?: string };

const FRESH_MS = 10 * 60_000;
let kept: { account: number; status: TranslationStatus | null; at: number } | null = null;
let asking: Promise<unknown> | null = null;
const listeners = new Set<() => void>();

const account = () => readApiSession()?.user.id ?? null;

function keep(status: TranslationStatus | null, whose: number) {
  kept = { account: whose, status, at: Date.now() };
  for (const listener of listeners) listener();
}

/** Asks the Pod again, for the settings; a Memory from before translation answers 404, as if there were none. */
export async function readTranslationStatus(): Promise<TranslationStatus | null> {
  const whose = account();
  if (!whose) return null;
  const { data } = await apiRequest<{ data: TranslationStatus }>("translation");
  if (account() === whose) keep(data, whose);
  return data;
}

/** Whether, and by whom, posts can be translated for the signed-in account; asked once for all posts on screen. */
export function useTranslationStatus(wanted = true): TranslationStatus | null {
  const whose = useSyncExternalStore(subscribeToSession, account);
  const current = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => kept,
  );
  useEffect(() => {
    if (!wanted || !whose || asking || (kept?.account === whose && Date.now() - kept.at < FRESH_MS)) return;
    asking = readTranslationStatus()
      .catch(() => { if (account() === whose) keep(kept?.account === whose ? kept.status : null, whose); })
      .finally(() => { asking = null; });
  }, [wanted, whose]);
  return current && current.account === whose ? current.status : null;
}

async function changeOwn(method: "PUT" | "DELETE", own?: OwnService): Promise<TranslationStatus> {
  const whose = account();
  const { data } = await apiRequest<{ data: TranslationStatus }>("translation/own", { method, ...(own ? { body: JSON.stringify(own) } : {}) });
  if (whose && account() === whose) keep(data, whose);
  return data;
}

/** The Pod tries the key with its service before it keeps it. */
export const saveOwnService = (own: OwnService) => changeOwn("PUT", own);
export const removeOwnService = () => changeOwn("DELETE");

export async function fetchTranslationLanguages(): Promise<{ tag: string; target: boolean }[]> {
  const { data } = await apiRequest<{ data: { languages: { tag: string; target: boolean }[] } }>("translation/languages");
  return data.languages;
}

export async function translateTexts(texts: string[], target: string, source: string | null) {
  const { data } = await apiRequest<{ data: { service: TranslationService; translations: { text: string; source: string | null }[] } }>("translation", {
    method: "POST",
    body: JSON.stringify({ texts, target, ...(source ? { source } : {}) }),
    signal: AbortSignal.timeout(40_000),
  });
  return data;
}
