import { onAccountChange } from "./accountStream";
import { refreshLiveBookmarks } from "./bookmarks";
import { reloadLabelSettings } from "./contentLabels";
import { markFeedsStale } from "./feed";
import { refreshFollowedHashtags } from "./followedHashtags";
import { refreshKeywordFilters } from "./keywordFilterSync";
import { changedHereLately } from "./ownChanges";

/** What this device has was just read when the stream first opens, a moment after the app. */
const JUST_OPENED_MS = 10_000;
/** Changes made one after another (following a list of people) are taken in together, after this long without one. */
const TOGETHER_MS = 1_000;
const TOGETHER_AT_MOST_MS = 5_000;

/**
 * Keeps this device's copy of the account's filters, label settings, followed hashtags and bookmarks, and what its feeds show, in step with
 * changes made on another device. Returns its stop.
 */
export function followAccountChanges(): () => void {
  const openedAt = Date.now();
  const missed = () => Date.now() - openedAt > JUST_OPENED_MS;
  let timer = 0;
  let since = 0;
  let feedsToo = false;
  const takeInSettings = () => {
    timer = 0;
    refreshKeywordFilters();
    void reloadLabelSettings();
    refreshFollowedHashtags();
    // A muted person's posts leave the page, a followed one's come in.
    if (feedsToo) markFeedsStale();
    feedsToo = false;
  };
  const stopSettings = onAccountChange("settings", (said) => {
    // Not said, but a change may have been missed: what is kept is read again, and the feeds are left as they are.
    if (said ? changedHereLately("settings") : !missed()) return;
    feedsToo ||= said;
    if (!timer) since = Date.now();
    window.clearTimeout(timer);
    timer = window.setTimeout(takeInSettings, Math.max(0, Math.min(TOGETHER_MS, since + TOGETHER_AT_MOST_MS - Date.now())));
  });
  const stopBookmarks = onAccountChange("bookmarks", (said) => {
    if (said ? !changedHereLately("bookmarks") : missed()) refreshLiveBookmarks();
  });
  return () => {
    window.clearTimeout(timer);
    stopSettings();
    stopBookmarks();
  };
}
