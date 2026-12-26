import { isHttpUrl } from "./sanitizeHtml";

/** Where a part of a post's text leads. `start` and `end` are places in the text. */
export type TextLink = { start: number; end: number; type: "link" | "tag" | "mention"; value: string };

/** A piece of a post's text; `link` is where a tap on it goes. */
export type TextRun = { text: string; link?: Pick<TextLink, "type" | "value"> };

/** A hashtag as Memory keeps them: letters, digits and _, not digits alone. */
const TAG = /^[\p{L}\p{M}\p{N}_]{1,64}$/u;
const FOUND = /(?<url>https?:\/\/[^\s<>"“”]+)|(?<=^|[\s([{"'“‘«.,;:!?¿¡/|—–-])[#＃](?<tag>[\p{L}\p{M}\p{N}_]{1,64})(?![\p{L}\p{M}\p{N}_])/giu;

/** The hashtag a link's own text names (#art), without its #; null when the text is anything else. */
export function tagOf(text: string): string | null {
  const tag = text.trim().replace(/^[#＃]/, "");
  return tag !== text.trim() && TAG.test(tag) && !/^\p{N}+$/u.test(tag) ? tag : null;
}

/** A web address in running text ends before the punctuation of the sentence, and before a bracket it didn't open. */
function trimUrl(url: string): string {
  let end = url;
  for (;;) {
    const last = end.at(-1) ?? "";
    if (/[.,;:!?'’…*_~]/.test(last)) end = end.slice(0, -1);
    else if (last === ")" && end.split("(").length < end.split(")").length) end = end.slice(0, -1);
    else if (last === "]" && end.split("[").length < end.split("]").length) end = end.slice(0, -1);
    else return end;
  }
}

function findLinks(text: string): TextLink[] {
  return [...text.matchAll(FOUND)].flatMap((match): TextLink[] => {
    const start = match.index;
    if (match.groups?.url) {
      const value = trimUrl(match.groups.url);
      return isHttpUrl(value) ? [{ start, end: start + value.length, type: "link", value }] : [];
    }
    const value = tagOf(match[0]);
    return value ? [{ start, end: start + match[0].length, type: "tag", value }] : [];
  });
}

/** Every link of a plain text, in order: those the network gave with the post, and hashtags and addresses it left unmarked. */
export function allLinks(text: string, given: TextLink[] = []): TextLink[] {
  const fits = given.filter((link) => link.start >= 0 && link.end <= text.length && link.start < link.end);
  const rest = findLinks(text).filter((found) => !fits.some((link) => found.start < link.end && link.start < found.end));
  let last = 0;
  return [...fits, ...rest].sort((a, b) => a.start - b.start).filter((link) => {
    if (link.start < last) return false;
    last = link.end;
    return true;
  });
}

export function textRuns(text: string, given?: TextLink[]): TextRun[] {
  const runs: TextRun[] = [];
  let at = 0;
  for (const { start, end, type, value } of allLinks(text, given)) {
    if (start > at) runs.push({ text: text.slice(at, start) });
    runs.push({ text: text.slice(start, end), link: { type, value } });
    at = end;
  }
  if (at < text.length) runs.push({ text: text.slice(at) });
  return runs;
}

/** The first page a post links to, for its preview; hashtags and mentions are not pages. */
export function firstLink(text: string, html: string | undefined, given?: TextLink[]): string | undefined {
  if (!html) return allLinks(text, given).find((link) => link.type === "link")?.value;
  const doc = new DOMParser().parseFromString(html, "text/html");
  for (const anchor of doc.querySelectorAll("a[href]")) {
    const href = anchor.getAttribute("href");
    if (isHttpUrl(href) && !/^\s*[#＃@]/.test(anchor.textContent ?? "")) return href;
  }
  return allLinks(doc.body.textContent ?? "").find((link) => link.type === "link")?.value;
}

/**
 * Sanitized post HTML in which hashtags and addresses that the server left as plain text can be tapped too. Only text
 * outside links and code is touched, through the DOM.
 */
export function linkedHtml(html: string): string {
  if (typeof document === "undefined" || !/[#＃]|https?:/i.test(html)) return html;
  const template = document.createElement("template");
  template.innerHTML = html;
  const walker = document.createTreeWalker(template.content, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.parentElement?.closest("a, code, pre")) nodes.push(node as Text);
  }
  let changed = false;
  for (const node of nodes) {
    const runs = textRuns(node.data);
    if (!runs.some((run) => run.link)) continue;
    changed = true;
    node.replaceWith(...runs.map((run) => {
      if (!run.link) return run.text;
      if (run.link.type === "link") {
        const anchor = document.createElement("a");
        anchor.href = run.link.value;
        anchor.target = "_blank";
        anchor.rel = "noopener noreferrer nofollow ugc";
        anchor.textContent = run.text;
        return anchor;
      }
      const tag = document.createElement("span");
      tag.className = "post-link";
      tag.dataset.tag = run.link.value;
      tag.setAttribute("role", "link");
      tag.tabIndex = 0;
      tag.textContent = run.text;
      return tag;
    }));
  }
  return changed ? template.innerHTML : html;
}
