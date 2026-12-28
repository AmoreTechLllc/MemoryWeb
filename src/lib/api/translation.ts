import { t } from "@lingui/core/macro";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import type { KeyState } from "../ownKey";
import { ownTranslationLanguages, OwnTranslationError, readOwnTranslation, translateByOwn, translationKeys, TRANSLATION_SERVICES, tryOwnTranslation, type OwnTranslationInUse, type TranslationServiceId } from "../translation/ownService";
import { apiRequest } from "./client";
import { readApiSession, subscribeToSession } from "./session";

export type TranslationService = { id: string; name: string; url: string };
/** What the Pod answers. Its `own` is a key from before keys were locked on people's devices: whoever runs it could open that. */
type PodStatus = {
  available: boolean;
  service: TranslationService | null;
  providerService: TranslationService | null;
  own: { service: TranslationService; url: string | null; free: boolean; readable: boolean } | null;
};
export type TranslationStatus = {
  available: boolean;
  /** Who translates for this account: its own service, else its Pod provider's. */
  service: TranslationService | null;
  providerService: TranslationService | null;
  /** Its own service. `kept` says where the key is; "pod" is an old key, still in use, that the Pod's host could open. */
  own: { service: TranslationService; url: string | null; free: boolean; kept: KeyState<unknown>["kept"] | "pod" } | null;
  /** An old key that is still on the Pod. */
  onPod: TranslationService | null;
};

const FRESH_MS = 10 * 60_000;
let kept: { account: number; status: PodStatus | null; at: number } | null = null;
let asking: Promise<unknown> | null = null;
const listeners = new Set<() => void>();

const account = () => readApiSession()?.user.id ?? null;

function keep(status: PodStatus | null, whose: number) {
  kept = { account: whose, status, at: Date.now() };
  for (const listener of listeners) listener();
}

/** Asks the Pod again, for the settings; a Memory from before translation answers 404, as if there were none. */
export async function readTranslationStatus(): Promise<PodStatus | null> {
  const whose = account();
  if (!whose) return null;
  const { data } = await apiRequest<{ data: PodStatus }>("translation");
  if (account() === whose) keep(data, whose);
  return data;
}

/** Together: the person's own service on this device comes first, then what their Pod has. Null until the first is known. */
export function statusOf(pod: PodStatus | null, mine: KeyState<OwnTranslationInUse> | null): TranslationStatus | null {
  // Another device of theirs may have set one: until the vault says so, nothing goes to the Pod's service instead.
  if (!mine || (!mine.own && mine.kept === "asking")) return null;
  const providerService = pod?.providerService ?? null;
  const onPod = pod?.own?.service ?? null;
  if (mine.own) {
    const { service, url, free } = mine.own;
    return { available: true, service: TRANSLATION_SERVICES[service], providerService, own: { service: TRANSLATION_SERVICES[service], url, free, kept: mine.kept }, onPod };
  }
  if (!pod) return null;
  return { available: pod.available, service: pod.service, providerService, own: pod.own?.readable ? { service: pod.own.service, url: pod.own.url, free: pod.own.free, kept: "pod" } : null, onPod };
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
  const mine = translationKeys.use(wanted);
  const pod = current && current.account === whose ? current.status : null;
  return useMemo(() => (whose ? statusOf(pod, mine) : null), [whose, pod, mine]);
}

/** Takes an old key off the Pod. */
export async function removeFromPod(): Promise<void> {
  const whose = account();
  const { data } = await apiRequest<{ data: PodStatus }>("translation/own", { method: "DELETE" });
  if (whose && account() === whose) keep(data, whose);
}

/** Tries the service from this device, then locks its key here. An old key on the Pod goes: it isn't needed any more. */
export async function saveOwnService(typed: { service: TranslationServiceId; key?: string; url?: string }): Promise<void> {
  await translationKeys.save(async () => tryOwnTranslation(readOwnTranslation(typed)));
  // When this fails the settings still show it, to be removed there.
  if (kept?.account === account() && kept?.status?.own) await removeFromPod().catch(() => undefined);
}
export const removeOwnService = async (): Promise<void> => void (await translationKeys.remove());

/** The person's own service, for asking it from here; null when the Pod is to be asked. */
const mine = () => translationKeys.open().catch(() => {
  // Not the Pod's service instead: this person chose another for what they read.
  throw new OwnTranslationError("KEY_REFUSED", t`This device can’t open your translation key any more. Remove it and enter it again.`);
});

export async function fetchTranslationLanguages(): Promise<{ tag: string; target: boolean }[]> {
  const own = await mine();
  if (own) return ownTranslationLanguages(own);
  const { data } = await apiRequest<{ data: { languages: { tag: string; target: boolean }[] } }>("translation/languages");
  return data.languages;
}

export async function translateTexts(texts: string[], target: string, source: string | null): Promise<{ service: TranslationService; translations: { text: string; source: string | null }[] }> {
  const own = await mine();
  if (own) return { service: TRANSLATION_SERVICES[own.service], translations: await translateByOwn(own, texts, target, source) };
  const { data } = await apiRequest<{ data: { service: TranslationService; translations: { text: string; source: string | null }[] } }>("translation", {
    method: "POST",
    body: JSON.stringify({ texts, target, ...(source ? { source } : {}) }),
    signal: AbortSignal.timeout(40_000),
  });
  return data;
}
