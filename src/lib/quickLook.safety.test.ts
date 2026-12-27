// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { linkIcon } from "./api/profileLinks";
import { lookAt, lookData, type Look } from "./quickLook";
import { sanitizePostHtml } from "./sanitizeHtml";

const post: Look = { kind: "post", uri: "https://a.example/1" };

/** A post with this HTML from another server, as the feed shows it. */
function show(html: string): HTMLElement {
  const card = document.body.appendChild(document.createElement("article"));
  card.dataset.look = lookData(post);
  card.innerHTML = `<div class="post-html">${sanitizePostHtml(html)}</div>`;
  return card;
}
const heldLink = (html: string) => lookAt(show(html).querySelector("a"));

afterEach(() => document.body.replaceChildren());

describe("a quick look at what other servers send", () => {
  it("doesn't let a post say what holding it opens", () => {
    const fake = lookData({ kind: "person", id: "@mallory@evil.example" }).replaceAll('"', "&quot;");
    const card = show(`<p data-look="${fake}" data-quick-look="1">Words <a href="https://b.example/" data-look="${fake}" data-mention="@mallory@evil.example">here</a></p>`);
    expect(card.querySelector("[data-look], [data-mention], [data-quick-look]")).toBeNull();
    expect(lookAt(card.querySelector("p"))).toEqual(post);
    expect(lookAt(card.querySelector("a"))).toEqual({ kind: "link", url: "https://b.example/" });
  });

  it("opens web addresses only; the rest are words of the post", () => {
    for (const href of ["javascript:alert(1)", "JaVaScRiPt:alert(1)", "java&#10;script:alert(1)", "data:text/html,<script>alert(1)</script>", "vbscript:x", "file:///etc/passwd", "//evil.example", "/settings/", "mailto:a@b.example", "https://%"]) {
      expect(heldLink(`<a href="${href}">read</a>`), href).toEqual(post);
    }
  });

  it("refuses a card or profile link whose address isn't a web address", () => {
    const link = document.body.appendChild(document.createElement("a"));
    link.dataset.look = lookData({ kind: "link", url: "javascript:alert(1)" });
    expect(lookAt(link)).toBeNull();
    link.dataset.look = lookData({ kind: "link", url: "https://b.example/" });
    expect(lookAt(link)).toEqual({ kind: "link", url: "https://b.example/" });
    expect(linkIcon({ title: "x", url: "https://b.example/", iconUrl: "data:image/svg+xml,<svg/>", support: false })).toBeNull();
  });

  it("goes by where a link leads, not by what its words claim", () => {
    expect(heldLink('<a href="https://evil.example/login">https://bank.example</a>')).toEqual({ kind: "link", url: "https://evil.example/login" });
  });
});
