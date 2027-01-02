import { t } from "@lingui/core/macro";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { undecided, type KeyState } from "../ownKey";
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
  /** An old key that is still on the Pod; not `readable` when the Pod can't open it any more. */
  onPod: { service: TranslationService; readable: boolean } | null;
  /** Why no service translates although one may be set: it isn't known (yet) what the person's other devices have. */
  held: "asking" | "later" | "sealed" | null;
};

const FRESH_MS = 10 * 60_000;
/** After it couldn't be read: posts stay untranslated until it is. */
const AGAIN_MS = 30_000;
let kept: { account: number; status: PodStatus | null; until: number } | null = null;
let asking: Promise<unknown> | null = null;
const listeners = new Set<() => void>();

const account = () => readApiSession()?.user.id ?? null;

function keep(status: PodStatus | null, whose: number, forMs = FRESH_MS) {
  kept = { account: whose, status, until: Date.now() + forMs };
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
  if (!mine) return null;
  const providerService = pod?.providerService ?? null;
  const onPod = pod?.own ? { service: pod.own.service, readable: pod.own.readable } : null;
  // Another device of theirs may have set one: until that is known, nothing goes to the Pod's service instead.
  if (undecided(mine)) return { available: false, service: null, providerService, own: null, onPod, held: mine.kept as "asking" | "later" | "sealed" };
  if (mine.own) {
    const { service, url, free } = mine.own;
    return { available: true, service: TRANSLATION_SERVICES[service], providerService, own: { service: TRANSLATION_SERVICES[service], url, free, kept: mine.kept }, onPod, held: null };
  }
  if (!pod) return null;
  return { available: pod.available, service: pod.service, providerService, own: pod.own?.readable ? { service: pod.own.service, url: pod.own.url, free: pod.own.free, kept: "pod" } : null, onPod, held: null };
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
    if (!wanted || !whose || asking || (kept?.account === whose && Date.now() < kept.until)) return;
    asking = readTranslationStatus()
      .catch(() => { if (account() === whose) keep(kept?.account === whose ? kept.status : null, whose, AGAIN_MS); })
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

/**
 * Tries the service from this device, then locks its key here. An old key on the Pod goes once the person's other devices
 * have the new one; until then those still use it, and the settings say that it is there.
 */
export async function saveOwnService(typed: { service: TranslationServiceId; key?: string; url?: string }): Promise<void> {
  const { kept: where } = await translationKeys.save(async () => tryOwnTranslation(readOwnTranslation(typed)));
  if (where === "everywhere" && kept?.account === account() && kept?.status?.own) await removeFromPod().catch(() => undefined);
}
export const removeOwnService = async (): Promise<void> => void (await translationKeys.remove());

/** The person's own service, for asking it from here; null when the Pod is to be asked. */
const mine = () => translationKeys.open().catch((error: Error) => {
  // Not the Pod's service instead: this person may have chosen another for what they read.
  if (error.message === "KEY_LOST") throw new OwnTranslationError("KEY_REFUSED", t`This device doesn’t have your translation key any more. Enter it again in Settings.`);
  throw new OwnTranslationError("UNREACHABLE");
});

export async function fetchTranslationLanguages(): Promise<{ tag: string; target: boolean }[]> {
  const own = await mine();
  if (own) return ownTranslationLanguages(own);
  const { data } = await apiRequest<{ data: { languages: { tag: string; target: boolean }[] } }>("translation/languages");
  return data.languages;
}

/** `service` beside a text: another than the named one made it. `passing`: a better one may be had soon. */
export type SentText = { text: string; source: string | null; service?: TranslationService; passing?: boolean };

export async function translateTexts(texts: string[], target: string, source: string | null): Promise<{ service: TranslationService; translations: SentText[] }> {
  const own = await mine();
  if (own) return { service: TRANSLATION_SERVICES[own.service], translations: await translateByOwn(own, texts, target, source) };
  const { data } = await apiRequest<{ data: { service: TranslationService; translations: SentText[] } }>("translation", {
    method: "POST",
    body: JSON.stringify({ texts, target, ...(source ? { source } : {}) }),
    signal: AbortSignal.timeout(40_000),
  });
  return data;
}
