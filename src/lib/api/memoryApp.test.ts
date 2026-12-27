import { beforeEach, expect, it, vi } from "vitest";
import { MemoryApiRequestError } from "./client";
import { profilePermissionPage } from "./memoryApp";

const refused = new MemoryApiRequestError("Allow it on your Pod", 403, "PROFILE_PERMISSION_NEEDED");
const status = (answer: () => Promise<Response>) => vi.stubGlobal("fetch", vi.fn(answer));

beforeEach(() => vi.unstubAllGlobals());

it("gives the Pod's page when the Pod refused a profile change", async () => {
  status(async () => Response.json({ installed: true, upgradeNeeded: true, authorizeUrl: "https://pod.example/authorize?client_id=memory" }));
  expect(await profilePermissionPage(refused)).toBe("https://pod.example/authorize?client_id=memory");
});

it("never offers an address that isn't a safe page", async () => {
  status(async () => Response.json({ authorizeUrl: "javascript:alert(1)" }));
  expect(await profilePermissionPage(refused)).toBeNull();
});

it("asks nothing for other errors, and gives none when the page can't be read", async () => {
  status(async () => Response.json({ authorizeUrl: "https://pod.example/authorize" }));
  expect(await profilePermissionPage(new MemoryApiRequestError("No", 502, "PROFILE_UPDATE_FAILED"))).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
  status(async () => { throw new TypeError("offline"); });
  expect(await profilePermissionPage(refused)).toBeNull();
});
