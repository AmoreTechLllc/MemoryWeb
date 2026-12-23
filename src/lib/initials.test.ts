import { expect, test } from "vitest";
import { initialsOf } from "./initials";

test.each([
  ["Kat Feld", "KF"],
  ["someone.bsky.social", "S"],
  ["🌈 Zoë Example", "ZE"],
  ["  Mike   O’Neal ", "MO"],
  ["🌈✨", "🌈"],
  ["山田 太郎", "山太"],
  ["", "?"],
])("%j gives %j", (name, initials) => {
  expect(initialsOf(name)).toBe(initials);
});
