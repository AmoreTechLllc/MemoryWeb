// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import type { Post, Reply } from "./api/types";
import { placeReplies, threadRows } from "./threadOrder";

/** "b<a@3" is b, answering a, written at minute 3. */
const reply = (said: string): Reply => {
  const [, id, parentUri, minute] = /^(\w+)<(\w+)@(\d+)$/.exec(said)!;
  return { id, parentUri, who: id!, handle: `@${id}@x.example`, when: "", text: "", post: { author: { id: `https://x.example/users/${id}` }, live: { createdAt: new Date(Date.UTC(2026, 0, 1, 0, Number(minute))).toISOString() } } as Post };
};
const order = (replies: string, shown: string[] = [], others?: "before" | "after") =>
  placeReplies(replies.split(" ").map(reply), shown.map((id) => ({ id }) as Reply), others).map(({ id }) => id).join(" ");
const post = { id: "root", author: { name: "Dani", handle: "@dani@online.example", id: "https://online.example/users/dani" }, text: "", live: {} } as Post;

describe("placeReplies", () => {
  it("puts answers under what they answer, oldest first, and the branch with the latest answer on top", () => {
    expect(order("z<root@9 d<a@8 c<b@7 e<a@6 b<a@5 q<root@4 a<root@1")).toBe("z a b c e d q");
    expect(order("q<root@4 late<a@9 a<root@1")).toBe("a late q");
  });

  it("keeps the branches on the page in their order, whatever joins them", () => {
    expect(order("a<root@1 b<root@2 new<a@9 top<root@10", ["b", "a"], "before")).toBe("top b a new");
    expect(order("a<root@3 b<root@4 old<a@2 older<root@1", ["b", "a"])).toBe("b a old older");
  });

  it("keeps an answer whose reply isn't there, and every reply of a circle once", () => {
    expect(order("b<gone@3 a<root@2")).toBe("b a");
    expect(order("x<y@1 y<x@2 z<y@3").split(" ").sort()).toEqual(["x", "y", "z"]);
    expect(order("x<x@1")).toBe("x");
  });
});

describe("threadRows", () => {
  const rows = (replies: Reply[]) => threadRows(replies, post);

  it("says which reply each one answers, and indents those that follow their branch", () => {
    const list = ["a<root@1", "b<a@2", "c<b@3", "lost<gone@4", "late<a@5"].map(reply);
    expect(rows(list).map(({ reply: { id }, nested, answers }) => [id, nested, answers === undefined || answers === "missing" ? answers : answers.id])).toEqual([
      ["a", false, undefined], ["b", true, "a"], ["c", true, "b"], ["lost", false, "missing"],
      // Put below for now, away from its branch: it still says whom it answers.
      ["late", false, "a"],
    ]);
  });

  it("leaves out the names Mastodon carries over, and keeps one the author brought in", () => {
    const at = (name: string, host = "x.example") => `<span><a href="https://${host}/@${name}">@<span>${name}</span></a></span>`;
    const said = (one: string, html: string): Reply => ({ ...reply(one), html });
    const dani = at("dani", "online.example");
    const list = [said("a<root@1", `<p>${dani} yes</p>`), said("b<a@2", `<p>${at("a")} ${dani}</p><p>no</p>`), said("c<b@3", `<p>${at("b")} ${at("a")} ${at("new")} ${dani} look</p>`), said("d<gone@4", `<p>${at("gone")} ${dani} hm</p>`)];
    const shown = rows(list).map(({ html }) => html);
    expect(shown.slice(0, 2)).toEqual(["<p>yes</p>", "<p>no</p>"]);
    expect(shown[2]!.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim()).toBe("@new look");
    // What it answers isn't on the page, so that name still says who it is to.
    expect(shown[3]!.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim()).toBe("@gone hm");
    // The reply itself, which filters and the reply's own page read, is as it was.
    expect(list[0]!.html).toContain("dani");
  });
});
