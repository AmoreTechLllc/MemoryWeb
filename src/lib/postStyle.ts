import { createContext, useCallback, useContext, useSyncExternalStore } from "react";
import { notifySettingsChanged, subscribeSettings } from "./settings";

export type PostStyle = "cards" | "flat";

const POST_STYLE_KEY = "paper-post-style";

/** Cards is the design's default; only an explicit "flat" changes it. */
export function readPostStyle(): PostStyle {
  try {
    return localStorage.getItem(POST_STYLE_KEY) === "flat" ? "flat" : "cards";
  } catch {
    return "cards";
  }
}

export function setPostStyle(style: PostStyle) {
  try {
    localStorage.setItem(POST_STYLE_KEY, style);
  } catch {
    // Without storage the choice can't be kept, so the default stays.
  }
  notifySettingsChanged();
}

/** Appearance → Posts → Post style. */
export function usePostStyle(): [PostStyle, (style: PostStyle) => void] {
  const style = useSyncExternalStore(subscribeSettings, readPostStyle);
  return [style, useCallback((next: PostStyle) => setPostStyle(next), [])];
}

/** The style of the list a post card sits in. PostList sets it; a card on its own is flat. */
export const PostListStyle = createContext<PostStyle>("flat");

export function usePostListStyle(): PostStyle {
  return useContext(PostListStyle);
}
