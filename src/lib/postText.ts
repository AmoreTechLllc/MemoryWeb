export type FormatMark = "B" | "I" | "U" | "Spoiler" | "Link";
export type FormatRange = { start: number; end: number; mark: FormatMark };
export type TextStyle = { start: number; end: number; style: "bold" | "italic" | "underline" };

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
