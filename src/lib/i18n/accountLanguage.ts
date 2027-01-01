import { apiRequest } from "../api/client";
import { readApiSession } from "../api/session";
import { chosenLanguage, currentLanguage, storeLanguage, supported, type Language } from "./language";

/** The language on the account's Pod: the Pod's own pages, its mails and other apps go by it too. */
export async function saveAccountLanguage(language: string): Promise<void> {
  await apiRequest("profile/language", { method: "PUT", body: JSON.stringify({ language }) });
}

/** Shows Paper in another language: its texts are made as its files load, so it opens again. */
export function openIn(language: Language) {
  if (storeLanguage(language) && language !== currentLanguage()) window.location.reload();
}

const POD_FAILED_KEY = "paper-language-pod-failed";

/** The person picked a language in Settings. Paper changes even when the Pod doesn't take it. */
export async function changeLanguage(language: Language): Promise<void> {
  const failed = readApiSession() !== null && await saveAccountLanguage(language).then(() => false, () => true);
  try {
    // Kept over the reload that follows, so Settings can still say it.
    if (failed) sessionStorage.setItem(POD_FAILED_KEY, language);
    else sessionStorage.removeItem(POD_FAILED_KEY);
  } catch {
    // Only the note is lost.
  }
  openIn(language);
}

/** Whether the Pod kept its old language when this one was picked. */
export function podKeptItsLanguage(): boolean {
  try {
    return sessionStorage.getItem(POD_FAILED_KEY) === currentLanguage();
  } catch {
    return false;
  }
}

/**
 * On a device where nobody picked a language yet, the account's own one counts, over the browser's. `beforeReopening`
 * runs when Paper is about to open again for it.
 */
export async function followAccountLanguage(signal: AbortSignal, beforeReopening?: () => void): Promise<void> {
  if (chosenLanguage() || !readApiSession()) return;
  try {
    const { data } = await apiRequest<{ data: { language: string | null } }>("profile/language", { signal });
    const language = supported(data.language);
    if (!language || signal.aborted || chosenLanguage()) return;
    if (language !== currentLanguage()) beforeReopening?.();
    openIn(language);
  } catch {
    // The browser's language stays, and the next start asks again.
  }
}
