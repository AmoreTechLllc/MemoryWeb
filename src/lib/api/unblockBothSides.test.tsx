// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

const row = { id: "https://pod/1", subjectCanonicalId: "https://far.example/cy", subjectProtocol: "activitypub" };
const lists = { blocks: [row], mutes: [row] };
vi.mock("./client", async (original) => ({ ...(await original<object>()), apiRequest: async (path: string) => (path === "at/moderation/accounts" ? lists : {}) }));
localStorage.setItem("paper-api-session", JSON.stringify({ token: "t", expiresAt: "2999-01-01T00:00:00Z", user: { id: 1, webId: "https://pod.example/me" } }));
const { moderatePerson, usePodModeration } = await import("./moderation");
const { hasLeft } = await import("../leaving");
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it.each(["block", "mute"] as const)("undoes a %s in Settings for what the Pod undoes with it", async (action) => {
  const ids = ["https://far.example/cy", "did:plc:cy"];
  await moderatePerson(action, [{ subjectId: ids[0]!, protocol: "activitypub" }, ...(action === "mute" ? [{ subjectId: ids[1]!, protocol: "atproto" as const }] : [])], ids);
  expect(ids.map(hasLeft)).toEqual([true, true]);
  let list!: ReturnType<typeof usePodModeration>;
  function Settings() { list = usePodModeration(action); return null; }
  const root = createRoot(document.createElement("div"));
  await act(async () => root.render(<Settings />));
  await vi.waitFor(() => expect(list.rows).toHaveLength(1));
  await act(async () => list.toggle(list.rows[0]!));
  // A block is one for both networks. A mute is kept for each, and the other one still holds.
  expect(ids.map(hasLeft)).toEqual([false, action === "mute"]);
  act(() => root.unmount());
});
