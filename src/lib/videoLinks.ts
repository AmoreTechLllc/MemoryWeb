import type { LinkCard } from "./api/types";
import { peertubeApi } from "./peertube";
import { youtubeVideo } from "./youtube";

/** Whether a link leads to a video that plays in the mini player. */
export const playsHere = (link: Pick<LinkCard, "url">) => youtubeVideo(link.url) !== null || peertubeApi(link.url) !== null;
