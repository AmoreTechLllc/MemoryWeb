import { readStoredSetting, storeSetting, useStoredSetting } from "./settings";

/**
 * Whether feeds are told which account opens them, as every ATProto app does: feeds that pick posts for each reader
 * need it, and a feed's operator then sees when the account opens it. On unless the reader turns it off, in Settings,
 * on this device. Only feeds that are opened are told: previews are always read without naming anyone.
 */
export const KNOWN_TO_FEEDS_KEY = "paper-known-to-feeds";

export const useKnownToFeeds = () => useStoredSetting(KNOWN_TO_FEEDS_KEY, "on") !== "off";
export const isKnownToFeeds = () => readStoredSetting(KNOWN_TO_FEEDS_KEY, "on") !== "off";
export const setKnownToFeeds = (known: boolean) => storeSetting(KNOWN_TO_FEEDS_KEY, known ? "on" : "off");
