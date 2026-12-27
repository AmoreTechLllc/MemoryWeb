// @vitest-environment jsdom
import { expect, it } from "vitest";
import { foldedMentions } from "./foldMentions";

const known = new Set(["@ada@x.example", "@bo@y.example", "https://key.example/users/9f"]);
const ada = '<a href="https://x.example/@ada">@ada</a>';
const bo = '<span><a href="https://y.example/users/bo">@<span>bo</span></a></span>';

it("takes the known names off the start, with the spaces and breaks between them", () => {
  expect(foldedMentions(`<p>${ada} ${bo} hello ${ada}</p>`, known)).toBe(`<p>hello ${ada}</p>`);
  expect(foldedMentions(`<p>${ada}${bo}<br>hello</p>`, known)).toBe("<p>hello</p>");
  expect(foldedMentions(`<p>${ada}</p><p>${bo} hello</p>`, known)).toBe("<p>hello</p>");
  expect(foldedMentions(`${ada} hello`, known)).toBe("hello");
  expect(foldedMentions('<p><a href="https://key.example/users/9f">@cy@key.example</a> hello</p>', known)).toBe("<p>hello</p>");
});

it("leaves a name that is part of the sentence, that nobody carried over, or that is all there is", () => {
  for (const html of [
    `<p>${ada}, hello</p>`, `<p>${ada}'s idea</p>`, `<p>hello ${ada}</p>`, `<p>${ada} ${bo}</p>`,
    '<p><a href="https://x.example/@eve">@eve</a> hello</p>', '<p><a href="https://evil.example/@ada">@ada</a> hello</p>',
    '<p><a href="https://x.example/@ada">read this</a> hello</p>', "<p>@ada hello</p>",
  ]) expect(foldedMentions(html, known)).toBe(html);
});

it("keeps markup inert: what the sanitizer left as text stays text", () => {
  expect(foldedMentions(`<p>${ada} &lt;img src=x onerror=alert(1)&gt;</p>`, known)).toBe("<p>&lt;img src=x onerror=alert(1)&gt;</p>");
});
