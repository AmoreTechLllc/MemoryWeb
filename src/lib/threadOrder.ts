import type { Post, Reply } from "./api/types";
import { foldedMentions } from "./foldMentions";

/**
 * A thread's replies as a conversation: the answers to a reply follow it. The design indents them by one level however
 * deep they go, and names who is answered.
 */

/** The reply that a reply's branch starts with, as far as `byId` goes. */
function topOf(reply: Reply, byId: ReadonlyMap<string, Reply>): Reply {
  const way = [reply];
  const passed = new Set([reply.id]);
  for (;;) {
    const parent = byId.get(way.at(-1)!.parentUri ?? "");
    if (!parent) return way.at(-1)!;
    if (passed.has(parent.id)) {
      // The same one for every reply of the circle.
      const circle = way.slice(way.indexOf(parent));
      return circle.reduce((first, other) => (other.id! < first.id! ? other : first));
    }
    passed.add(parent.id);
    way.push(parent);
  }
}

const timeOf = (reply: Reply) => Date.parse(reply.post?.live?.createdAt ?? "") || 0;
const idsOf = (replies: Reply[]) => new Map(replies.flatMap((reply) => (reply.id ? [[reply.id, reply] as const] : [])));

/**
 * `replies` in the order to show them: each branch (a reply to the post, then its answers) together, answers oldest first.
 * Branches with a reply in `shown` keep their order, so that nothing being read moves; the others, those with the
 * latest answer first, go before or after them.
 */
export function placeReplies<T extends Reply>(replies: T[], shown: Reply[] = [], others: "before" | "after" = "after"): T[] {
  const byId = idsOf(replies) as Map<string, T>;
  const all = [...byId.values()];
  const place = new Map(shown.map((reply, index) => [reply.id, index]));
  const branches = new Map<T, { place: number; latest: number }>();
  const answers = new Map<string, T[]>();
  for (const reply of all) {
    const top = topOf(reply, byId) as T;
    const branch = branches.get(top) ?? { place: Infinity, latest: 0 };
    branches.set(top, { place: Math.min(branch.place, place.get(reply.id) ?? Infinity), latest: Math.max(branch.latest, timeOf(reply)) });
    if (reply !== top) answers.set(reply.parentUri!, [...(answers.get(reply.parentUri!) ?? []), reply]);
  }
  for (const list of answers.values()) list.sort((a, b) => timeOf(b) - timeOf(a));
  const listed = [...branches].filter(([, branch]) => branch.place !== Infinity).sort(([, a], [, b]) => a.place - b.place);
  const added = [...branches].filter(([, branch]) => branch.place === Infinity).sort(([, a], [, b]) => b.latest - a.latest);
  return (others === "before" ? [...added, ...listed] : [...listed, ...added]).flatMap(([top]) => {
    const branch: T[] = [];
    // Each list is newest first, so the oldest answer comes off the end first.
    const next = [top];
    for (let reply = next.pop(); reply; reply = next.pop()) {
      branch.push(reply);
      next.push(...(answers.get(reply.id!) ?? []));
    }
    return branch;
  });
}

export type ThreadRow = {
  reply: Reply;
  /** Drawn under the reply its branch starts with. */
  nested: boolean;
  /** The reply it answers; "missing" when that isn't on the page, undefined when it answers the post itself. */
  answers?: Reply | "missing";
  /** The reply's HTML without the names at its start of people who are already in the conversation. */
  html?: string;
};

type Said = Pick<Reply, "handle" | "text" | "textLinks"> & { post?: { author: { id?: string } } };

/** Whoever wrote it and everyone it names, as foldedMentions knows them. */
const peopleIn = ({ handle, text, textLinks, post }: Said) =>
  [handle, post?.author.id, ...(textLinks ?? []).filter((link) => link.type === "mention" || (link.type === "link" && text[link.start] === "@")).map((link) => link.value)]
    .filter((person): person is string => Boolean(person)).map((person) => person.toLowerCase());

/** What the page needs to draw each of `replies`, which stay in the order given. */
export function threadRows(replies: Reply[], root: Post): ThreadRow[] {
  const byId = idsOf(replies);
  const inRoot = peopleIn({ handle: root.author.handle, text: root.text, textLinks: root.live?.textLinks, post: root });
  let above: Reply | undefined;
  return replies.map((reply) => {
    const top = reply.id ? topOf(reply, byId) : reply;
    const nested = above !== undefined && top !== reply && topOf(above, byId) === top;
    above = reply;
    const parent = reply.parentUri && reply.parentUri !== root.id ? byId.get(reply.parentUri) ?? "missing" : undefined;
    if (!reply.html) return { reply, nested, answers: parent };
    // Mastodon starts an answer with everyone in the conversation: those who wrote or were named further up.
    const known = new Set(inRoot);
    const passed = new Set<Reply>([reply]);
    for (let up = byId.get(reply.parentUri ?? ""); up && !passed.has(up); up = byId.get(up.parentUri ?? "")) {
      passed.add(up);
      for (const person of peopleIn(up)) known.add(person);
    }
    return { reply, nested, answers: parent, html: foldedMentions(reply.html, known) };
  });
}
