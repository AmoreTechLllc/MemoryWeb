import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let store: Map<string, string>;
const assign = vi.fn();
beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("VITE_PROVIDER_ENDPOINT", "https://pod.example");
  store = new Map();
  assign.mockClear();
  const storage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  };
  vi.stubGlobal("sessionStorage", storage);
  vi.stubGlobal("localStorage", storage);
  vi.stubGlobal("window", { location: { origin: "https://paper.example", assign }, dispatchEvent: () => true });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const at = (pathname: string, search = "") => ({ pathname, search });
const answer = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });

describe("opening Paper from the Pod's Apps page", () => {
  it("recognises the launch address for Paper's own provider only", async () => {
    const { isPodLaunch } = await import("./auth");
    expect(isPodLaunch(at("/auth/launch"))).toBe(true);
    expect(isPodLaunch(at("/auth/launch/", "?iss=https%3A%2F%2Fpod.example%2F"))).toBe(true);
    expect(isPodLaunch(at("/auth/launch", "?iss=https%3A%2F%2Fother.example%2F"))).toBe(false);
    expect(isPodLaunch(at("/auth/launch", "?iss=nonsense"))).toBe(false);
    expect(isPodLaunch(at("/"))).toBe(false);
  });

  it("remembers the launch through the Pod's sign-in page", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => answer({ authorizationUrl: "https://pod.example/.oidc/auth?x=1", clientId: "https://api.example/activitypods/app" })));
    const { beginPodSignIn, finishPodSignIn } = await import("./auth");
    await beginPodSignIn({ launch: true });
    expect(assign).toHaveBeenCalledWith("https://pod.example/.oidc/auth?x=1");

    const { state } = JSON.parse([...store.values()][0]) as { state: string };
    vi.stubGlobal("fetch", vi.fn(async () => answer({ token: "t", expiresAt: "2099-01-01T00:00:00Z", user: { id: 7, name: "testr2" } })));
    const result = await finishPodSignIn(`?code=c&state=${state}`);
    expect(result.launch).toBe(true);
    expect(result.signup).toBe(false);
  });
});
