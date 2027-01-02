import { expect, it } from "vitest";
import { inOrder, scores, tasteFrom, withNewer, type KnownChoice, type Orderable } from "./forYouOrder";

const NOW = Date.parse("2027-01-01T12:00:00Z");
const ago = (days: number) => new Date(NOW - days * 86_400_000).toISOString();
/** A meaning mostly in one direction: two of one direction are close, two of different ones aren't. */
const meaning = (direction: number, wobble = 0) => {
  const bytes = new Int8Array(256);
  bytes[direction] = 120;
  bytes[200 + wobble] = 30;
  return btoa(String.fromCharCode(...new Uint8Array(bytes.buffer)));
};
const post = (id: string, at: number, direction: number, more: Partial<Orderable> & { about?: string[] } = {}): Orderable => ({ id, at, author: `did:plc:${id}`, taste: { numbers: meaning(direction, at % 20), about: more.about ?? [] }, ...more });
const choice = (event: "more" | "less", direction: number, more: Partial<KnownChoice> = {}): KnownChoice => ({ post: `marked-${event}-${direction}-${more.at ?? ""}`, event, reason: null, at: ago(0), author: "did:plc:maker", numbers: meaning(direction, 19), about: [], ...more });
const ids = (posts: Orderable[]) => posts.map(({ id }) => id).join(" ");
/** Thirty posts, newest first, every third about one thing, every third about another. */
const feed = Array.from({ length: 30 }, (_, i) => post(`${"abc"[i % 3]}${i}`, 100 - i, i % 3));
const places = (posts: Orderable[], kind: string) => posts.flatMap(({ id }, place) => (id.startsWith(kind) ? [place] : [])).reduce((sum, place, _, all) => sum + place / all.length, 0);

it("is newest first while nothing was said", () => {
  expect(tasteFrom([], [], 90, NOW)).toBeNull();
  expect(ids(inOrder([...feed].reverse(), null, [], NOW))).toBe(ids(feed));
});

it("moves posts like those marked up and down, and loses none", () => {
  const taste = tasteFrom([choice("more", 0), choice("more", 0, { at: ago(1) }), choice("less", 1), choice("less", 1, { at: ago(2) })], [], 90, NOW)!;
  const ordered = inOrder(feed, taste, [], NOW);
  expect(new Set(ordered)).toEqual(new Set(feed));
  expect(places(ordered, "a")).toBeLessThan(places(ordered, "c") - 3);
  expect(places(ordered, "b")).toBeGreaterThan(places(ordered, "c") + 3);
});

it("takes one choice as a nudge, and a faded one as less than that", () => {
  const moved = (choices: KnownChoice[]) => { const taste = tasteFrom(choices, [], 90, NOW); return taste ? scores(feed, taste, NOW)[0] : 0; };
  const one = moved([choice("more", 0)]);
  const five = moved(Array.from({ length: 5 }, (_, i) => choice("more", 0, { at: ago(i / 10) })));
  expect(one).toBeGreaterThan(0);
  expect(five).toBeGreaterThan(one * 1.5);
  expect(moved([choice("more", 0, { at: ago(80) })])).toBeLessThan(one / 2);
  expect(moved([choice("more", 0, { at: ago(91) })])).toBe(0);
});

it("keeps to what the reader said it was about", () => {
  const by = (reason: KnownChoice["reason"]) => {
    const taste = tasteFrom([choice("less", 0, { reason, author: "did:plc:x", about: ["Q1"] })], [], 90, NOW);
    return taste ? scores([post("same", 2, 0, { about: ["Q1"] }), post("author", 1, 1, { author: "did:plc:x" }), post("other", 0, 2)], taste, NOW).map((score) => Math.sign(Math.round(score * 100))) : null;
  };
  expect(by("topic")![0]).toBe(-1);
  expect(by("topic")![1]).toBeGreaterThanOrEqual(0);
  expect(by("person")).toEqual([0, -1, 0]);
  expect(by("post")).toBeNull();
});

it("learns what posts are about, and starts from the interests picked at sign-up", () => {
  const plain = [post("a", 2, 0, { taste: { numbers: null, about: ["Q5"] } }), post("b", 1, 0, { taste: { numbers: null, about: ["interest:cycling"] } }), post("c", 0, 0, { taste: null })];
  const [known, picked, none] = scores(plain, tasteFrom([choice("more", 0, { about: ["Q5"] })], ["cycling"], 90, NOW)!, NOW);
  expect(known).toBeGreaterThan(picked);
  expect(picked).toBeGreaterThan(0);
  expect(none).toBe(0);
});

