import { t } from "@lingui/core/macro";
import { toast } from "./toast";

/** The page of a post, feed or list on the web, which opens for anyone: one on ATProto on Bluesky, a fediverse post at its address. */
export function webAddress(uri: string): string {
  const at = /^at:\/\/([^/]+)\/app\.bsky\.(?:feed|graph)\.(post|generator|list)\/([^/]+)$/.exec(uri);
  return at ? `https://bsky.app/profile/${at[1]}/${at[2] === "generator" ? "feed" : at[2] === "list" ? "lists" : "post"}/${at[3]}` : uri;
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
