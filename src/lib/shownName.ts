const CODES = /:[a-z0-9_]{2,}:/gi;
const ADDRESS = /(?:^@?|\/)did:[a-z0-9]+:/i;

/**
 * A person's name without the codes of their server's own emoji, such as ":progress:", which are pictures only there.
 * A name of nothing but codes stays, and so does the time in "Open 10:30:45".
 */
export function shownName(name: string): string {
  // An account's address stands in for a name that isn't known yet, and ":plc:" in it is no emoji.
  if (ADDRESS.test(name)) return name;
  const plain = name.replace(CODES, (code) => (/[a-z]/i.test(code) ? " " : code)).replace(/\s{2,}/g, " ").trim();
  return plain || name;
}
