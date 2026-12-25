import DOMPurify from "dompurify";

// Remote ActivityPub posts arrive as HTML. Only these tags and the link's href survive; everything else
// (scripts, styles, inline style attributes, event handlers, images, iframes, forms) is removed.
const ALLOWED_TAGS = ["p", "br", "a", "span", "strong", "em", "b", "i", "u", "ul", "ol", "li", "blockquote", "code", "pre"];
const ALLOWED_ATTR = ["href"];
const LINK_REL = "noopener noreferrer nofollow ugc";

/** True for an absolute http or https address; anything else (javascript:, data:, relative paths) is refused. */
export function isHttpUrl(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 4096) return false;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

let purifier: ReturnType<typeof DOMPurify> | null = null;

function getPurifier() {
  if (purifier) return purifier;
  const instance = DOMPurify(window);
  // Mastodon hides the scheme and the tail of long links in spans marked "invisible" and marks the cut with
  // "ellipsis"; class attributes are stripped, so shorten those links here the way Mastodon shows them.
  instance.addHook("uponSanitizeElement", (node, data) => {
    if (data.tagName !== "span" || !(node instanceof Element)) return;
    const classes = node.getAttribute("class")?.split(/\s+/) ?? [];
    if (classes.includes("invisible")) node.textContent = "";
    else if (classes.includes("ellipsis")) node.textContent = `${node.textContent ?? ""}…`;
  });
  instance.addHook("afterSanitizeAttributes", (node) => {
    if (node.nodeName !== "A") return;
    const href = node.getAttribute("href");
    if (!isHttpUrl(href)) {
      node.removeAttribute("href");
      return;
    }
    node.setAttribute("rel", LINK_REL);
    node.setAttribute("target", "_blank");
  });
  purifier = instance;
  return instance;
}

/** Sanitized HTML for a post body, safe to set as innerHTML. */
export function sanitizePostHtml(html: string): string {
  return getPurifier().sanitize(html, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOWED_URI_REGEXP: /^https?:\/\//i,
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
    KEEP_CONTENT: true,
    RETURN_TRUSTED_TYPE: false,
  }) as string;
}

/** The text of sanitized HTML, with paragraphs and line breaks kept as new lines (for filters and previews). */
export function htmlToText(html: string): string {
  const doc = new DOMParser().parseFromString(
    html.replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|li|blockquote|pre)>/gi, "\n\n"),
    "text/html",
  );
  return (doc.body.textContent ?? "").replace(/\n{3,}/g, "\n\n").trim();
}

/** True when a post's content is markup rather than plain text. */
export function looksLikeHtml(value: string): boolean {
  return /<\/?(p|br|a|span|strong|em|b|i|ul|ol|li|blockquote|code|pre)(\s[^>]*)?\/?>/i.test(value);
}
