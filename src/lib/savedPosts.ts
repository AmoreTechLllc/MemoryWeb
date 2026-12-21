import { useCallback, useEffect, useState } from "react";
import { toggleLiveBookmark, useLiveBookmarks } from "./api/bookmarks";
import type { Post } from "./api/types";

const STORAGE_KEY = "paper-saved-posts";
const CHANGE_EVENT = "paper:saved-posts-change";

function readSavedPosts(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

function writeSavedPosts(ids: string[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Keep the current session usable when browser storage is unavailable.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function useSavedPosts() {
  const [savedIds, setSavedIds] = useState<string[]>(readSavedPosts);

  useEffect(() => {
    const sync = () => setSavedIds(readSavedPosts());
    window.addEventListener(CHANGE_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(CHANGE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const toggleSaved = useCallback((id: string) => {
    const next = readSavedPosts();
    writeSavedPosts(next.includes(id) ? next.filter((saved) => saved !== id) : [id, ...next]);
  }, []);

  return { savedIds, toggleSaved };
}

/**
 * Whether one post is saved, and a toggle. A live post (from the Memory API) is saved on the API for the
 * signed-in account; a sample post is saved on this device only.
 */
export function useSavedPost(id: string, post?: Post) {
  const { savedIds, toggleSaved } = useSavedPosts();
  const liveUris = useLiveBookmarks();
  if (post?.live) {
    return {
      saved: liveUris.includes(post.live.uri),
      toggleSaved: () => void toggleLiveBookmark(post),
    };
  }
  return {
    saved: savedIds.includes(id),
    toggleSaved: () => toggleSaved(id),
  };
}
