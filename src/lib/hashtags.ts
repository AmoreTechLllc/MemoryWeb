/** The hashtag a text could mean, with or without its #, spaces, hyphens or apostrophes, as Memory keeps tags: letters, their marks, digits and _, with the dots a tag may have inside. Null when it can't be one. */
export function asTag(text: string): string | null {
  const tag = text.trim().replace(/^[#＃]/, "").replace(/[\s'’‘&,:!?"“”\-‐‑–]+/g, "").toLocaleLowerCase();
  return /^[\p{L}\p{N}_][\p{L}\p{M}\p{N}_\u00B7\u30FB\u200C]{0,62}[\p{L}\p{M}\p{N}_]$/u.test(tag) ? tag : null;
}
