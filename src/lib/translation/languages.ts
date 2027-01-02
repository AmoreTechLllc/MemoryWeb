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
  const words = wordsOf(text);
  const latin = words.match(/\p{Script=Latin}/gu)?.length ?? 0;
  return locale.maximize().script === "Latn" && latin * 2 < lettersIn(words) ? null : said!;
}

/** Letters that are written for one language, or nearly so. Japanese goes before Chinese, whose characters it uses too. */
const LETTERS_OF: [language: string, letters: RegExp][] = [
  ["ko", /\p{Script=Hangul}/gu],
  ["ja", /[\p{Script=Hiragana}\p{Script=Katakana}]/gu],
  ["zh", /\p{Script=Han}/gu],
  ["th", /\p{Script=Thai}/gu],
  ["el", /\p{Script=Greek}/gu],
  ["he", /\p{Script=Hebrew}/gu],
  ["ka", /\p{Script=Georgian}/gu],
  ["hy", /\p{Script=Armenian}/gu],
  ["km", /\p{Script=Khmer}/gu],
  ["lo", /\p{Script=Lao}/gu],
  ["my", /\p{Script=Myanmar}/gu],
  ["ta", /\p{Script=Tamil}/gu],
  ["te", /\p{Script=Telugu}/gu],
  ["kn", /\p{Script=Kannada}/gu],
  ["ml", /\p{Script=Malayalam}/gu],
  ["gu", /\p{Script=Gujarati}/gu],
  ["si", /\p{Script=Sinhala}/gu],
];

/** The language that the letters alone give away: names in Latin letters make a guess by words unsure. */
function byLetters(words: string): string | null {
  const latin = words.match(/\p{Script=Latin}/gu)?.length ?? 0;
  const all = lettersIn(words);
  if (latin * 2 >= all) return null;
  const others = (words.match(/\p{L}/gu)?.length ?? 0) - latin;
  for (const [language, letters] of LETTERS_OF) {
    const count = words.match(letters)?.length ?? 0;
    // Japanese mixes its own letters with Chinese characters. With only a few of them it can be either.
    if (count >= others * (language === "ja" ? 0.2 : 0.8)) return language;
    if (language === "ja" && count) return null;
  }
  return null;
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
    const language = found.language && found.isReliable() ? found.language : byLetters(words);
    if (guesses.size >= 500) guesses.delete(guesses.keys().next().value!);
    guesses.set(words, language);
    return language;
  } catch {
    // The file didn't load: the post is as one whose language can't be told.
    return null;
  }
}
