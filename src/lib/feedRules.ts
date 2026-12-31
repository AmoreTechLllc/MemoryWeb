import { t } from "@lingui/core/macro";
import { i18n } from "@lingui/core";

/** What a feed someone makes takes in or keeps out. One word entry stands for the word, the phrase and the hashtag. */
export type FeedEntry = WordEntry | { type: "account"; value: string; handle?: string } | SourceEntry;
/** `about`: the one thing it means in this feed, by its Wikidata item; without it, whatever it means. */
export type WordEntry = { type: "word"; value: string; about?: { id: string; name: string } };
/** Everyone on a public list or in a starter pack, or what is posted to a fediverse community, by its address. It only goes in. */
export type SourceEntry = { type: "list" | "pack" | "community"; value: string; name?: string };
/** `together`: only posts that have one of the words and are by one of the people or in one of the communities. */
export type FeedRules = { include: FeedEntry[]; exclude: FeedEntry[]; together: boolean; order: FeedOrder };
/** `popular`: most likes, reposts and answers on both networks together. `mixed`: new and popular. */
export const FEED_ORDERS = ["newest", "popular", "mixed"] as const;
export type FeedOrder = (typeof FEED_ORDERS)[number];
export type FeedSide = "include" | "exclude";

export const isSource = (entry: FeedEntry): entry is SourceEntry => entry.type !== "word" && entry.type !== "account";
export const sourcesIn = (rules: FeedRules): SourceEntry[] => rules.include.filter(isSource);
export const hasCommunity = ({ include }: FeedRules) => include.some(({ type }) => type === "community");
/** Whether there are both words and people or communities, so that a post can be asked to have both. */
export const canBeTogether = ({ include }: FeedRules) => include.some(({ type }) => type === "word") && include.some(({ type }) => type !== "word");

/** The Pod's own limits. */
export const ENTRIES_MAX = 50;
export const SOURCES_MAX = 10;
export const WORD_MAX = 100;
export const FEED_NAME_MAX = 24;
export const FEED_DESCRIPTION_MAX = 300;

const segmenter = new Intl.Segmenter();
export const textLength = (text: string) => [...segmenter.segment(text)].length;
export const cutText = (text: string, most: number) => [...segmenter.segment(text)].slice(0, most).map(({ segment }) => segment).join("");

/** What two entries for the same thing share: "Final Fantasy" and "finalfantasy" are one, as they are on the Pod. A hashtag with a dot or joiner inside is its own. */
export function entryKey(entry: FeedEntry): string {
  if (entry.type !== "word") return `${entry.type}:${entry.value}`;
  const written = entry.value.normalize("NFKC").trim().replace(/[\u00B7\u30FB\u200C]+$/u, "");
  const isTag = /^[\p{L}\p{N}][\p{L}\p{M}\p{N}_\u00B7\u30FB\u200C]*$/u.test(written);
  return `word:${(isTag ? written : written.replace(/[^\p{L}\p{M}\p{N}_]+/gu, "")).toLowerCase()}`;
}

