import { beforeEach, expect, it, vi } from "vitest";
import { apiRequest, MemoryApiRequestError } from "./client";
import { onRightMissing, profilePermissionPage } from "./memoryApp";

const refused = new MemoryApiRequestError("Allow it on your Pod", 403, "PROFILE_PERMISSION_NEEDED");
const status = (answer: () => Promise<Response>) => vi.stubGlobal("fetch", vi.fn(answer));

beforeEach(() => vi.unstubAllGlobals());

it("gives the Pod's page when the Pod refused a profile change", async () => {
  status(async () => Response.json({ page: "approve", url: "https://pod.example/authorize?client_id=memory" }));
  expect(await profilePermissionPage(refused)).toBe("https://pod.example/authorize?client_id=memory");
});

it("never offers an address that isn't a safe page", async () => {
  status(async () => Response.json({ page: "settings", url: "javascript:alert(1)" }));
  expect(await profilePermissionPage(refused)).toBeNull();
});

it("asks nothing for other errors, and gives none when the page can't be read", async () => {
  status(async () => Response.json({ page: "approve", url: "https://pod.example/authorize" }));
  expect(await profilePermissionPage(new MemoryApiRequestError("No", 502, "PROFILE_UPDATE_FAILED"))).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
  status(async () => { throw new TypeError("offline"); });
  expect(await profilePermissionPage(refused)).toBeNull();
});

it("asks for approval once when the Pod refuses several things for want of a right", async () => {
  vi.stubGlobal("window", new EventTarget());
  const page = { page: "approve", url: "https://pod.example/authorize?client_id=memory" };
  const read = vi.fn(async (url: string) => String(url).endsWith("/rights-page")
    ? Response.json(page)
    : Response.json({ error: { code: "APP_RIGHT_MISSING", message: "Your Pod needs your OK", details: { right: "apods:Follow" } } }, { status: 403 }));
  vi.stubGlobal("fetch", read);
  const show = vi.fn();
  const stop = onRightMissing(show);
  const follow = () => apiRequest("accounts/follow", { method: "POST" }).catch((error: MemoryApiRequestError) => error.code);
  expect(await Promise.all([follow(), follow()])).toEqual(["APP_RIGHT_MISSING", "APP_RIGHT_MISSING"]);
  await vi.waitFor(() => expect(show).toHaveBeenCalledWith(page));
  expect(show).toHaveBeenCalledTimes(1);

  stop();
  await follow();
  await new Promise((resolve) => setTimeout(resolve, 10));
  expect(show).toHaveBeenCalledTimes(1);
});

it("sends the person to their apps on the Pod for a right they left out", async () => {
  vi.stubGlobal("window", new EventTarget());
  const answers = [{ page: "settings", url: "https://pod.example/apps" }, { page: null, url: null }];
  vi.stubGlobal("fetch", vi.fn(async (url: string) => String(url).endsWith("/rights-page")
    ? Response.json(answers.shift())
    : Response.json({ error: { code: "APP_RIGHT_MISSING", message: "Your Pod needs your OK" } }, { status: 403 })));
  const show = vi.fn();
  const stop = onRightMissing(show);
  const like = () => apiRequest("at/likes", { method: "POST" }).catch(() => undefined);
  await like();
  await vi.waitFor(() => expect(show).toHaveBeenCalledWith({ page: "settings", url: "https://pod.example/apps" }));
  // A Pod whose pages aren't known gives no page, so none is offered.
  await new Promise((resolve) => setTimeout(resolve, 10));
  await like();
  await vi.waitFor(() => expect(answers).toHaveLength(0));
  await new Promise((resolve) => setTimeout(resolve, 10));
  expect(show).toHaveBeenCalledTimes(1);
  stop();
});

it("asks for nothing when a refusal is about something else", async () => {
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: { code: "FOLLOW_BLOCKED", message: "No" } }, { status: 403 })));
  const show = vi.fn();
  const stop = onRightMissing(show);
  await apiRequest("accounts/follow", { method: "POST" }).catch(() => undefined);
  await new Promise((resolve) => setTimeout(resolve, 10));
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(show).not.toHaveBeenCalled();
  stop();
});
