import { afterEach, describe, expect, it, vi } from "vitest";
import type { ExplorePerson } from "./explore";

vi.mock("./accounts", () => ({ fetchAccount: vi.fn() }));
const { fetchAccount } = await import("./accounts");
const { withOriginals } = await import("./bridged");

const person = (over: Partial<ExplorePerson>): ExplorePerson => ({
  id: "x", protocol: "at", actorUri: null, did: null, handle: null, name: null, avatarUrl: null, note: null, following: false, ...over,
});
const copy = person({ id: "did:plc:copy", did: "did:plc:copy", handle: "@damon.fedizen.example.ap.brid.gy", name: "Damon" });
const ORIGINAL = "https://fedizen.example/pub/person/1";

afterEach(() => vi.mocked(fetchAccount).mockReset());

describe("bridged copies in New message", () => {
  it("become the fediverse person they stand for, once, and others are untouched", async () => {
    vi.mocked(fetchAccount).mockResolvedValue({ uri: ORIGINAL, did: null, protocol: "activitypub", handle: "@damon@fedizen.example", name: "Damon Outlaw" } as never);
    const native = person({ id: "did:plc:solo", did: "did:plc:solo", handle: "@solo.bsky.social" });
    const sameOriginal = person({ id: ORIGINAL, protocol: "ap", actorUri: ORIGINAL, handle: "@damon@fedizen.example" });
    const out = await withOriginals([copy, native, sameOriginal], new AbortController().signal);
    expect(out).toEqual([
      { ...copy, id: ORIGINAL, protocol: "ap", actorUri: ORIGINAL, did: null, handle: "@damon@fedizen.example", name: "Damon Outlaw" },
      native,
    ]);
    expect(fetchAccount).toHaveBeenCalledTimes(1);
  });

  it("stays the copy when Memory can't tie it to an original", async () => {
    vi.mocked(fetchAccount).mockResolvedValue({ uri: null, did: "did:plc:copy", protocol: "atproto", handle: copy.handle, name: "Damon" } as never);
    expect(await withOriginals([copy], new AbortController().signal)).toEqual([copy]);
    vi.mocked(fetchAccount).mockRejectedValue(new Error("down"));
    expect(await withOriginals([copy], new AbortController().signal)).toEqual([copy]);
  });
});
