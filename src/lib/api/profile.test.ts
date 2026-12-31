import { expect, it, vi } from "vitest";

const apiRequest = vi.fn();
vi.mock("./client", () => ({ apiRequest: (...args: unknown[]) => apiRequest(...args) }));
vi.mock("./session", () => ({ readApiSession: () => ({ token: "t" }), subscribeToSession: () => () => {} }));

it("saves a name over the profile as it is now, not as it was when Paper opened", async () => {
  vi.stubGlobal("window", new EventTarget());
  const { updateCurrentProfile } = await import("./profile");
  let icon = "old.png";
  apiRequest.mockImplementation(async (_path: string, init?: { body: string }) => (init ? (JSON.parse(init.body) as { actor: unknown }).actor : { icon, name: "Fay" }));
  await updateCurrentProfile({ name: "Fay" });
  icon = "new.png";
  expect(await updateCurrentProfile({ name: "Fay B" })).toEqual({ icon: "new.png", name: "Fay B" });
});

it("reads the counts again after a post is made or deleted, once for all that show them, and never goes back to an older answer", async () => {
  vi.stubGlobal("window", new EventTarget());
  vi.resetModules();
  const { watchProfileCounts } = await import("./profile");
  const { markFeedsStale } = await import("./feed");
  const answers: ((posts: number) => Promise<void>)[] = [];
  apiRequest.mockReset();
  apiRequest.mockImplementation(() => new Promise((resolve) => {
    answers.push(async (posts) => { resolve({ posts, followers: 4, following: 1 }); await new Promise((done) => setTimeout(done)); });
  }));
  const session = { token: "t" } as Parameters<typeof watchProfileCounts>[0];
  const drawer: unknown[] = [];
  const page: unknown[] = [];
  watchProfileCounts(session, ({ posts }) => drawer.push(posts));
  const leave = watchProfileCounts(session, ({ posts }) => page.push(posts));
  expect(answers).toHaveLength(1);
  await answers[0](3);

  markFeedsStale();
  markFeedsStale();
  expect(answers).toHaveLength(3);
  await answers[2](5);
  await answers[1](4);
  expect([drawer, page]).toEqual([[3, 5], [3, 5]]);

  leave();
  markFeedsStale();
  await answers[3](6);
  expect([drawer, page]).toEqual([[3, 5, 6], [3, 5]]);
});

it("shows your handle with the server it is on, once", async () => {
  const { fullProfileHandle } = await import("./profile");
  const session = { token: "t", expiresAt: "2999-01-01T00:00:00Z", user: { id: 1, name: "ana", email: "", webId: "https://pod.example/ana", providerEndpoint: "https://pod.example/", atprotoDid: null, atprotoHandle: null } };
  expect(fullProfileHandle({ preferredUsername: "ana" }, session)).toBe("@ana@pod.example");
  expect(fullProfileHandle({ preferredUsername: "@ana@other.example" }, session)).toBe("@ana@other.example");
  expect(fullProfileHandle(null, { ...session, user: { ...session.user, providerEndpoint: "" } })).toBe("@ana@pod.example");
});
