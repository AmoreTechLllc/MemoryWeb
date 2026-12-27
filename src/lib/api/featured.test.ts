import { beforeEach, expect, it, vi } from "vitest";

const apiRequest = vi.hoisted(() => vi.fn());
vi.mock("./client", async (original) => ({ ...(await original<typeof import("./client")>()), apiRequest }));
import { fetchFeatured } from "./featured";

beforeEach(() => apiRequest.mockReset());

it("maps pinned posts and hashtags, and leaves out what it can't show", async () => {
  apiRequest.mockResolvedValue({ data: {
    items: [{ source: "activitypods", objectUri: "https://a.example/1", content: "Hello", authorWebId: "https://a.example/ada" }, { content: "no address" }],
    tags: [{ name: "film", posts: 3 }, { name: "jazz", posts: null }, { posts: 1 }, null],
  } });
  const { pinned, tags } = await fetchFeatured("https://a.example/ada");
  expect(apiRequest.mock.calls[0][0]).toBe("accounts/featured?id=https%3A%2F%2Fa.example%2Fada");
  expect(pinned.map(({ id }) => id)).toEqual(["https://a.example/1"]);
  expect(tags).toEqual([{ name: "film", posts: 3 }, { name: "jazz", posts: null }]);
});

it("an answer without either is an account that features nothing", async () => {
  apiRequest.mockResolvedValue({ data: {} });
  expect(await fetchFeatured("did:plc:x")).toEqual({ pinned: [], tags: [] });
});
