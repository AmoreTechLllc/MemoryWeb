import { t } from "@lingui/core/macro";
import { useSyncExternalStore } from "react";
import { CHANGE_EVENT } from "./api/keywordFilterSync";
import type { ReportCategory, ReportPlace } from "./api/reports";
import { readApiSession } from "./api/session";
import type { Post } from "./api/types";
import { toast } from "./toast";

/** Where people reach whoever runs Paper: also shown to someone who isn't signed in or whose report can't be sent. */
export const SUPPORT_MAIL = "help.amoretech@pm.me";

export type ReportedPerson = {
  name: string;
  handle?: string;
  /** The person's addresses: their fediverse one, their DID, or both. */
  ids: string[];
};

export type ReportTarget = {
  what: "post" | "comment" | "story" | "feed" | "list" | "pack" | "account";
  /** The address of what is reported, unless that is an account. A story has none that others know, so its author is reported. */
  uri?: string;
  /** What is covered for the reporter once it is sent: the post's address or the story's id. */
  hides?: string;
  /** Whom it is about; in a group chat, whom it could be about. */
  people: ReportedPerson[];
  /** Tells the moderators where to look, ahead of the reporter's own words. */
  about?: string;
  /** It is about encrypted messages, which moderators can't read. */
  encrypted?: boolean;
};

let current: ReportTarget | null = null;
const listeners = new Set<() => void>();
const show = (target: ReportTarget | null) => {
  current = target;
  listeners.forEach((listener) => listener());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
export const useReportTarget = () => useSyncExternalStore(subscribe, () => current);
export const closeReport = () => show(null);

/** Opens the report sheet over whatever is on screen. */
export function openReport(target: ReportTarget) {
  if (!readApiSession()) return toast(t`Sign in to report this`);
  show(target);
}

/** A feed, list or starter pack for the report sheet; null when it is the account's own. */
export function madeReport(what: "feed" | "list" | "pack", uri: string, maker: ReportedPerson): ReportTarget | null {
  const me = readApiSession()?.user;
  const mine = [me?.webId, me?.atprotoDid].filter(Boolean);
  if (maker.ids.some((id) => mine.includes(id)) || (me?.atprotoDid && uri.startsWith(`at://${me.atprotoDid}/`))) return null;
  return { what, uri, people: [maker] };
}

export const postReport = (post: Post): ReportTarget | null => post.live ? {
  what: post.live.parentUri ? "comment" : "post",
  uri: post.live.uri,
  hides: post.live.uri,
  people: [{ name: post.author.name, handle: post.author.handle, ids: post.author.id ? [post.author.id] : [] }],
} : null;

/** The other place a report can go: another fediverse server, or Bluesky's moderation. Null when it stays with Paper. */
export function otherPlace(address: string | undefined): { kind: "server" | "bluesky"; host: string | null } | null {
  if (!address) return null;
  const me = readApiSession()?.user;
  if (address.startsWith("at://") || address.startsWith("did:")) return { kind: "bluesky", host: null };
  try {
    const { origin, hostname } = new URL(address);
    return me && new URL(me.webId).origin === origin ? null : { kind: "server", host: hostname };
  } catch {
    return null;
  }
}

/** The fediverse server someone is on, when it can be reported: not this one, and not the bridge that carries Bluesky accounts. */
export function serverOf(addresses: (string | undefined)[]): string | null {
  const host = addresses.map(otherPlace).find((place) => place?.kind === "server")?.host ?? null;
  return host === "bsky.brid.gy" ? null : host;
}

export function placeName({ kind, host }: Pick<ReportPlace, "kind" | "host">): string {
  if (kind === "moderators") return t`Paper’s moderators`;
  if (kind === "bluesky") return t`Bluesky’s moderation service`;
  return host ? t`The admins of ${host}` : t`Their server’s admins`;
}

export function placeState({ kind, state, why }: ReportPlace): string {
  if (kind === "moderators") return t`Received`;
  if (state === "sent") return t`Sent`;
  if (state === "failed") return t`Not delivered. If the other side didn’t answer, we try again for up to three days.`;
  if (state === "not-sent" && why === "no-bluesky-account") return t`Not sent: this needs a Bluesky side to your account.`;
  if (state === "not-sent" && why === "no-admin-inbox") return t`Not sent, to protect you: on this server it could have reached the person you reported.`;
  if (state === "not-sent") return t`Not sent`;
  return t`On its way`;
}

export function categoryText(category: ReportCategory): { name: string; hint: string } {
  switch (category) {
    case "spam": return { name: t`Spam`, hint: t`Unwanted ads, repeated posts, fake engagement` };
    case "scam": return { name: t`Scam or fraud`, hint: t`Tricks to get money, passwords or personal details` };
    case "impersonation": return { name: t`Pretending to be someone else`, hint: t`A false identity, as a person or an organisation` };
    case "harassment": return { name: t`Harassment or bullying`, hint: t`Insults, threats or targeting someone` };
    case "hate": return { name: t`Hate`, hint: t`Attacks on people for who they are` };
    case "private-info": return { name: t`Private information`, hint: t`Someone’s address, number or documents, shared without consent` };
    case "violence": return { name: t`Violence or threats`, hint: t`Threatens, praises or shows violence, or supports violent groups` };
    case "sexual": return { name: t`Sexual content`, hint: t`Nudity or sexual content without a label, or unwanted` };
    case "intimate-images": return { name: t`Intimate images without consent`, hint: t`Real or made by AI` };
    case "child-safety": return { name: t`Child safety`, hint: t`Sexual content about, or harm to, anyone under 18` };
    case "self-harm": return { name: t`Suicide or self-harm`, hint: t`Encourages it, or someone may be in danger` };
    case "illegal": return { name: t`Illegal goods or acts`, hint: t`Drugs, weapons and other things the law forbids` };
    case "copyright": return { name: t`Copyright or trademark`, hint: t`Someone’s work used without permission` };
    case "other": return { name: t`Something else`, hint: t`Tell the moderators in your own words` };
  }
}

// What the account has reported is covered for it from then on. Kept on this device, per account; the reports screen adds
// what was reported on others.
const MOST_KEPT = 500;
const keyOf = (user: number) => `paper-reported:${user}`;
let read: { key: string; raw: string | null; addresses: Set<string> } | null = null;

function reportedByAccount(user = readApiSession()?.user.id): Set<string> {
  if (user === undefined) return new Set();
  const key = keyOf(user);
  try {
    const raw = localStorage.getItem(key);
    if (read?.key === key && read.raw === raw) return read.addresses;
    const list: unknown = JSON.parse(raw ?? "[]");
    read = { key, raw, addresses: new Set(Array.isArray(list) ? list.filter((item): item is string => typeof item === "string") : []) };
    return read.addresses;
  } catch {
    return read?.key === key ? read.addresses : new Set();
  }
}

export const isReported = (address: string | undefined) => Boolean(address) && reportedByAccount().has(address!);

/** `user` is who reported it: another account may be signed in by the time the report has gone through. */
export function noteReported(addresses: string[], user = readApiSession()?.user.id) {
  const before = reportedByAccount(user);
  const added = addresses.filter((address) => !before.has(address));
  if (user === undefined || added.length === 0) return;
  const key = keyOf(user);
  const addressesNow = [...before, ...added].slice(-MOST_KEPT);
  const raw = JSON.stringify(addressesNow);
  try {
    localStorage.setItem(key, raw);
    read = { key, raw, addresses: new Set(addressesNow) };
  } catch {
    // Covered for this visit only.
    read = { key, raw: read?.raw ?? null, addresses: new Set(addressesNow) };
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}
