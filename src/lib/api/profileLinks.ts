import { useEffect, useState } from "react";
import { isHttpUrl } from "../sanitizeHtml";
import { apiRequest } from "./client";

/** A link on a profile (Memory's ProfileLink). `support`: a page for giving the person money. */
export type ProfileLink = { title: string; url: string; iconUrl: string | null; support: boolean };
/** Another field on a profile, such as pronouns. */
export type ProfileFact = { label: string; value: string };
export type ProfileDetails = { links: ProfileLink[]; facts: ProfileFact[] };
/** Whether a link is the person's own, checked by Memory on the page itself. */
export type CheckedLink = { url: string; verified: boolean; by: "back-link" | "handle" | null; checkedAt: string };

export const MAX_PROFILE_LINKS = 12;

/** Icons Paper ships itself. Any other site gets a plain link icon: asking the site would tell it who is looking. */
const SHIPPED = new Set(["bsky.app", "buttondown.com", "etsy.com", "flickr.com", "ko-fi.com", "mastodon.social", "music.apple.com", "open.spotify.com", "vimeo.com", "youtube.com"]);

export function linkHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function linkIcon(link: ProfileLink): string | null {
  const host = linkHost(link.url);
  return isHttpUrl(link.iconUrl) ? link.iconUrl : (SHIPPED.has(host) ? `/assets/favicons/${host}.png` : null);
}

export async function fetchOwnDetails(signal?: AbortSignal): Promise<ProfileDetails> {
  return (await apiRequest<{ data: ProfileDetails }>("profile/links", { signal })).data;
}

export async function saveOwnLinks(links: { title: string; url: string }[]): Promise<ProfileDetails> {
  return (await apiRequest<{ data: ProfileDetails }>("profile/links", { method: "PUT", body: JSON.stringify({ links }) })).data;
}

/** What was checked about these links, by address; empty until Memory has read the pages. */
export function useCheckedLinks(accountId: string | null, links: ProfileLink[]): Map<string, CheckedLink> {
  const key = accountId && links.length ? JSON.stringify([accountId, links.map(({ url }) => url)]) : null;
  const [checked, setChecked] = useState<{ key: string; links: Map<string, CheckedLink> } | null>(null);
  useEffect(() => {
    if (!key || !accountId) return;
    const controller = new AbortController();
    apiRequest<{ data: CheckedLink[] }>(`accounts/verified-links?${new URLSearchParams({ id: accountId })}`, { signal: controller.signal })
      .then(({ data }) => setChecked({ key, links: new Map(data.map((link) => [link.url, link])) }))
      .catch(() => {
        // Without an answer the links simply show no mark.
      });
    return () => controller.abort();
  }, [key, accountId]);
  return checked && checked.key === key ? checked.links : new Map();
}
