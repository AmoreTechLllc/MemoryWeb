import { onAccountChange } from "./accountStream";
import { refreshLiveBookmarks } from "./bookmarks";
import { reloadLabelSettings } from "./contentLabels";
import { markFeedsStale } from "./feed";
import { refreshKeywordFilters } from "./keywordFilterSync";
import { changedHereLately } from "./ownChanges";

/** What this device has was just read when the stream first opens, a moment after the app. */
const JUST_OPENED_MS = 10_000;

/**
 * Keeps this device's copy of the account's filters, label settings and bookmarks, and what its feeds show, in step with
 * changes made on another device. Returns its stop.
 */
export function followAccountChanges(): () => void {
  const openedAt = Date.now();
  const missed = () => Date.now() - openedAt > JUST_OPENED_MS;
  const stopSettings = onAccountChange("settings", (said) => {
    // Not said, but a change may have been missed: what is kept is read again, and the feeds are left as they are.
    if (said ? changedHereLately("settings") : !missed()) return;
    refreshKeywordFilters();
    void reloadLabelSettings();
    // A muted person's posts leave the page, a followed one's come in.
    if (said) markFeedsStale();
  });
  const stopBookmarks = onAccountChange("bookmarks", (said) => {
    if (said ? !changedHereLately("bookmarks") : missed()) refreshLiveBookmarks();
  });
  return () => {
    stopSettings();
    stopBookmarks();
  };
}
