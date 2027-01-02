import { useSyncExternalStore } from "react";

const SETTINGS_KEY = "paper-settings-toggles";
const SETTINGS_EVENT = "paper-settings-change";
const OBSERVED_KEYS = [
  SETTINGS_KEY,
  "paper-relationship-highlight",
  "paper-live-events-restarted-at",
  "paper-profile-private-note",
  "paper-alert-accounts",
  "paper-alert-audience",
  "paper-story-people",
  "paper-reply-default",
  "paper-quote-default",
  "paper-video-captions",
  "paper-translation",
  "paper-known-to-feeds",
  "paper-for-you-order",
  "paper-clip-learning",
];

function readSettings(): string[] | null {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "null");
    if (Array.isArray(stored)) return stored.filter((value): value is string => typeof value === "string");
  } catch {
    // Use the feature default when preferences are unavailable.
  }
  return null;
}

function getSnapshot() {
  try {
    return OBSERVED_KEYS.map((key) => localStorage.getItem(key) ?? "").join("\u001f");
  } catch {
    return "";
  }
}

export function subscribeSettings(listener: () => void) {
  window.addEventListener(SETTINGS_EVENT, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(SETTINGS_EVENT, listener);
    window.removeEventListener("storage", listener);
  };
}

export function notifySettingsChanged() {
  window.dispatchEvent(new Event(SETTINGS_EVENT));
}

export function setSettingEnabled(id: string, enabled: boolean) {
  const current = readSettings() ?? [];
  const next = enabled
    ? current.includes(id) ? current : [...current, id]
    : current.filter((value) => value !== id);
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  } catch {
    // The active screen can still use the current setting if storage is unavailable.
  }
  notifySettingsChanged();
}

export function isSettingEnabled(id: string, defaultValue = false): boolean {
  return readSettings()?.includes(id) ?? defaultValue;
}

export function useSettingEnabled(id: string, defaultValue = false): boolean {
  useSyncExternalStore(subscribeSettings, getSnapshot, () => "");
  return isSettingEnabled(id, defaultValue);
}

export function storeSetting(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Kept for this visit only.
  }
  notifySettingsChanged();
}

export function readStoredSetting(key: string, defaultValue: string): string {
  try {
    return localStorage.getItem(key) ?? defaultValue;
  } catch {
    return defaultValue;
  }
}

export function useStoredSetting(key: string, defaultValue: string): string {
  useSyncExternalStore(subscribeSettings, getSnapshot, () => "");
  return readStoredSetting(key, defaultValue);
}

/** For a choice kept under its own key as "on" or "off": on until it is turned off. */
export const isStoredOn = (key: string) => readStoredSetting(key, "on") !== "off";

export function useStoredOn(key: string): boolean {
  return useStoredSetting(key, "on") !== "off";
}
