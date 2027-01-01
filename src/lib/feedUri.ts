const FEED_URI = /^at:\/\/did:[a-z]+:[A-Za-z0-9._:%-]+\/app\.bsky\.feed\.generator\/[A-Za-z0-9._:~-]+$/;
/** Whether an address is a feed's. */
export const isFeedUri = (uri: string) => FEED_URI.test(uri);
