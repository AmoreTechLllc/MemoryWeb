import type { ContentSafetyFields, ModerationReason } from "./api/types";

/**
 * How a post shows, from Memory's decision (moderation), in the Paper design's terms (Post.dc.html): one label
 * cover at most ("Show post" / "Why?"), a media veil for a label that blurs media, a chip for an informational
 * label, and the author's own content warning and sensitive media handled as before. Keyword filters keep their
 * own treatment.
 */

const LABEL_KINDS: ReadonlySet<ModerationReason["kind"]> = new Set(["label", "account-label", "self-label"]);

export type LabelView = {
  reason: ModerationReason;
  /** Can't be opened here: an adult-only label while adult content is off, or a moderators' !hide. */
  noOverride: boolean;
  /** Locked because adult content is off (the Pod's website turns it on). */
  adultLocked: boolean;
};

export type ModerationView = {
  /** The label that puts the post behind a cover (Hide in a list or a cover-blurring label), if any. */
  cover: LabelView | null;
  /** The label that blurs the post's media, if any (shown under an opened cover too). */
  media: LabelView | null;
  /** Informational labels: a chip each. */
  chips: ModerationReason[];
  /** Every label cause, strongest first: what the Why sheet lists. */
  labels: ModerationReason[];
  /** A warn or blur keyword filter Memory matched (Paper's own matcher may have matched it already). */
  keyword: { action: "warn" | "blur"; title: string | null } | null;
  labelsUnavailable: boolean;
};

const NONE: ModerationView = { cover: null, media: null, chips: [], labels: [], keyword: null, labelsUnavailable: false };

function viewOf(reason: ModerationReason, decision: NonNullable<ContentSafetyFields["moderation"]>): LabelView {
  const adultLocked = decision.adultLocked === true && reason.adultOnly === true;
  return { reason, adultLocked, noOverride: decision.noOverride === true && (adultLocked || reason.label === "!hide") };
}

export function moderationView(post: ContentSafetyFields): ModerationView {
  const decision = post.moderation;
  if (!decision || decision.reasons.length === 0) return NONE;
  const labels = decision.reasons.filter((reason) => LABEL_KINDS.has(reason.kind));
  const coverReason = labels.find((reason) => reason.action === "cover" || reason.action === "hide");
  const mediaReason = labels.find((reason) => reason.action === "blur-media");
  const keywordReason = decision.reasons.find((reason) => reason.kind === "keyword-filter");
  return {
    cover: coverReason ? viewOf(coverReason, decision) : null,
    media: mediaReason ? viewOf(mediaReason, decision) : null,
    chips: labels.filter((reason) => reason.action === "inform"),
    labels,
    keyword: keywordReason ? { action: keywordReason.action === "blur-media" ? "blur" : "warn", title: keywordReason.title ?? null } : null,
    labelsUnavailable: decision.labelsUnavailable === true,
  };
}

/** The author's picture is blurred when a label on their account blurs media. */
export function blursAuthor(post: ContentSafetyFields) {
  const action = post.authorModeration?.action;
  return action === "blur-media" || action === "cover" || action === "hide";
}

/** A run of text; `index` numbers the spoilers (null for plain text). */
export type SpoilerRun = { text: string; index: number | null };

/** Text with ||inline spoilers|| (Discord's and Paper's composer marking), as runs; none when nothing is marked. */
export function spoilerRuns(text: string): SpoilerRun[] | null {
  if (!text.includes("||")) return null;
  const runs: SpoilerRun[] = [];
  const pattern = /\|\|([^|\n][^\n]*?)\|\|/g;
  let last = 0;
  let count = 0;
  for (const match of text.matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > last) runs.push({ text: text.slice(last, index), index: null });
    runs.push({ text: match[1], index: count++ });
    last = index + match[0].length;
  }
  if (count === 0) return null;
  if (last < text.length) runs.push({ text: text.slice(last), index: null });
  return runs;
}

/**
 * Sanitized post HTML with each ||spoiler|| inside one text node wrapped in a span Paper toggles. Only text nodes
 * are touched, through the DOM, so attributes and markup stay as the sanitizer left them. Null when none is marked.
 */
export function spoilerHtml(html: string, open: ReadonlySet<number>): { html: string; count: number } | null {
  if (!html.includes("||") || typeof document === "undefined") return null;
  const template = document.createElement("template");
  template.innerHTML = html;
  const walker = document.createTreeWalker(template.content, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if ((node.nodeValue ?? "").includes("||")) nodes.push(node as Text);
  }
  let count = 0;
  for (const node of nodes) {
    const runs = spoilerRuns(node.nodeValue ?? "");
    if (!runs) continue;
    const parts = document.createDocumentFragment();
    for (const run of runs) {
      if (run.index === null) {
        parts.append(document.createTextNode(run.text));
        continue;
      }
      const index = count++;
      const shown = open.has(index);
      const span = document.createElement("span");
      span.className = shown ? "paper-spoiler paper-spoiler-open" : "paper-spoiler";
      span.dataset.spoiler = String(index);
      span.setAttribute("role", "button");
      span.setAttribute("tabindex", "0");
      span.setAttribute("aria-label", shown ? "Hide spoiler" : "Show spoiler");
      span.textContent = run.text;
      parts.append(span);
    }
    node.replaceWith(parts);
  }
  return count > 0 ? { html: template.innerHTML, count } : null;
}