/** What was typed or pasted, cut at commas, semicolons and new lines: words without their #, and accounts by their @. */
export function typedParts(text: string): { words: string[]; handles: string[] } {
  const words: string[] = [];
  const handles: string[] = [];
  for (const raw of text.split(/[,;\n，、；]+/)) {
    const part = raw.trim().replace(/\s+/g, " ");
    if (/^@[^\s@]/.test(part)) handles.push(part.slice(1));
    else {
      const word = part.replace(/^[#＃]+\s*/, "").slice(0, WORD_MAX).trim();
      if (/[\p{L}\p{N}]/u.test(word)) words.push(word);
    }
  }
  return { words, handles };
}

/** Puts entries on one side, newest first, and takes them off the other. Says which were new, which were there, and which had no room. */
export function addEntries(rules: FeedRules, side: FeedSide, entries: FeedEntry[]): { rules: FeedRules; added: FeedEntry[]; had: FeedEntry[]; noRoom: FeedEntry[] } {
  const other: FeedSide = side === "include" ? "exclude" : "include";
  const known = new Map(rules[side].map((entry) => [entryKey(entry), entry]));
  const added: FeedEntry[] = [];
  const had: FeedEntry[] = [];
  const noRoom: FeedEntry[] = [];
  let sources = sourcesIn(rules).length;
  for (const entry of entries) {
    const key = entryKey(entry);
    const there = known.get(key);
    if (there) {
      if (!had.includes(there) && !added.includes(there)) had.push(there);
    } else if (known.size >= ENTRIES_MAX || (isSource(entry) && (side === "exclude" || sources >= SOURCES_MAX))) noRoom.push(entry);
    else {
      if (isSource(entry)) sources += 1;
      known.set(key, entry);
      added.push(entry);
    }
  }
  const moved = new Set(added.map(entryKey));
  const next = { ...rules, [side]: [...[...added].reverse(), ...rules[side]], [other]: rules[other].filter((entry) => !moved.has(entryKey(entry))) };
  return { rules: next, added, had, noRoom };
}

export const withoutEntry = (rules: FeedRules, side: FeedSide, entry: FeedEntry): FeedRules =>
  ({ ...rules, [side]: rules[side].filter((other) => entryKey(other) !== entryKey(entry)) });

/** What the other words of a feed are, which say most about what one of them means. */
export const besideWord = ({ include }: FeedRules, entry: FeedEntry): string[] => include.flatMap((other) => (other.type === "word" && entryKey(other) !== entryKey(entry) ? other.value : [])).slice(0, 10);

/** Whether a meaning is called just what the word is, so that its name alone says nothing. */
export const sameName = (name: string, word: string): boolean => name.localeCompare(word.replace(/^#/, ""), undefined, { sensitivity: "accent" }) === 0;

/** What a meaning is called next to the word: "Cloud Strife", but "Mercury (first planet)" for Mercury. */
export const meaningLabel = (word: string, { name, description }: { name: string; description?: string | null }): string =>
  sameName(name, word) && description ? `${name} (${description})` : name;

/** Makes a word of the feed mean one thing, or with no `about` whatever it means. */
export const withMeaning = (rules: FeedRules, entry: FeedEntry, about: WordEntry["about"]): FeedRules =>
  ({ ...rules, include: rules.include.map((other) => (other.type === "word" && entryKey(other) === entryKey(entry) ? { type: "word", value: other.value, ...(about ? { about } : {}) } : other)) });

/** Puts an entry back where it was. As with adding one, it leaves the other side if it was put there meanwhile. */
export function putBack(rules: FeedRules, side: FeedSide, entry: FeedEntry, at: number): FeedRules {
  if (rules[side].some((other) => entryKey(other) === entryKey(entry))) return rules;
  const cleared = withoutEntry(rules, side === "include" ? "exclude" : "include", entry);
  return { ...cleared, [side]: cleared[side].toSpliced(at, 0, entry) };
}

const listed = (labels: string[]) => new Intl.ListFormat(i18n.locale || "en", { type: "conjunction" }).format(labels);
/** Oldest first, as they were typed; a long list ends in how many more there are. */
const some = (labels: string[], most: number) => {
  const ordered = [...labels].reverse();
  const more = ordered.length - most;
  return listed(more > 0 ? [...ordered.slice(0, most), t`${more} more`] : ordered);
};

/** A name to start from: the first two things in it where both fit, else the first. */
export function suggestedName(labels: string[]): string {
  const ordered = [...labels].reverse();
  const two = listed(ordered.slice(0, 2));
  return textLength(two) <= FEED_NAME_MAX ? two : cutText(ordered[0] ?? "", FEED_NAME_MAX).trim();
}

/** A description to start from, written from what is in the feed. `everyone` reads it: then not what stays out, which can be about people. */
export function suggestedDescription(rules: FeedRules, label: (entry: FeedEntry) => string, everyone = false): string {
  const of = (side: FeedSide, type: FeedEntry["type"]) => rules[side].filter((entry) => entry.type === type).map(label);
  const [words, people, places, out] = [of("include", "word"), rules.include.filter(({ type }) => type !== "word" && type !== "community").map(label), of("include", "community"), [...of("exclude", "account"), ...of("exclude", "word")]];
  const sentences: string[] = [];
  const together = rules.together && canBeTogether(rules);
  if (together) sentences.push(places.length ? t`Posts about ${some(words, 5)} from ${some([...places, ...people], 4)}.` : t`Posts about ${some(words, 5)} by ${some(people, 4)}.`);
  else if (words.length) sentences.push(t`Posts about ${some(words, 5)}.`);
  if (places.length && !together) sentences.push(t`What people post to ${some(places, 4)}.`);
  if (people.length && !together) sentences.push(words.length || places.length ? t`Also posts by ${some(people, 4)}.` : t`Posts by ${some(people, 4)}.`);
  if (out.length && !everyone) sentences.push(t`Keeps out ${some(out, 4)}.`);
  return cutText(sentences.join(" "), FEED_DESCRIPTION_MAX);
}
