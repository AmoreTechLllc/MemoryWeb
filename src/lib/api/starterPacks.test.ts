import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { draftOf, EMPTY_PACK, linkedPack, packChanges, packOfLink, packShareUrl, saveStarterPack, type OwnStarterPack } from "./starterPacks";
import { apiRequest } from "./client";

vi.mock("./client", async (original) => ({ ...(await original<typeof import("./client")>()), apiRequest: vi.fn() }));
const api = vi.mocked(apiRequest);

const me = "https://pod.example/ada";
const pack: OwnStarterPack = {
  id: "p1", uri: "https://pod.example/ada/packs/p1", curator: me, name: "Birds", description: null, avatar: null, discoverable: true, feeds: [],
  members: [{ actorUri: me, state: "accepted" }, { actorUri: "did:plc:a", state: "accepted" }, { actorUri: "https://m.example/b", state: "pending" }, { actorUri: "https://m.example/no", state: "rejected" }],
};
const people = (count: number) => Array.from({ length: count }, (_, index) => `did:plc:p${index}`);
const sent = () => api.mock.calls.map(([path, init]) => [init?.method, path, JSON.parse(String(init?.body))] as const);

beforeEach(() => { vi.stubGlobal("window", { location: { origin: "https://paper.example" } }); api.mockResolvedValue({ data: pack }); });
afterEach(() => { api.mockReset(); vi.unstubAllGlobals(); });

it("edits the people someone can add or take out: not themselves, nor those who said no", () => {
  expect(draftOf(pack).members).toEqual(["did:plc:a", "https://m.example/b"]);
  expect(packChanges(draftOf(pack), { ...draftOf(pack), name: " Birds ", sensitive: true })).toEqual({ sensitive: true });
});

it("creates a pack with its first 50 people and adds the rest", async () => {
  await saveStarterPack(null, { ...EMPTY_PACK, name: "Many", members: people(120) });
  expect(sent().map(([method, path, body]) => [method, path, (body.members ?? body.actorUris).length])).toEqual([
    ["POST", "starter-packs", 50], ["POST", "starter-packs/p1/members", 50], ["POST", "starter-packs/p1/members", 20],
  ]);
  expect(sent()[0]![2]).toMatchObject({ name: "Many", discoverable: true });
});

it("saves only what changed, and says who could not be added", async () => {
  api.mockResolvedValue({ data: pack, members: [{ actorUri: "did:plc:new", result: "refused", reason: "blocked" }] });
  const { refused } = await saveStarterPack(pack, { ...draftOf(pack), members: ["https://m.example/b", "did:plc:new"] });
  expect(sent()).toEqual([
    ["DELETE", "starter-packs/p1/members", { actorUris: ["did:plc:a"] }],
    ["POST", "starter-packs/p1/members", { actorUris: ["did:plc:new"] }],
  ]);
  expect(refused.map(({ actorUri }) => actorUri)).toContain("did:plc:new");
});

it("a pack that was made but not filled comes back, so that trying again doesn't make a second", async () => {
  api.mockResolvedValueOnce({ data: pack }).mockRejectedValueOnce(new Error("offline"));
  expect(await saveStarterPack(null, { ...EMPTY_PACK, name: "Many", members: people(60) })).toMatchObject({ pack: { id: "p1" }, incomplete: true });
});

it("knows links to packs, and shares a page others can open", () => {
  const bluesky = "at://did:plc:a/app.bsky.graph.starterpack/3k";
  expect(linkedPack(` ${bluesky} `)).toBe(bluesky);
  expect(linkedPack("https://bsky.app/starter-pack/ada.example/3k")).toBe("https://bsky.app/starter-pack/ada.example/3k");
  expect(linkedPack(packShareUrl("https://pod.example/ada/packs/p1"))).toBe("https://pod.example/ada/packs/p1");
  expect(linkedPack("birds")).toBeNull();
  expect(linkedPack("javascript:alert(1)")).toBeNull();
  expect(packShareUrl(bluesky)).toBe("https://bsky.app/starter-pack/did:plc:a/3k");
});

it("knows a link to a pack of any network from any other link", () => {
  for (const page of [
    "https://bsky.app/starter-pack/ada.example/3k", "https://go.bsky.app/2oR84o6", "https://loops.video/starter-kits/eAaAZQwIAC/popular-creators",
    "https://mastodon.example/collections/116784146949292427", "https://pixelfed.example/kits/1039529066175075479",
  ]) expect(packOfLink(page)).toBe(page);
  expect(packOfLink(packShareUrl("https://pod.example/ada/packs/p1"))).toBe("https://pod.example/ada/packs/p1");
  for (const page of [
    "https://bsky.app/profile/ada.example", "https://shop.example/collections/42", "https://loops.video/starter-kits/browse", "https://news.example/a", "mailto:a@b.example", null,
  ]) expect(packOfLink(page)).toBeNull();
});
