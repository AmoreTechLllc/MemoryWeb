/**
 * An address as a CSS background image. Escapes the address already has (%20) stay as they are, and nothing in it can
 * end the url(). Undefined when it isn't a web address or a path in Paper.
 */
export function cssImage(src: string | null | undefined): string | undefined {
  if (!src) return undefined;
  try {
    const url = new URL(src, window.location.origin);
    if (!["https:", "http:", "blob:"].includes(url.protocol)) return undefined;
    return `url("${url.href.replace(/["\\\n\r]/g, encodeURIComponent)}")`;
  } catch {
    return undefined;
  }
}
