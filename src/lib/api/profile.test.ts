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
