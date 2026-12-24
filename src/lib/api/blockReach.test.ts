import { afterEach, describe, expect, it, vi } from "vitest";
import { reachTexts } from "../blockReach";

const request = vi.fn<(path: string, init?: RequestInit) => Promise<object>>(async () => ({}));
vi.mock("./client", async (original) => ({ ...(await original<typeof import("./client")>()), apiRequest: (path: string, init?: RequestInit) => request(path, init) }));
const { addModeration, isPrivateBlockUnsupported, moderatedAccountOf } = await import("./moderation");
const { subscriptionOf } = await import("./moderationLists");
const { MemoryApiRequestError } = await import("./client");

afterEach(() => { request.mockClear(); });
const sent = () => JSON.parse(String(request.mock.calls[0][1]?.body));

describe("private blocks", () => {
  it("asks for a private block only when it was chosen, and never for a mute", async () => {
    const person = { subjectId: "did:plc:abc", protocol: "atproto" as const };
    await addModeration("block", { ...person, private: true });
    expect(sent()).toEqual({ action: "block", source: "atproto", authorWebId: "did:plc:abc", private: true });
    request.mockClear();
    await addModeration("block", person);
    expect(sent()).not.toHaveProperty("private");
    request.mockClear();
    await addModeration("mute", { ...person, private: true });
    expect(sent()).not.toHaveProperty("private");
  });

  it("keeps which blocks are private when the lists are read", () => {
    const raw = { id: "https://pod/1", subjectCanonicalId: "did:plc:abc", subjectProtocol: "atproto" };
    expect(moderatedAccountOf({ ...raw, private: true })?.private).toBe(true);
    expect(moderatedAccountOf({ ...raw, private: false })).not.toHaveProperty("private");
    const list = { list: "at://did:plc:x/app.bsky.graph.list/1", protocol: "atproto-list" };
    expect(subscriptionOf({ ...list, as: "block", enforcement: "private" })?.private).toBe(true);
    expect(subscriptionOf({ ...list, as: "mute", enforcement: "private" })).not.toHaveProperty("private");
  });

  it("knows a Pod that can't keep a block private", () => {
    expect(isPrivateBlockUnsupported(new MemoryApiRequestError("no", 409, "CONFLICT"))).toBe(true);
    expect(isPrivateBlockUnsupported(new MemoryApiRequestError("no", 500, "INTERNAL"))).toBe(false);
  });

  it("names only the networks the person is on", () => {
    expect(reachTexts("atproto").everywhere).not.toContain("fediverse");
    expect(reachTexts("activitypub").everywhere).not.toContain("Bluesky");
    expect(reachTexts("both").everywhere).toMatch(/Bluesky.*fediverse/);
  });
});
