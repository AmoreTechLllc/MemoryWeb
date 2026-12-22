import { afterEach, describe, expect, it, vi } from "vitest";

let session: string | null = "A";
const answers: Array<() => Promise<unknown>> = [];
vi.mock("./session", () => ({
  readApiSession: () => (session ? { token: session, user: { id: session === "A" ? 1 : 2 } } : null),
  subscribeToSession: () => () => {},
  useSignedInUserId: () => null,
}));
vi.mock("./client", () => ({ apiRequest: () => (answers.shift() ?? (() => Promise.reject(new Error("no answer"))))() }));

const filter = (id: string, pattern: string) => ({ id, pattern, action: "hide", duration: "indefinite" });
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("the feed's Pod filters", () => {
  afterEach(() => { session = "A"; answers.length = 0; vi.useRealTimers(); });

  it("never hands one account's filters to another, even while the first account's retry waits", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { readKeywordFilters } = await import("./keywordFilterSync");
    answers.push(() => Promise.resolve({ filters: [filter("https://pod.example/a/1", "private wording")] }));
    readKeywordFilters();
    await settle();
    expect(readKeywordFilters().map((item) => item.word)).toEqual(["private wording"]);
    // A's background refresh fails, so A waits 30 seconds before asking again.
    vi.setSystemTime(Date.now() + 3 * 60_000);
    answers.push(() => Promise.reject(new Error("down")));
    readKeywordFilters();
    await settle();
    // B signs in during that wait: none of A's filters, and B's own are read at once.
    session = "B";
    answers.push(() => Promise.resolve({ filters: [filter("https://pod.example/b/1", "b wording")] }));
    expect(readKeywordFilters()).toEqual([]);
    await settle();
    expect(readKeywordFilters().map((item) => item.word)).toEqual(["b wording"]);
  });
});
