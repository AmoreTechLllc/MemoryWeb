export type FormatMark = "B" | "I" | "U" | "Spoiler" | "Link";
export type FormatRange = { start: number; end: number; mark: FormatMark };
export type TextStyle = { start: number; end: number; style: "bold" | "italic" | "underline" };

/** The other way round: a post's own text, back in the composer to be edited. */
export function incomingText(content: string, formats: readonly TextStyle[]): { text: string; ranges: FormatRange[] } {
  let text = "";
  let at = 0;
  const cuts: number[] = [];
  const ranges: FormatRange[] = [];
  for (const match of content.matchAll(/\|\|(?=\S)([^|]*(?:\|(?!\|)[^|]*)*\S|\S)\|\|/g)) {
    text += content.slice(at, match.index);
    ranges.push({ start: text.length, end: text.length + match[1].length, mark: "Spoiler" });
    text += match[1];
    at = match.index + match[0].length;
    cuts.push(match.index, at - 2);
  }
  text += content.slice(at);
  /** Where a place in the post ends up once its pipes are out. */
  const moved = (index: number) => index - cuts.reduce((shift, cut) => shift + Math.min(2, Math.max(0, index - cut)), 0);
  for (const { start, end, style } of formats) {
    const mark = (Object.keys(STYLES) as FormatMark[]).find((key) => STYLES[key] === style);
    if (mark && moved(end) > moved(start)) ranges.push({ start: moved(start), end: moved(end), mark });
  }
  return { text, ranges };
}

const STYLES: Partial<Record<FormatMark, TextStyle["style"]>> = { B: "bold", I: "italic", U: "underline" };

/**
 * The composer's text as it is sent. Hidden words go between ||pipes||, which every reader of the post can show or
 * hide by; bold, italic and underlined parts are sent as places in that text.
 */
export function outgoingText(text: string, ranges: readonly FormatRange[]): { content: string; formats: TextStyle[] } {
  // Neighbouring runs of hidden words (typed in pieces) are one spoiler.
  const hidden: Array<{ start: number; end: number }> = [];
  for (const { start, end } of ranges.filter((range) => range.mark === "Spoiler" && text.slice(range.start, range.end).trim()).sort((a, b) => a.start - b.start)) {
    const last = hidden.at(-1);
    if (last && start <= last.end) last.end = Math.max(last.end, end);
    else hidden.push({ start, end });
  }
  // The pipes hug the words, not the spaces around them.
  for (const run of hidden) {
    while (/\s/.test(text[run.start])) run.start += 1;
    while (/\s/.test(text[run.end - 1])) run.end -= 1;
  }

  let content = "";
  let at = 0;
  for (const { start, end } of hidden) {
    content += `${text.slice(at, start)}||${text.slice(start, end)}||`;
    at = end;
  }
  content += text.slice(at);

  /** Where a place in the typed text ends up once the pipes are in. */
  const moved = (index: number, isEnd: boolean) =>
    index + hidden.reduce((shift, run) => shift
      + (isEnd ? (run.start < index ? 2 : 0) : (run.start <= index ? 2 : 0))
      + (isEnd ? (run.end < index ? 2 : 0) : (run.end <= index ? 2 : 0)), 0);

  const formats: TextStyle[] = [];
  for (const { start, end, mark } of [...ranges].sort((a, b) => a.start - b.start)) {
    const style = STYLES[mark];
    if (!style || end <= start) continue;
    const run = { start: moved(start, false), end: moved(end, true), style };
    // Typed letter by letter, a bold word is one bold part.
    const last = formats.findLast((format) => format.style === style);
    if (last && run.start <= last.end) last.end = Math.max(last.end, run.end);
    else formats.push(run);
  }
  return { content, formats };
}
