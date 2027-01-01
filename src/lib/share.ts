import { t } from "@lingui/core/macro";
import { toast } from "./toast";

/** The post's page on the web, which opens for anyone: a Bluesky post on Bluesky, a fediverse post at its address. */
export function webAddress(uri: string): string {
  const at = /^at:\/\/([^/]+)\/app\.bsky\.feed\.post\/([^/]+)$/.exec(uri);
  return at ? `https://bsky.app/profile/${at[1]}/post/${at[2]}` : uri;
}

/** Opens the share sheet for an address; copies it where there is none. */
export async function shareLink(url: string, title?: string): Promise<void> {
  try {
    if (typeof navigator.share === "function") await navigator.share({ url, title });
    else {
      await navigator.clipboard.writeText(url);
      toast(t`Link copied`);
    }
  } catch (error) {
    if (!(error instanceof DOMException && error.name === "AbortError")) toast(t`The link couldn’t be shared`);
  }
}
