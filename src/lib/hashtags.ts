/**
 * The hashtag a text could mean, as Memory keeps tags: letters, their marks, digits and _, with the dots a tag may have inside. What a
 * tag can't hold is left out ("Spider-Man", "AT&T", "St. Louis"). Null when it can't be one, and for an address (@name, name.example).
 */
export function asTag(text: string): string | null {
  if (/[@＠]|\S\.\S|:\/\//.test(text)) return null;
  const tag = text.replace(/[^\p{L}\p{M}\p{N}_\u00B7\u30FB\u200C]+/gu, "").toLocaleLowerCase();
  return /^[\p{L}\p{N}_][\p{L}\p{M}\p{N}_\u00B7\u30FB\u200C]{0,62}[\p{L}\p{M}\p{N}_]$/u.test(tag) ? tag : null;
}