it("has at most two in a row by one person or about one subject, as far as there are others", () => {
  const taste = tasteFrom([choice("more", 0)], [], 90, NOW);
  const one = Array.from({ length: 4 }, (_, i) => post(`x${i}`, 50 - i, 0, { author: "did:plc:x" }));
  const others = Array.from({ length: 2 }, (_, i) => post(`y${i}`, 10 - i, 1));
  expect(ids(inOrder([...one, ...others], taste, [], NOW))).toBe("x0 x1 y0 x2 x3 y1");
  expect(ids(inOrder(one, taste, [], NOW))).toBe("x0 x1 x2 x3");
  expect(ids(inOrder([...one.slice(2), ...others], taste, one.slice(0, 2), NOW)).startsWith("y0")).toBe(true);
  const sports = Array.from({ length: 3 }, (_, i) => post(`s${i}`, 50 - i, 0, { about: ["category:sports"] }));
  expect(ids(inOrder([...sports, ...others], taste, [], NOW))).toBe("s0 s1 y0 s2 y1");
});

it("puts newer posts on top of a list being read, and unwanted ones further down, without moving the rest", () => {
  const taste = tasteFrom(Array.from({ length: 6 }, (_, i) => choice("less", 1, { at: ago(i / 10) })), [], 90, NOW);
  const grown = withNewer(feed, [post("new1", 202, 0), post("new2", 201, 1), feed[0]], taste, NOW);
  expect(grown[0].id).toBe("new1");
  expect(grown.findIndex(({ id }) => id === "new2")).toBeGreaterThan(5);
  expect(grown.filter(({ id }) => !id.startsWith("new"))).toEqual(feed);
  expect(ids(withNewer([], [post("n1", 1, 0), post("n2", 2, 0)], null, NOW))).toBe("n2 n1");
});

it("doesn't bring one from far down to break up a long run", () => {
  const taste = tasteFrom([], ["cycling"], 90, NOW);
  const run = Array.from({ length: 59 }, (_, i) => post(`x${i}`, 100 - i, 0, { author: "did:plc:x", place: i }));
  const order = inOrder([...run, post("y", 1, 1, { place: 59 })], taste, [], NOW).map(({ id }) => id);
  expect(order.indexOf("y")).toBeGreaterThanOrEqual(39);
  expect(order.indexOf("y")).toBeLessThan(59);
});

it("has at most two newer ones in a row by one person or about one thing too, as far as there are others", () => {
  const taste = tasteFrom([], ["cycling"], 90, NOW);
  const rows = Array.from({ length: 6 }, (_, i) => post(`r${i}`, 50 - i, 1));
  const alike = (count: number, more: object) => Array.from({ length: count }, (_, i) => post(`n${i}`, 200 - i, 0, more));
  for (const more of [{ author: "did:plc:n" }, { about: ["interest:cycling"] }]) {
    expect(ids(withNewer(rows, alike(4, more), taste, NOW))).toBe("n0 n1 r0 n2 n3 r1 r2 r3 r4 r5");
    // With nothing else to put between, they are on top as ever; and newest first is left alone.
    const same = rows.map((row) => ({ ...row, author: "did:plc:n", taste: { numbers: null, about: ["interest:cycling"] } }));
    expect(ids(withNewer(same, alike(3, more), taste, NOW)).startsWith("n0 n1 n2 r0")).toBe(true);
    expect(ids(withNewer(rows, alike(4, more), null, NOW))).toBe("n0 n1 n2 n3 r0 r1 r2 r3 r4 r5");
  }
  // One that would make three with two already listed goes past them.
  const two = [post("r0", 50, 1, { author: "did:plc:n" }), post("r1", 49, 1, { author: "did:plc:n" }), ...rows.slice(2)];
  expect(ids(withNewer(two, alike(1, { author: "did:plc:n" }), taste, NOW))).toBe("r0 r1 r2 n0 r3 r4 r5");
});

it("does without numbers that aren't numbers", () => {
  const taste = tasteFrom([choice("more", 0), choice("more", 1, { numbers: "???" }), choice("more", 2, { numbers: "AAAA", at: "yesterday" })], [], 90, NOW)!;
  expect(taste.more).toHaveLength(1);
  expect(scores([post("a", 1, 0, { taste: { numbers: btoa("short"), about: [] } })], taste, NOW)).toEqual([0]);
});

it("brings posts with a hashtag the reader follows or shows on their profile a little sooner", () => {
  const taste = tasteFrom([], [], 90, undefined, ["Q1215884", "#gardening"])!;
  const rows = Array.from({ length: 6 }, (_, i) => ({ id: `${i}`, at: -i, author: `by${i}`, taste: { numbers: null, about: i === 4 ? ["#gardening"] : [] } }));
  expect(inOrder(rows, taste).map(({ id }) => id).indexOf("4")).toBeLessThan(4);
});
