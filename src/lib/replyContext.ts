import { t } from "@lingui/core/macro";
import { foldedMentions } from "./foldMentions";
import { htmlToLinkedText, mentionOf, type TextLink } from "./textLinks";

/**
 * Whom a reply answers when it is shown without its thread. Mastodon starts an answer with everyone in the
 * conversation; what Memory says of the post above tells those names from the ones the author brought in.
 */

type Raw = Record<string, unknown>;
const record = (value: unknown): Raw | null => (value && typeof value === "object" && !Array.isArray(value) ? (value as Raw) : null);
const str = (value: unknown) => (typeof value === "string" ? value : "");

/** The post above, as Memory gives it. */
export type RawReplyTo = { authorId: string; authorName: string; authorHandle: string | null; mentions: unknown };

export function replyToOf(value: unknown): RawReplyTo | null {
  const raw = record(value);
  return raw && str(raw.authorId) ? { authorId: str(raw.authorId), authorName: str(raw.authorName), authorHandle: str(raw.authorHandle) || null, mentions: raw.mentions } : null;
}

/** Whom a status in Activity or Stories answers, from the `place` Memory gives it. */
export const placeReplyTo = (place: unknown) => replyToOf(record(place)?.replyTo);

type Mention = { text: string; names: string[] };

function mentionsOf(value: unknown): Mention[] {
  return (Array.isArray(value) ? value : []).flatMap((item): Mention[] => {
    const [text, href] = [str(record(item)?.text), str(record(item)?.href)];
    return text && href ? [{ text, names: [mentionOf(text, href), href].flatMap((name) => (name ? [name.toLowerCase()] : [])) }] : [];
  });
}

/** Everyone the post above brings into its answers, as foldedMentions knows them; `handle` is its author's as shown. */
export function knownFrom(replyTo: RawReplyTo, handle?: string): Set<string> {
  return new Set([replyTo.authorId, replyTo.authorHandle, handle, ...mentionsOf(replyTo.mentions).flatMap((mention) => mention.names)]
    .flatMap((name) => (name ? [name.toLowerCase()] : [])));
}

/** A post's words without the names its conversation carries along. */
export type ShownWords = { text: string; html?: string; textLinks?: TextLink[] };

/** Undefined when the sanitized `html` shows as it is. */
export function shownWords(html: string, known: ReadonlySet<string>): ShownWords | undefined {
  const shown = foldedMentions(html, known);
  if (shown === html) return undefined;
  const { text, links } = htmlToLinkedText(shown);
  return { text, html: shown, textLinks: links.length ? links : undefined };
}

/** The words to show for a post on its own. What reads all of them (filters, search, an edit) takes post.text. */
export function wordsOf(post: { text: string; live?: { html?: string; textLinks?: TextLink[]; shown?: ShownWords } }): ShownWords {
  return post.live?.shown ?? { text: post.text, html: post.live?.html, textLinks: post.live?.textLinks };
}

/** wordsOf as one line, for a card with no room for the "Reply to" line. */
export function lineOf(post: Parameters<typeof wordsOf>[0] & { live?: { replyTo?: { name: string } } }): string {
  const name = post.live?.shown && post.live.replyTo?.name;
  const { text } = wordsOf(post);
  return name ? t`Reply to ${name}: ${text}` : post.text;
}

/**
 * The same for a notification's plain words. `place` has the status's own mentions in their order, so each name at
 * the start is matched with the account it links to, never by its short form alone.
 */
export function foldedNames(text: string, place: unknown): string {
  const [mentions, replyTo] = [mentionsOf(record(place)?.mentions), placeReplyTo(place)];
  if (!mentions.length || !replyTo) return text;
  const known = knownFrom(replyTo);
  const kept: string[] = [];
  let rest = text.trimStart();
  for (const mention of mentions) {
    const [said] = /^\S+/.exec(rest) ?? [];
    if (said !== mention.text) break;
    rest = rest.slice(said.length).trimStart();
    if (!mention.names.some((name) => known.has(name))) kept.push(said);
  }
  return rest ? [...kept, rest].join(" ") : text;
}
