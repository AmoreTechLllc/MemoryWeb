import { createContext } from "react";

/** The feed whose posts are on screen, when it takes "more like this" and "less like this" and knows the reader; else null. */
export const FeedTakingFeedback = createContext<string | null>(null);
