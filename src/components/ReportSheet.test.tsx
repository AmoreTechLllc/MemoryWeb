// @vitest-environment jsdom
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const asked: { path: string; body: Record<string, unknown> }[] = [];
let answer: (path: string) => unknown = () => ({});
vi.mock("framework7-react", () => ({ f7: { on() {}, off() {}, toast: { create: () => ({ open() {} }) } } }));
vi.mock("../lib/api/client", async (original) => ({
  ...await original<object>(),
  apiRequest: async (path: string, init?: RequestInit) => {
    asked.push({ path, body: init?.body ? JSON.parse(String(init.body)) : {} });
    return answer(path);
  },
}));
const { MemoryApiRequestError } = await import("../lib/api/client");
const { toPost } = await import("../lib/api/feed");
const { matchedKeywordFilter, isReportCover } = await import("../lib/keywordFilters");
const { closeReport, isReported, madeReport, noteReported, openReport, otherPlace, postReport, serverOf } = await import("../lib/report");
const { default: ReportSheet } = await import("./ReportSheet");
const { default: PostMenu } = await import("./PostMenu");
const { default: ReportMenu } = await import("./ReportMenu");
const { FeedTakingFeedback } = await import("../lib/feedFeedback");
const { leaves, returnPeople } = await import("../lib/leaving");

const post = toPost({ source: "activitypods", objectUri: "https://far.example/posts/1", content: "<p>Buy now</p>", authorName: "Bo", authorHandle: "@bo@far.example", authorWebId: "https://far.example/bo" })!;
const mine = toPost({ source: "activitypods", objectUri: "https://pod.example/me/posts/1", content: "<p>Hi</p>", authorName: "Me", authorWebId: "https://pod.example/me" })!;
const report = (to: object[] = []) => ({ data: { id: "r1", category: "spam", comment: null, status: "open", subject: {}, to: [{ kind: "moderators", host: null, state: null, why: null }, ...to] }, duplicate: false });
const signIn = (id: number) => localStorage.setItem("paper-api-session", JSON.stringify({ token: `t${id}`, expiresAt: "2999-01-01T00:00:00Z", user: { id, webId: "https://pod.example/me" } }));

let root: Root;
const button = (words: string) => [...document.querySelectorAll("button")].find((one) => one.textContent?.includes(words) || one.getAttribute("aria-label") === words);
const tap = async (words: string) => {
  const found = button(words);
  if (!found) throw new Error(`No button “${words}” in: ${document.body.textContent}`);
  await act(async () => found.click());
};
const write = (words: string) => act(async () => {
  const area = document.querySelector("textarea")!;
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(area, words);
  area.dispatchEvent(new Event("input", { bubbles: true }));
});

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", (media: string) => ({ media, matches: false, addEventListener() {}, removeEventListener() {} }));
  localStorage.clear();
  signIn(1);
  asked.length = 0;
  answer = () => report([{ kind: "server", host: "far.example", state: "sent", why: null }]);
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => root.render(<I18nProvider i18n={i18n}><PostMenu post={post} size={18} className="" /><ReportSheet /></I18nProvider>));
});
afterEach(async () => {
  await act(async () => { closeReport(); root.unmount(); });
  document.body.innerHTML = "";
});

describe("a post's menu in a feed", () => {
  it("takes the post away on “Less like this”, also when the feed doesn't answer, but not on “More like this”", async () => {
    const [art, more] = ["1", "2"].map((n) => toPost({ source: "atproto", atUri: `at://did:plc:bo/app.bsky.feed.post/${n}`, content: "Art", authorName: "Bo", authorWebId: "did:plc:bo" })!);
    const menuOf = (one: typeof art) => act(async () => root.render(<I18nProvider i18n={i18n}><FeedTakingFeedback.Provider value="at://did:plc:maker/app.bsky.feed.generator/art"><PostMenu key={one!.id} post={one!} size={18} className="" /></FeedTakingFeedback.Provider></I18nProvider>));
    answer = () => { throw new Error("no answer"); };
    await menuOf(art);
    await tap("More");
    await tap("Less like this");
    expect(asked.at(-1)).toMatchObject({ path: "feeds/feedback", body: { post: art!.live!.uri, event: "less" } });
    expect(leaves(art!, "feed")).toBe(true);
    await menuOf(more);
    await tap("More");
    await tap("More like this");
    expect(leaves(more!, "feed")).toBe(false);
  });
});

