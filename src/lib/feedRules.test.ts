import { expect, it } from "vitest";
import { addEntries, ENTRIES_MAX, entryKey, suggestedDescription, suggestedName, textLength, typedParts, withoutEntry, type FeedEntry, type FeedRules } from "./feedRules";

const word = (value: string): FeedEntry => ({ type: "word", value });
const theo: FeedEntry = { type: "account", value: "did:plc:theo", handle: "theo.example" };
const none: FeedRules = { include: [], exclude: [] };
const label = (entry: FeedEntry) => (entry.type === "word" ? entry.value : "Theo");

it("cuts what was typed or pasted into words, without their #, and accounts", () => {
  expect(typedParts("NieR, #Persona;Final  Fantasy\n ##jrpg ,, !!, @theo.example, @ines@pages.example")).toEqual({ words: ["NieR", "Persona", "Final Fantasy", "jrpg"], handles: ["theo.example", "ines@pages.example"] });
  expect(typedParts("ニーア、ペルソナ").words).toEqual(["ニーア", "ペルソナ"]);
  expect(typedParts(" , # ")).toEqual({ words: [], handles: [] });
});

it("has one entry for a word and its hashtag, on one side only", () => {
  const first = addEntries(none, "include", ["NieR", "Final Fantasy"].map(word));
  expect(first.rules.include).toEqual([word("Final Fantasy"), word("NieR")]);
  const again = addEntries(first.rules, "include", [word("finalfantasy"), word("nier"), word("Persona")]);
  expect([again.added, again.had]).toEqual([[word("Persona")], [word("Final Fantasy"), word("NieR")]]);
  const out = addEntries(again.rules, "exclude", [word("nier"), theo]);
  expect(out.rules).toEqual({ include: [word("Persona"), word("Final Fantasy")], exclude: [theo, word("nier")] });
  expect(withoutEntry(out.rules, "exclude", theo).exclude).toEqual([word("nier")]);
  // As the Pod has it: two hashtags of their own.
  expect(entryKey(word("foo_bar"))).not.toBe(entryKey(word("foobar")));
  expect(entryKey(word("paral·lel"))).not.toBe(entryKey(word("parallel")));
  expect(entryKey(word("Baldur's Gate 3"))).toBe(entryKey(word("BaldursGate3")));
});

it("stops at the Pod's limit and says what didn't fit", () => {
  const many = Array.from({ length: ENTRIES_MAX + 2 }, (_, index) => word(`w${index}`));
  const { rules, noRoom } = addEntries(none, "include", many);
  expect([rules.include.length, noRoom]).toEqual([ENTRIES_MAX, many.slice(ENTRIES_MAX)]);
});

it("suggests a name that fits and a description of what is in it", () => {
  expect(suggestedName(["Persona", "Final Fantasy", "NieR"])).toBe("NieR and Final Fantasy");
  expect(suggestedName(["Something else entirely", "Final Fantasy"])).toBe("Final Fantasy");
  expect(textLength(suggestedName(["A very long name that cannot fit at all"]))).toBeLessThanOrEqual(24);
  expect(suggestedDescription({ include: [theo, word("Final Fantasy"), word("NieR")], exclude: [word("for sale"), word("giveaway")] }, label))
    .toBe("Posts about NieR and Final Fantasy. Also posts by Theo. Keeps out giveaway and for sale.");
  expect(suggestedDescription({ include: [theo], exclude: [] }, label)).toBe("Posts by Theo.");
});
