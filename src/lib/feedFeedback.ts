import { createContext } from "react";
import type { OwnFeed } from "./api/ownFeeds";

/** The feed whose posts are on screen, when it takes "more like this" and "less like this" and knows the reader; else null. */
export const FeedTakingFeedback = createContext<string | null>(null);

/** The feed of the account's own whose posts are on screen, so that a post can say why it is there and be told not to belong. */
export const OwnFeedOnScreen = createContext<OwnFeed | null>(null);
