import { mentionOf } from "./textLinks";

const isBlank = (node: Node) => node.nodeType === Node.TEXT_NODE && !node.nodeValue?.trim();
const isBreak = (node: Node | null) => node instanceof Element && node.tagName === "BR";

/** The names of the account a node is a mention of, when it is nothing but that: a link, or Mastodon's span around one. */
function mentionIn(node: Node): string[] | null {
  if (!(node instanceof Element)) return null;
  const link = node.tagName === "A" ? node : node.tagName === "SPAN" ? node.querySelector("a") : null;
  if (!link || link.textContent?.trim() !== node.textContent?.trim()) return null;
  const said = link.textContent?.trim() ?? "";
  // Some servers link an address that doesn't say whose it is: the address itself then stands for the account.
  return /^@[^\s@/]+(?:@[^\s@/]+)?$/.test(said) ? [mentionOf(said, link.getAttribute("href")), link.getAttribute("href")].flatMap((name) => (name ? [name.toLowerCase()] : [])) : null;
}

/** A name that a word or a comma is joined to ("@ada's idea", "@ada, yes") belongs to the sentence. */
const standsAlone = (next: Node | null) =>
  !next || isBreak(next) || (next.nodeType === Node.TEXT_NODE ? /^\s/.test(next.nodeValue ?? "") || !next.nodeValue : mentionIn(next) !== null);

/**
 * Sanitized reply HTML without the names it starts with, as far as they are in `known` (lower case, as mentionOf gives
 * them, or the address linked to). A name that isn't, one the author brought in, stays, and so does the text of a reply that is only names.
 */
export function foldedMentions(html: string, known: ReadonlySet<string>): string {
  if (typeof document === "undefined" || !known.size || !html.includes("@")) return html;
  const template = document.createElement("template");
  template.innerHTML = html;
  let folded = false;
  // Goes through a block's start; true when nothing but names was in it, so the next block may start with more.
  const fold = (block: ParentNode & Node): boolean => {
    for (let node = block.firstChild; node;) {
      const next: Node | null = node.nextSibling;
      if (node instanceof Element && node.tagName === "P") {
        if (!fold(node)) return false;
        if (!node.textContent?.trim() && !node.querySelector("img")) node.remove();
      } else if (!isBlank(node) && !isBreak(node)) {
        const person = mentionIn(node);
        if (!person || !standsAlone(next)) return false;
        if (person.some((name) => known.has(name))) {
          node.parentNode?.removeChild(node);
          folded = true;
        }
      }
      node = next as ChildNode | null;
    }
    return true;
  };
  fold(template.content);
  if (!folded || !template.content.textContent?.trim()) return html;
  // The spaces and line breaks that stood between the names.
  const first = template.content.firstElementChild;
  for (const block of first?.tagName === "P" ? [template.content, first] : [template.content]) {
    while (block.firstChild && (isBlank(block.firstChild) || isBreak(block.firstChild))) block.firstChild.remove();
    if (block.firstChild?.nodeType === Node.TEXT_NODE) block.firstChild.nodeValue = block.firstChild.nodeValue!.trimStart();
  }
  return template.innerHTML;
}