describe("before the Pod answers", () => {
  const waitFor = () => {
    let settle!: { yes: (value: object) => void; no: (error: Error) => void };
    const pending = new Promise((yes, no) => { settle = { yes, no }; });
    answer = () => pending;
    return settle;
  };

  it("takes a blocked person's posts away and closes the sheet, and brings them back if the block fails", async () => {
    for (const works of [false, true]) {
      answer = () => report();
      await act(async () => openReport(postReport(post)!));
      await tap("Spam");
      await tap("Send report");
      await tap("Block Bo");
      const pod = waitFor();
      await tap("Block");
      expect(leaves(post, "list")).toBe(true);
      expect(document.querySelector("[role=dialog]")).toBeNull();
      await act(async () => (works ? pod.yes({}) : pod.no(new Error("no answer"))));
      expect(leaves(post, "list")).toBe(works);
    }
    returnPeople("block", [post.author.id]);
  });

  it("takes a deleted post away, and brings it back if it isn't deleted", async () => {
    const onDeleted = vi.fn();
    for (const works of [false, true]) {
      await act(async () => root.render(<I18nProvider i18n={i18n}><PostMenu post={mine} size={18} className="" onDeleted={onDeleted} /></I18nProvider>));
      await tap("More");
      await tap("Delete post");
      const pod = waitFor();
      await tap("Delete post");
      expect(leaves(mine, "kept")).toBe(true);
      expect(onDeleted).toHaveBeenCalled();
      await act(async () => (works ? pod.yes({}) : pod.no(new Error("no answer"))));
      expect(leaves(mine, "kept")).toBe(works);
    }
  });
});

describe("reporting a post", () => {
  it("goes from the post's menu to Paper and the other server, and covers the post", async () => {
    await tap("More");
    await tap("Report post");
    expect(document.body.textContent).toContain("Bo isn’t told");
    await tap("Spam");
    expect(document.body.textContent).toContain("Also tell the admins of far.example");
    await write("  Third time today ");
    await tap("Send report");
    expect(asked).toEqual([{ path: "reports", body: { kind: "post", uri: "https://far.example/posts/1", account: "https://far.example/bo", category: "spam", comment: "Third time today", forward: true } }]);
    expect(document.body.textContent).toContain("Your report is in");
    expect(document.body.textContent).toContain("The admins of far.exampleSent");
    expect(isReportCover(matchedKeywordFilter(post, "Home feed")!)).toBe(true);
    await tap("Mute Bo");
    expect(asked.find(({ path }) => path === "at/moderation/author")!.body).toMatchObject({ action: "mute", authorWebId: "https://far.example/bo" });
    expect(document.querySelector("[role=dialog]")).toBeNull();
    expect(leaves(post, "list")).toBe(true);
  });

  it("stays with Paper when the person says so", async () => {
    await act(async () => openReport(postReport(post)!));
    await tap("Hate");
    expect(document.activeElement?.getAttribute("role")).toBe("dialog");
    await tap("Also tell their server’s admins");
    await tap("Send report");
    expect(asked[0]!.body.forward).toBe(false);
  });

  it("keeps the words and covers nothing when it can't be sent", async () => {
    answer = () => { throw new MemoryApiRequestError("Too many reports for now.", 429, "TOO_MANY_REPORTS"); };
    await act(async () => openReport(postReport(post)!));
    await tap("Spam");
    await write("Look at this");
    await tap("Send report");
    expect(document.querySelector("[role=alert]")!.textContent).toBe("Too many reports for now.");
    expect(document.querySelector("textarea")!.value).toBe("Look at this");
    expect(isReported("https://far.example/posts/1")).toBe(false);
  });

  it("counts for the account that sent it when another signs in meanwhile", async () => {
    answer = () => { signIn(2); return report(); };
    await act(async () => openReport(postReport(post)!));
    await tap("Spam");
    await tap("Send report");
    expect(isReported("https://far.example/posts/1")).toBe(false);
    signIn(1);
    expect(isReported("https://far.example/posts/1")).toBe(true);
  });

  it("reports the whole server to Paper alone, and covers nothing", async () => {
    answer = () => report();
    await act(async () => openReport(postReport(post)!));
    await tap("Report the whole server");
    expect(document.body.textContent).toContain("What is wrong with far.example?");
    expect(button("Copyright or trademark")).toBeUndefined();
    await tap("Hate");
    expect(document.querySelector("[role=switch]")).toBeNull();
    await write("It is run for this");
    await tap("Send report");
    expect(asked[0]!.body).toEqual({ kind: "server", uri: "https://far.example", category: "hate", comment: "https://far.example/posts/1\n\nIt is run for this", forward: false });
    expect(isReported("https://far.example/posts/1")).toBe(false);
    expect(button("Mute Bo")).toBeUndefined();
  });

  it("asks for words when nothing on the list fits", async () => {
    await act(async () => openReport(postReport(post)!));
    await tap("Something else");
    expect(button("Send report")!.disabled).toBe(true);
    await write("It is odd");
    expect(button("Send report")!.disabled).toBe(false);
  });

  it("isn't offered for the account's own post", async () => {
    await act(async () => root.render(<I18nProvider i18n={i18n}><PostMenu post={mine} size={18} className="" /></I18nProvider>));
    await tap("More");
    expect(button("Delete post")).toBeTruthy();
    expect(button("Report post")).toBeUndefined();
  });
});

