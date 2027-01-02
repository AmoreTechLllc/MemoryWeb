import { t } from "@lingui/core/macro";
import { useEffect, useSyncExternalStore } from "react";
import { apiRequest } from "./api/client";
import { subscribeToSession } from "./api/session";
import type { Post } from "./api/types";

/**
 * Pictures and videos from other servers that Memory's media pipeline hasn't looked into yet (a post's `mediaCheck`).
 * They are asked about when they come near the screen and shown once the answer is there, so that one that may show
 * nudity or gore is covered from its first view, not from its second. When no answer comes, they are shown as they are.
 */

export type MediaFinding = "nudity" | "graphic";
type Checked = { found: MediaFinding | null };
type Checkable = Pick<Post, "mediaCheck" | "sensitive" | "sensitiveReason">;

export const mediaFinding = (value: unknown): MediaFinding | null => (value === "nudity" || value === "graphic" ? value : null);

/** What a cover says of it, after "This photo may show". */
export const findingName = (found: MediaFinding) => (found === "nudity" ? t`Nudity` : t`Graphic media`);

const BATCH = 20;
const GATHER_MS = 30;
/** Asked about again after this many answers in which no post of its batch was ready, a file is shown as it is. */
const TRIES = 3;
/** And after this long in any case. */
const PATIENCE_MS = 21_000;
const KEPT = 2_000;

const known = new Map<string, Checked>();
const tries = new Map<string, { count: number; since: number }>();
const waiting = new Set<string>();
/** How many parts of the page wait for each of them, being on screen or about to be. */
const shown = new Map<string, number>();
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | undefined;
/** Counts sign-ins: an answer for the account before is of no use to the next. */
let generation = 0;

function settle(uri: string, found: MediaFinding | null) {
  tries.delete(uri);
  if (known.size >= KEPT) known.delete(known.keys().next().value!);
  known.set(uri, { found });
}

async function ask(uris: string[]) {
  const askedIn = generation;
  const answer = await apiRequest<{ checks?: { uri?: unknown; state?: unknown; found?: unknown }[] }>("at/media-checks", { method: "POST", body: JSON.stringify({ uris, partial: true }) }).catch(() => null);
  if (askedIn !== generation) return;
  const checks = new Map((Array.isArray(answer?.checks) ? answer.checks : []).map((check) => [check.uri, check]));
  // Memory answers as soon as one of them is known: an answer that brought something costs the others no try.
  const cost = [...checks.values()].some(({ state }) => state === "ready") ? 0 : 1;
  for (const uri of uris) {
    const check = checks.get(uri);
    const asked = tries.get(uri);
    const found = mediaFinding(check?.found);
    if (found || check?.state !== "waiting" || !asked || asked.count + cost > TRIES || Date.now() - asked.since >= PATIENCE_MS) settle(uri, found);
    // Swiped or scrolled past: no longer asked about, so that nothing is prepared for nobody, and anew when it comes back.
    else if (!shown.has(uri)) tries.delete(uri);
    else {
      tries.set(uri, { ...asked, count: asked.count + cost });
      waiting.add(uri);
    }
  }
  listeners.forEach((listener) => listener());
  gather();
}

function gather() {
  if (timer !== undefined || waiting.size === 0) return;
  timer = setTimeout(() => {
    timer = undefined;
    const uris = [...waiting].filter((uri) => {
      if (!shown.has(uri)) tries.delete(uri);
      return shown.has(uri);
    });
    waiting.clear();
    for (let start = 0; start < uris.length; start += BATCH) void ask(uris.slice(start, start + BATCH));
  }, GATHER_MS);
}

/**
 * Has the media of this post looked into, once however often it is asked for, until the returned function says that
 * the post is no longer on screen.
 */
export function checkMedia(uri: string): () => void {
  shown.set(uri, (shown.get(uri) ?? 0) + 1);
  if (!known.has(uri) && !tries.has(uri)) {
    tries.set(uri, { count: 1, since: Date.now() });
    waiting.add(uri);
    gather();
  }
  let gone = false;
  return () => {
    if (gone) return;
    gone = true;
    const left = (shown.get(uri) ?? 1) - 1;
    if (left > 0) shown.set(uri, left);
    else shown.delete(uri);
  };
}

/** The post as it is known now: marked for what was found in it, and no longer to be checked once it was. */
export function asChecked<T extends Checkable>(post: T): T {
  const checked = post.mediaCheck === undefined ? undefined : known.get(post.mediaCheck);
  if (!checked) return post;
  return { ...post, mediaCheck: undefined, ...(checked.found && !post.sensitive ? { sensitive: true, sensitiveReason: findingName(checked.found) } : {}) };
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** The post as it is known now, read again when that changes. */
export function useChecked<T extends Checkable>(post: T): T {
  useSyncExternalStore(subscribe, () => (post.mediaCheck === undefined ? undefined : known.get(post.mediaCheck)));
  return asChecked(post);
}

/** Asks at once about a post that is on screen, or about to be, where nothing else tells when it comes near. */
export function useCheckNow(mediaCheck: string | undefined) {
  useEffect(() => (mediaCheck === undefined ? undefined : checkMedia(mediaCheck)), [mediaCheck]);
}

/** Posts on a page that shows their pictures small, without covers: the first `limit` are asked about at once. */
export function useAllChecked(posts: Post[], limit = Infinity): Post[] {
  const unchecked = posts.flatMap(({ mediaCheck }) => mediaCheck ?? []);
  const asked = unchecked.slice(0, limit).join("\n");
  useSyncExternalStore(subscribe, () => unchecked.filter((uri) => known.has(uri)).length);
  useEffect(() => {
    if (!asked) return;
    const gone = asked.split("\n").map(checkMedia);
    return () => gone.forEach((leave) => leave());
  }, [asked]);
  return unchecked.length > 0 ? posts.map(asChecked) : posts;
}

export function forgetMediaChecks() {
  generation += 1;
  known.clear();
  tries.clear();
  waiting.clear();
  listeners.forEach((listener) => listener());
}

if (typeof window !== "undefined") subscribeToSession(forgetMediaChecks);
