import { t } from "@lingui/core/macro";
import { useSyncExternalStore } from "react";
import { apiRequest, MemoryApiRequestError, RIGHT_MISSING } from "./api/client";
import { subscribeToSession } from "./api/session";
import type { Post } from "./api/types";
import { toast } from "./toast";

/**
 * Likes and reposts of the posts on screen. A tap shows at once, on every place the post is, and is carried out by
 * the Memory API on the post's own network. Requests for one post run one after another, and only the newest wish
 * counts; when the API refuses it, the button goes back to what the API last confirmed. A sample post (no `live`)
 * only changes on this screen.
 */

type Kind = "like" | "repost";
type Wish = { wanted: boolean; confirmed: boolean; ask: number; running: Promise<void> | null };

const wishes = new Map<string, Wish>();
const listeners = new Set<() => void>();
let version = 0;
let generation = 0;

function changed() {
  version += 1;
  for (const listener of listeners) listener();
}

const keyOf = (kind: Kind, post: Post) => `${kind} ${post.live?.uri ?? post.id}`;
const initially = (kind: Kind, post: Post) => (kind === "like" ? post.live?.likedByYou : post.live?.repostedByYou) === true;

// Another account's likes are its own.
if (typeof window !== "undefined") {
  subscribeToSession(() => {
    generation += 1;
    wishes.clear();
    changed();
  });
}

const FAILED: Record<Kind, [string, string]> = {
  like: [t`Your like didn’t go through. Try again.`, t`Your like is still there. Try again.`],
  repost: [t`Your repost didn’t go through. Try again.`, t`Your repost is still there. Try again.`],
};

const NEEDS_OK = t`Your Pod needs your OK first.`;

async function send(kind: Kind, uri: string, wanted: boolean) {
  await apiRequest(`at/${kind}s${wanted ? "" : "/remove"}`, {
    method: "POST",
    body: JSON.stringify(uri.startsWith("at://") ? { atUri: uri } : { objectUri: uri }),
  });
}

export async function toggleEngagement(kind: Kind, post: Post): Promise<void> {
  const key = keyOf(kind, post);
  const start = initially(kind, post);
  const wish = wishes.get(key) ?? { wanted: start, confirmed: start, ask: 0, running: null };
  wish.wanted = !wish.wanted;
  const ask = ++wish.ask;
  wishes.set(key, wish);
  changed();
  const uri = post.live?.uri;
  if (!uri) return;

  const startedIn = generation;
  const run = (wish.running ?? Promise.resolve()).then(async () => {
    // A newer tap carries the final wish on its own turn.
    if (wish.ask !== ask || startedIn !== generation || wish.confirmed === wish.wanted) return;
    const { wanted } = wish;
    try {
      await send(kind, uri, wanted);
      wish.confirmed = wanted;
    } catch (error) {
      if (wish.ask !== ask || startedIn !== generation) return;
      wish.wanted = wish.confirmed;
      changed();
      const refusal = error instanceof MemoryApiRequestError ? error : null;
      toast(refusal?.status === 401 ? t`Sign in again to do that.` : refusal?.code === RIGHT_MISSING ? NEEDS_OK : FAILED[kind][wanted ? 0 : 1]);
    }
  });
  wish.running = run;
  await run;
}

export function useEngagement(post: Post) {
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => version,
  );
  const state = (kind: Kind, total: number) => {
    const before = initially(kind, post);
    const now = wishes.get(keyOf(kind, post))?.wanted ?? before;
    return { on: now, total: Math.max(0, total - (before ? 1 : 0) + (now ? 1 : 0)) };
  };
  const like = state("like", post.live ? post.live.likes : post.reactions.reduce((sum, [, count]) => sum + count, 0));
  const repost = state("repost", post.live?.reposts ?? 0);
  return {
    liked: like.on,
    likes: like.total,
    toggleLike: () => void toggleEngagement("like", post),
    reposted: repost.on,
    reposts: repost.total,
    toggleRepost: () => void toggleEngagement("repost", post),
  };
}
