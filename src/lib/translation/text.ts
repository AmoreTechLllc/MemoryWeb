import { spoilerRuns } from "../moderationView";
import { allLinks, type TextLink } from "../textLinks";

/**
 * A post's text in the pieces that are translated: what stands between ||spoiler|| marks goes on its own, because a
 * translator can drop or move the marks and so show what the author hid.
 */
export function piecesOf(text: string): string[] {
  return spoilerRuns(text)?.map((run) => run.text) ?? [text];
}

/** The translated pieces put back between the author's marks, with the spaces a translator trims off. */
export function joinPieces(text: string, translated: readonly string[]): string {
  const runs = spoilerRuns(text) ?? [{ text, index: null }];
  return runs.map((run, position) => {
    const start = /^\s*/.exec(run.text)![0];
    const end = run.text.trim() ? /\s*$/.exec(run.text)![0] : "";
    // No mark may appear that the author didn't make, nor a new line inside one of theirs.
    const words = (translated[position] ?? "").trim().replace(/\|\|+/g, "|");
    return run.index === null ? `${start}${words}${end}` : `||${words.replace(/\s*\n\s*/g, " ") || run.text}||`;
  }).join("");
}

/**
 * The links of a translated text. Names, tags and addresses mostly come back as they were, and lead where they did in
 * the original. One a translator changed (#gatos to #cats) gets its original wording back when it is clear which it was.
 */
export function relink(original: string, links: TextLink[] | undefined, translated: string): { text: string; links: TextLink[] } {
  const lost: { label: string; link: TextLink }[] = [];
  const kept: TextLink[] = [];
  const free = (start: number, end: number) => !kept.some((link) => start < link.end && link.start < end);
  for (const link of allLinks(original, links)) {
    const label = original.slice(link.start, link.end);
    let start = translated.indexOf(label);
    while (start >= 0 && !free(start, start + label.length)) start = translated.indexOf(label, start + 1);
    if (start >= 0) kept.push({ ...link, start, end: start + label.length });
    else lost.push({ label, link });
  }
  let text = translated;
  const strays = allLinks(translated).filter((link) => free(link.start, link.end));
  for (const type of ["tag", "mention", "link"] as const) {
    const gone = lost.filter(({ link }) => link.type === type);
    const come = strays.filter((link) => link.type === type);
    if (gone.length !== 1 || come.length !== 1) continue;
    const [{ label, link }] = gone;
    // Found again in the text as it is now: an earlier turn may have moved it.
    const was = translated.slice(come[0].start, come[0].end);
    const start = text.indexOf(was);
    if (start < 0) continue;
    const grown = label.length - was.length;
    text = text.slice(0, start) + label + text.slice(start + was.length);
    for (const each of kept) if (each.start >= start) { each.start += grown; each.end += grown; }
    kept.push({ ...link, start, end: start + label.length });
  }
  return { text, links: kept.sort((a, b) => a.start - b.start) };
}
