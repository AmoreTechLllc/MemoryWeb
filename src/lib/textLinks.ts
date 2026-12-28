import { isHttpUrl, sanitizePostHtml } from "./sanitizeHtml";

/** Where a part of a post's text leads. `start` and `end` are places in the text. */
export type TextLink = { start: number; end: number; type: "link" | "tag" | "mention"; value: string };

/** A piece of a post's text; `link` is where a tap on it goes. */
export type TextRun = { text: string; link?: Pick<TextLink, "type" | "value"> };

/** A hashtag as Memory keeps them: letters, digits and _, not digits alone. */
const TAG = /^[\p{L}\p{M}\p{N}_]{1,64}$/u;
const FOUND = /(?<url>https?:\/\/[^\s<>"“”]+)|(?<=^|[\s([{"'“‘«.,;:!?¿¡/|—–-])(?<mention>@[\w.~-]{1,64}@(?:[a-z0-9-]+\.)+[a-z]{2,63})(?![\w@-])|(?<=^|[\s([{"'“‘«.,;:!?¿¡/|—–-])[#＃](?<tag>[\p{L}\p{M}\p{N}_]{1,64})(?![\p{L}\p{M}\p{N}_])/giu;

/** The hashtag a link's own text names (#art), without its #; null when the text is anything else. */
export function tagOf(text: string): string | null {
  const tag = text.trim().replace(/^[#＃]/, "");
  return tag !== text.trim() && TAG.test(tag) && !/^\p{N}+$/u.test(tag) ? tag : null;
}

/**
 * The account a link in a post's HTML mentions, as Paper opens it: @user@host, a Bluesky handle or an actor's address.
 * Null when the link isn't a mention, or its address doesn't say whose profile it is.
 */
export function mentionOf(text: string, href: string | null | undefined): string | null {
  const [, name, host] = /^@([^\s@/]+)(?:@([^\s@/]+))?$/.exec(text.trim()) ?? [];
  if (!name || !isHttpUrl(href)) return null;
  if (host?.includes(".")) return `@${name}@${host}`;
  const url = new URL(href);
  let path: string[];
  try {
    path = decodeURIComponent(url.pathname).split("/").filter(Boolean);
  } catch {
    return null;
  }
  const last = path.at(-1) ?? "";
  if (url.hostname === "bsky.app") return path[0] === "profile" && path[1] ? path[1] : null;
  // Bridgy Fed's address of a Bluesky account.
  if (last.startsWith("did:")) return url.protocol === "https:" ? href : null;
  return last.replace(/^@/, "").toLowerCase() === name.toLowerCase() ? `@${name}@${url.host.replace(/^www\./, "")}` : null;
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
    if (match.groups?.mention) return [{ start, end: start + match[0].length, type: "mention", value: match[0] }];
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

const BLOCKS = new Set(["P", "LI", "BLOCKQUOTE", "PRE", "UL", "OL"]);

/**
 * Sanitized post HTML as plain text, for cards that show only that, with the places its links had. Spaces are those a
 * browser shows: a line break in the HTML source is one space, and only paragraphs and <br> start a new line.
 */
export function htmlToLinkedText(html: string): { text: string; links: TextLink[] } {
  let text = "";
  const links: TextLink[] = [];
  const newLines = (count: number) => {
    text = text.replace(/ +$/, "");
    if (text) text = text.replace(/\n*$/, (had) => "\n".repeat(Math.min(2, Math.max(had.length, count === 1 ? had.length + 1 : 2))));
  };
  const walk = (parent: Node, pre: boolean) => {
    for (const node of parent.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) {
        const value = pre ? node.nodeValue ?? "" : (node.nodeValue ?? "").replace(/[ \t\r\n\f]+/g, " ");
        text += !text || /[ \n]$/.test(text) ? value.replace(/^ /, "") : value;
        continue;
      }
      if (!(node instanceof Element)) continue;
      if (node.tagName === "BR") {
        newLines(1);
        continue;
      }
      const block = BLOCKS.has(node.tagName);
      if (block) newLines(2);
      const from = text.length;
      walk(node, pre || node.tagName === "PRE");
      if (node.tagName === "A") {
        const said = text.slice(from);
        const start = from + said.length - said.trimStart().length;
        const end = from + said.trimEnd().length;
        const href = node.getAttribute("href");
        const tag = tagOf(said);
        const mention = mentionOf(said, href);
        if (end > start && tag) links.push({ start, end, type: "tag", value: tag });
        else if (end > start && mention) links.push({ start, end, type: "mention", value: mention });
        else if (end > start && isHttpUrl(href)) links.push({ start, end, type: "link", value: href });
      }
      if (block) newLines(2);
    }
  };
  walk(new DOMParser().parseFromString(html, "text/html").body, false);
  return { text: text.trimEnd(), links };
}

/** A profile's bio with its links; one without HTML is its plain text. */
export function bioText(profile: { bio: string; bioHtml?: string }): { text: string; links?: TextLink[] } {
  return profile.bioHtml ? htmlToLinkedText(sanitizePostHtml(profile.bioHtml)) : { text: profile.bio };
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
      tag.dataset[run.link.type] = run.link.value;
      tag.setAttribute("role", "link");
      tag.tabIndex = 0;
      tag.textContent = run.text;
      return tag;
    }));
  }
  return changed ? template.innerHTML : html;
}