describe("reporting a person", () => {
  it("asks who in a group chat, says where to look, and tells nobody else unless asked to", async () => {
    await act(async () => openReport({ what: "account", encrypted: true, about: "Private messages", people: [{ name: "Ann", ids: ["https://far.example/ann"] }, { name: "Cy", ids: ["did:plc:cy"] }] }));
    await tap("Cy");
    await tap("Harassment");
    expect(document.body.textContent).toContain("These messages are encrypted");
    await write("Threats");
    await tap("Send report");
    expect(asked[0]!.body).toEqual({ kind: "account", uri: "did:plc:cy", category: "harassment", comment: "Private messages\n\nThreats", forward: false });
  });

  it("blocks once, after asking where the block applies", async () => {
    await act(async () => openReport({ what: "account", people: [{ name: "Cy", ids: ["https://far.example/cy", "did:plc:cy"] }] }));
    await tap("Spam");
    await tap("Send report");
    await tap("Block Cy");
    expect(asked).toHaveLength(1);
    await act(async () => (document.querySelector("input[value=private]") as HTMLInputElement).click());
    await tap("Block");
    expect(asked.slice(1)).toEqual([{ path: "at/moderation/author", body: { action: "block", source: "activitypods", authorWebId: "https://far.example/cy", private: true } }]);
  });
});

describe("reporting a feed, list or starter pack", () => {
  it.each([
    ["feed", "Report feed", "at://did:plc:cy/app.bsky.feed.generator/coins"],
    ["list", "Report list", "at://did:plc:cy/app.bsky.graph.list/3k"],
    ["pack", "Report starter pack", "at://did:plc:cy/app.bsky.graph.starterpack/3k"],
  ] as const)("a %s goes from its menu, by its own address", async (what, words, uri) => {
    await act(async () => root.render(<I18nProvider i18n={i18n}><ReportMenu target={madeReport(what, uri, { name: "Cy", ids: ["did:plc:cy"] })!} label="Its menu" /><ReportSheet /></I18nProvider>));
    await tap("Its menu");
    await tap(words);
    await tap("Spam");
    await tap("Send report");
    expect(asked[0]!.body).toEqual({ kind: what, uri, account: "did:plc:cy", category: "spam", comment: "", forward: true });
    expect(button("Block Cy")).toBeTruthy();
  });

  it("isn't offered for the account's own", () => {
    expect(madeReport("list", "https://pod.example/me/data/people-lists/1", { name: "Me", ids: ["https://pod.example/me"] })).toBeNull();
    expect(madeReport("list", "https://pod.example/cy/data/people-lists/1", { name: "Cy", ids: ["https://pod.example/cy"] })).toMatchObject({ what: "list" });
  });
});

it("only offers another place when there is one", () => {
  expect(otherPlace("https://pod.example/ann")).toBeNull();
  expect(otherPlace("https://far.example/ann")).toEqual({ kind: "server", host: "far.example" });
  expect(otherPlace("at://did:plc:x/app.bsky.feed.post/1")).toEqual({ kind: "bluesky", host: null });
  expect(otherPlace("nonsense")).toBeNull();
});

it("offers a server only where there is another one", () => {
  expect(serverOf(["did:plc:x", "https://far.example/ann"])).toBe("far.example");
  expect(serverOf(["https://pod.example/ann"])).toBeNull();
  expect(serverOf(["https://bsky.brid.gy/ap/did:plc:x", "did:plc:x"])).toBeNull();
});

it("covers what an account reported for that account only", () => {
  noteReported(["story-1"]);
  expect(isReported("story-1")).toBe(true);
  signIn(2);
  expect(isReported("story-1")).toBe(false);
  signIn(1);
  expect(isReported("story-1")).toBe(true);
  expect(isReported(undefined)).toBe(false);
});
