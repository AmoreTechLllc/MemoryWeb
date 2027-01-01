/** Words in a story: which can be tapped, and how they break into lines on its picture. */

const HASHTAG = /(?:^|\s)(#[\p{L}\p{N}_]*[\p{L}_][\p{L}\p{N}_]*)/gu;
const LINK = /https?:\/\/[^\s<>"]+/gu;

/** Hashtags and links, once each, in the order they are written. */
export function tappableWords(text: string): string[] {
  const found = [
    ...[...text.matchAll(HASHTAG)].map((match) => ({ at: match.index + match[0].indexOf("#"), word: match[1] })),
    ...[...text.matchAll(LINK)].map((match) => ({ at: match.index, word: match[0].replace(/[.,;:!?)\]}'"”’]+$/u, "") })),
  ].sort((a, b) => a.at - b.at);
  const seen = new Set<string>();
  return found.map(({ word }) => word).filter((word) => !seen.has(word.toLowerCase()) && seen.add(word.toLowerCase())).slice(0, 8);
}

export function linkSafe(word: string): boolean {
  try {
    return ["http:", "https:"].includes(new URL(word).protocol);
  } catch {
    return false;
  }
}

/**
 * The words in lines of at most `width`, as `measure` measures them. Breaks at spaces, and inside a word (or in a
 * language without spaces) only where it has to.
 */
export function wrapWords(text: string, width: number, measure: (line: string) => number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.trim().split("\n")) {
    let line = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const longer = line ? `${line} ${word}` : word;
      if (measure(longer) <= width) {
        line = longer;
        continue;
      }
      if (line) lines.push(line);
      line = "";
      for (const character of word) {
        if (line && measure(line + character) > width) {
          lines.push(line);
          line = "";
        }
        line += character;
      }
    }
    lines.push(line);
  }
  return lines;
}

/** The largest size from `largest` to `smallest` at which the words fit the box, with their lines. */
export function fitWords(text: string, box: { width: number; height: number }, sizes: { largest: number; smallest: number; lineHeight: number }, measureAt: (size: number) => (line: string) => number): { size: number; lines: string[]; fits: boolean } {
  for (let size = sizes.largest; ; size -= 4) {
    const lines = wrapWords(text, box.width, measureAt(size));
    const fits = lines.length * size * sizes.lineHeight <= box.height;
    if (fits || size - 4 < sizes.smallest) return { size, lines, fits };
  }
}
