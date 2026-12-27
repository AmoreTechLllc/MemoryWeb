import type { Post, Reply } from "./api/types";
import type { LabelView } from "./moderationView";

/**
 * The one cover a post's media sits behind (design: Content Warnings Compare 2s/2t), whatever the media is: the
 * author's content warning, media the author marked sensitive, a label that blurs media and a blur keyword filter
 * all share it, so one tap opens everything that may be opened.
 */

export type CoveredKind = "photo" | "carousel" | "files" | "gif" | "video" | "audio" | "link";

type WithMedia = Partial<Pick<Post, "kind" | "images" | "audio" | "video" | "slides" | "audioEmbed" | "linkCard" | "duration">> & Partial<Pick<Reply, "mediaKind">>;

/** The media the cover stands in for: pictures and video first, then audio, then a link's preview. */
export function coveredKind(post: WithMedia): CoveredKind | null {
  if (post.slides) return "files";
  const images = post.images?.length ?? 0;
  if (images > 0) {
    const kind = post.mediaKind ?? post.kind;
    if (kind === "gif" || kind === "video") return kind;
    return images > 1 ? "carousel" : "photo";
  }
  if (post.video) return post.video.loop ? "gif" : "video";
  if (post.audio || post.audioEmbed) return "audio";
  return post.linkCard ? "link" : null;
}

/** What is behind the cover, for its corner tag; a single photo needs none. */
export function mediaTag(kind: CoveredKind, post: WithMedia): string | null {
  if (kind === "carousel") return `${post.images?.length ?? 0} photos`;
  if (kind === "files") return `${post.slides?.length ?? 0} files`;
  if (kind === "gif") return "GIF";
  if (kind === "video") return post.duration ? `Video · ${post.duration}` : "Video";
  if (kind === "audio") return post.audioEmbed?.duration ? `Audio · ${post.audioEmbed.duration}` : "Audio";
  return kind === "link" ? "Link" : null;
}

/** "This photo may show", in words that fit the media. */
const MAY: Record<CoveredKind, string> = {
  photo: "This photo may show",
  carousel: "These photos may show",
  files: "These files may show",
  gif: "This GIF may show",
  video: "This video may show",
  audio: "This audio may contain",
  link: "This link may contain",
};
const MARKED: Record<CoveredKind, string> = {
  photo: "The author marked this photo as sensitive.",
  carousel: "The author marked these photos as sensitive.",
  files: "The author marked these files as sensitive.",
  gif: "The author marked this GIF as sensitive.",
  video: "The author marked this video as sensitive.",
  audio: "The author marked this audio as sensitive.",
  link: "The author marked this link as sensitive.",
};
const NOUN: Record<CoveredKind, string> = { photo: "photo", carousel: "photos", files: "files", gif: "GIF", video: "video", audio: "audio", link: "link" };

/** Everything still hiding something on the post; what is already open is left out. */
export type CoverCauses = {
  cw?: string;
  cwKind?: string;
  cwSubject?: string;
  sensitive?: boolean;
  sensitiveReason?: string;
  label?: { view: LabelView; name: string; description: string; by: string } | null;
  keyword?: string | null;
};

export type CoverTone = "spoiler" | "warning" | "sensitive" | "filter";

export type WarningCover = {
  tone: CoverTone;
  icon: "warning-diamond" | "warning" | "eye-slash" | "lock";
  chip: string;
  lead: string;
  /** The coloured line under the lead: what it is about. */
  subject: string | null;
  /** Who applied the label, when one is part of it. */
  by: string | null;
  locked: boolean;
  /** Locked because adult content is off. */
  adultLocked: boolean;
  /** For screen readers: what a tap does. */
  action: string;
};

const capital = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

/** An author's own "Spoilers: …" line is a spoiler, though neither network marks one apart from other warnings. */
export function isSpoilerWarning(cw: string | undefined, cwKind: string | undefined) {
  return cwKind === "spoiler" || /^[\s[(]*spoilers?\b/i.test(cw ?? "");
}

/** The cover's words, or null when nothing hides the media. `locked`: a tap can open none of it. */
export function warningCover(kind: CoveredKind, causes: CoverCauses, locked = false): WarningCover | null {
  const { cw, sensitive, label, keyword } = causes;
  if (!cw && !sensitive && !label && !keyword) return null;
  // A reason is a word or two ("injury"); a whole sentence (an older answer's message) is its own line instead.
  const given = sensitive ? causes.sensitiveReason?.trim() : undefined;
  const sentence = given && (given.length > 40 || /[.:!?]/.test(given)) ? given : undefined;
  const reason = given && !sentence ? capital(given) : undefined;
  const adultLocked = locked && label?.view.adultLocked === true;
  const by = label ? `Labeled by ${label.by}` : null;
  const shared = { by, locked, adultLocked };
  const show = `Show ${NOUN[kind]}`;

  if (cw) {
    const spoiler = isSpoilerWarning(cw, causes.cwKind);
    const about = reason ?? label?.name ?? (sensitive ? "Sensitive" : undefined);
    const chip = spoiler ? "Spoiler" : "Content warning";
    // The label or reason stays named even when the author's own subject takes the coloured line.
    const subject = causes.cwSubject ?? (spoiler ? about : label?.description) ?? null;
    return {
      ...shared,
      tone: spoiler ? "spoiler" : "warning",
      icon: locked ? "lock" : spoiler ? "warning-diamond" : "warning",
      chip: about && !(spoiler && subject === about) ? `${chip} · ${about}` : chip,
      lead: cw,
      subject,
      action: `Show post. ${chip}: ${cw}`,
    };
  }
  // A label says more than a bare "sensitive" does.
  if (label && !reason) {
    return {
      ...shared,
      tone: "warning",
      icon: locked ? "lock" : "warning",
      chip: label.name,
      lead: label.description || `${MAY[kind]}`,
      subject: label.description ? null : label.name,
      action: `${show}. ${label.name}`,
    };
  }
  if (sensitive) {
    return {
      ...shared,
      tone: "sensitive",
      icon: locked ? "lock" : "warning",
      chip: label ? `Sensitive · ${label.name}` : "Sensitive",
      lead: reason ? MAY[kind] : sentence ?? MARKED[kind],
      subject: reason ?? null,
      action: `${show}. Sensitive${reason ? `: ${reason}` : ""}`,
    };
  }
  return {
    ...shared,
    tone: "filter",
    icon: locked ? "lock" : "eye-slash",
    chip: "Keyword filter",
    lead: "Hidden by your keyword filter",
    subject: keyword ?? null,
    action: `${show}. Hidden by your keyword filter`,
  };
}
