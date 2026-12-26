import { expect, it } from "vitest";
import { incomingText, outgoingText } from "./postText";

it("puts hidden words between pipes, joined when typed in pieces, and keeps spaces outside", () => {
  expect(outgoingText("He dies at the end", [
    { start: 3, end: 5, mark: "Spoiler" }, { start: 5, end: 8, mark: "Spoiler" },
  ]).content).toBe("He ||dies|| at the end");
});

it("moves styled parts along with the pipes", () => {
  const { content, formats } = outgoingText("one two three", [
    { start: 4, end: 7, mark: "Spoiler" }, { start: 0, end: 3, mark: "B" }, { start: 8, end: 13, mark: "I" },
  ]);
  expect(content).toBe("one ||two|| three");
  expect(formats.map(({ start, end, style }) => [content.slice(start, end), style])).toEqual([["one", "bold"], ["three", "italic"]]);
});

it("sends plain text as it is", () => {
  expect(outgoingText("a || b", [{ start: 0, end: 1, mark: "Link" }])).toEqual({ content: "a || b", formats: [] });
});

it("sends a styled part typed letter by letter as one", () => {
  expect(outgoingText("abc", [0, 1, 2].map((start) => ({ start, end: start + 1, mark: "B" as const }))).formats).toEqual([{ start: 0, end: 3, style: "bold" }]);
});

it("brings a post back into the composer as it was sent", () => {
  for (const [text, ranges] of [
    ["He dies at the end", [{ start: 3, end: 7, mark: "Spoiler" }, { start: 0, end: 2, mark: "B" }, { start: 8, end: 18, mark: "I" }]],
    ["a|b c d", [{ start: 0, end: 3, mark: "Spoiler" }, { start: 6, end: 7, mark: "Spoiler" }, { start: 4, end: 5, mark: "U" }]],
    ["all of it", [{ start: 0, end: 9, mark: "Spoiler" }, { start: 0, end: 9, mark: "B" }]],
    ["nothing || special", []],
  ] as const) {
    const sent = outgoingText(text, [...ranges]);
    const back = incomingText(sent.content, sent.formats);
    expect(back.text).toBe(text);
    expect(outgoingText(back.text, back.ranges)).toEqual(sent);
  }
});
