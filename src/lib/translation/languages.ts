import { textRuns } from "../textLinks";

const parsed = (tag: string): Intl.Locale | null => {
  try {
    return new Intl.Locale(tag);
  } catch {
    return null;
  }
};

/** Norwegian is written in two ways, and marked as either or neither. */
const ONE: Record<string, string> = { nb: "no", nn: "no", fil: "tl" };

/** What decides whether someone can read a text: the language, and for Chinese the characters. */
export function readingOf(tag: string): string | null {
  const locale = parsed(tag);
  if (!locale) return null;
  const language = ONE[locale.language] ?? locale.language;
  return language === "zh" ? `zh-${locale.maximize().script ?? "Hans"}` : language;
}

export const sameLanguage = (a: string, b: string): boolean => {
  const reading = readingOf(a);
  return reading !== null && reading === readingOf(b);
};

/** The words of a post, to tell its language by: no addresses, names, tags, spoiler marks or emoji. */
export const wordsOf = (text: string): string =>
  textRuns(text).map((run) => (run.link ? " " : run.text)).join("")
    .replace(/@[\w.-]+/g, " ").replace(/\|\|/g, " ").replace(/\p{Extended_Pictographic}/gu, " ").replace(/\s+/g, " ").trim();

const lettersIn = (words: string): number => {
  const letters = words.match(/\p{L}/gu)?.length ?? 0;
  // Three characters of Chinese, Japanese or Korean say as much as twelve letters.
  const dense = words.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu)?.length ?? 0;
  return letters + dense * 3;
};

/** A word or two, such as "Tja", comes back as nonsense: that waits for a tap. */
export const enoughToTranslate = (text: string): boolean => lettersIn(wordsOf(text)) >= 12;

/**
 * What its author says a text is written in, unless its letters rule that out: many apps mark every post with the
 * language they are set to, so a Chinese post can come marked as English.
 */
export function saidLanguage(said: string | null | undefined, text: string): string | null {
  const locale = said ? parsed(said) : null;
  if (!locale) return null;
  const letters = wordsOf(text).match(/\p{L}/gu) ?? [];
  const latin = letters.filter((letter) => /\p{Script=Latin}/u.test(letter)).length;
  return locale.maximize().script === "Latn" && latin * 2 < letters.length ? null : said!;
}

const guesses = new Map<string, string | null>();

/** What was guessed before for this text, at once. */
export const guessedBefore = (text: string): string | null => guesses.get(wordsOf(text).slice(0, 500)) ?? null;

/**
 * The language of a post whose author gave none, or null when that isn't sure. Told on this device by ELD (Apache-2.0),
 * whose data loads with the first such post.
 */
export async function guessLanguage(text: string): Promise<string | null> {
  const words = wordsOf(text).slice(0, 500);
  // Too little to go by.
  if (lettersIn(words) < 12) return null;
  const known = guesses.get(words);
  if (known !== undefined) return known;
  try {
    const { eld } = await import("eld/extrasmall");
    const found = eld.detect(words);
    const language = found.language && found.isReliable() ? found.language : null;
    if (guesses.size >= 500) guesses.delete(guesses.keys().next().value!);
    guesses.set(words, language);
    return language;
  } catch {
    // The file didn't load: the post is as one whose language can't be told.
    return null;
  }
}
