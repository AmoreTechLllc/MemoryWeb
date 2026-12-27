import { expect, it } from "vitest";
import { coverageFrom } from "./api/explore";
import { sitesLine } from "./coverage";

const page = (host: string) => ({ url: `https://${host}/a`, title: "Quake", description: null, image: null, people: 3 });

it("names the first site that covers a story, and counts the others", () => {
  expect(sitesLine([page("www.bbc.com")])).toBe("bbc.com");
  expect(sitesLine([page("bbc.com"), page("lemonde.fr")])).toBe("bbc.com and 1 more");
  expect(sitesLine(["a.example", "b.example", "c.example", "d.example"].map(page))).toBe("a.example and 3 more");
});

it("keeps only pages that can be opened, from any answer", () => {
  expect(coverageFrom([page("bbc.com"), { ...page("x.example"), url: "javascript:alert(1)" }, { ...page("y.example"), title: "" }, null])).toEqual([page("bbc.com")]);
  expect(coverageFrom(undefined)).toEqual([]);
});
