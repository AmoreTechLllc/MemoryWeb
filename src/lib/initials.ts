/**
 * Up to two initials for an account without a picture. Counts letters and digits only, by code point, so an emoji
 * in a display name is never cut in half; a name with neither gives its first whole character.
 */
export function initialsOf(name: string): string {
  const letters = name
    .split(/\s+/)
    .flatMap((word) => word.match(/[\p{L}\p{N}]/u)?.[0] ?? [])
    .slice(0, 2)
    .join("");
  if (letters) return letters.toUpperCase();
  const [first] = new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(name.trim());
  return first?.segment ?? "?";
}
