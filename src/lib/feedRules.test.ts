import { expect, it } from "vitest";
import { addEntries, ENTRIES_MAX, entryKey, meaningLabel, putBack, suggestedDescription, suggestedName, textLength, typedParts, withoutEntry, type FeedEntry, type FeedRules, SOURCES_MAX } from "./feedRules";

const word = (value: string): FeedEntry => ({ type: "word", value });
const theo: FeedEntry = { type: "account", value: "did:plc:theo", handle: "theo.example" };
const none: FeedRules = { include: [], exclude: [], together: false, order: "newest" };
const list = (key: string): FeedEntry => ({ type: "list", value: `at://did:plc:maker/app.bsky.graph.list/${key}`, name: `List ${key}` });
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
  expect(out.rules).toEqual({ include: [word("Persona"), word("Final Fantasy")], exclude: [theo, word("nier")], together: false, order: "newest" });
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
  expect(suggestedDescription({ include: [theo, word("Final Fantasy"), word("NieR")], exclude: [word("for sale"), word("giveaway")], together: false, order: "newest" }, label))
    .toBe("Posts about NieR and Final Fantasy. Also posts by Theo. Keeps out giveaway and for sale.");
  expect(suggestedDescription({ include: [theo], exclude: [], together: false, order: "newest" }, label)).toBe("Posts by Theo.");
});

it("puts back what was removed, off the other side", () => {
  const rules: FeedRules = { include: [word("Persona")], exclude: [word("NieR")], together: false, order: "newest" };
  expect(putBack(rules, "include", word("NieR"), 0)).toEqual({ ...rules, include: [word("NieR"), word("Persona")], exclude: [] });
  expect(putBack(rules, "include", word("persona"), 0)).toBe(rules);
});

it("takes in lists and packs up to their own limit, and never keeps them out", () => {
  const many = Array.from({ length: SOURCES_MAX + 1 }, (_, index) => list(String(index)));
  const { rules, noRoom } = addEntries({ ...none, include: [word("NieR")] }, "include", many);
  expect([rules.include.length, noRoom]).toEqual([SOURCES_MAX + 1, [many.at(-1)!]]);
  expect(addEntries(none, "exclude", [list("a")]).noRoom).toEqual([list("a")]);
  const named = (entry: FeedEntry) => (entry.type === "list" ? entry.name! : label(entry));
  const both: FeedRules = { include: [list("a"), word("NieR")], exclude: [], together: true, order: "newest" };
  expect(suggestedDescription(both, named)).toBe("Posts about NieR by List a.");
  expect(suggestedDescription({ ...both, together: false, order: "newest" }, named)).toBe("Posts about NieR. Also posts by List a.");
  const games: FeedEntry = { type: "community", value: "https://b.example/c/games", name: "Games" };
  const called = (entry: FeedEntry) => (entry.type === "community" ? entry.name! : named(entry));
  expect(suggestedDescription({ include: [games, ...both.include], exclude: [], together: false, order: "newest" }, called)).toBe("Posts about NieR. What people post to Games. Also posts by List a.");
  expect(suggestedDescription({ include: [games, word("NieR")], exclude: [], together: true, order: "newest" }, called)).toBe("Posts about NieR from Games.");
  // Without names there is nothing to have at once.
  expect(suggestedDescription({ ...both, include: [list("a")] }, named)).toBe("Posts by List a.");
});

it("says more than the name when a meaning is called what the word is", () => {
  expect(meaningLabel("Cloud", { name: "Cloud Strife", description: "protagonist of Final Fantasy VII" })).toBe("Cloud Strife");
  expect(meaningLabel("#mercury", { name: "Mercury", description: "first planet" })).toBe("Mercury (first planet)");
  expect(meaningLabel("Mercury", { name: "Mercury", description: null })).toBe("Mercury");
});
