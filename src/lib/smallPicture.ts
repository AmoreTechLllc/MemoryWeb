const BLUESKY_FULL = "https://cdn.bsky.app/img/feed_fullsize/";

/** A picture's smaller copy where its network keeps one, for places that show it small. */
export const smallPicture = (src: string | undefined) =>
  src?.startsWith(BLUESKY_FULL) ? src.replace("/feed_fullsize/", "/feed_thumbnail/") : src;
