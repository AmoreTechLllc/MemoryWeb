import { expect, it } from "vitest";
import { outgoingText } from "./postText";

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
