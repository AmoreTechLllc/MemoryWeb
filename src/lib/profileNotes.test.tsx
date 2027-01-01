// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it } from "vitest";
import { clearApiSession, saveApiSession } from "./api/session";
import { MAX_NOTE, saveProfileNote, useProfileNote } from "./profileNotes";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const ANA = "https://one.example/ana";
const signIn = (id: number) => saveApiSession({ token: "t", expiresAt: "2999-01-01T00:00:00Z", user: { id, name: "me", email: "", webId: "https://pod.example/me", providerEndpoint: "https://pod.example", atprotoDid: null, atprotoHandle: null } });

function Shown({ user, account }: { user: number; account: string }) {
  return <p>{useProfileNote(user, account)}</p>;
}
let root: ReturnType<typeof createRoot> | null = null;
function show(user: number, account = ANA) {
  const at = document.createElement("div");
  root = createRoot(at);
  act(() => root!.render(<Shown user={user} account={account} />));
  return at;
}

beforeEach(() => { localStorage.clear(); signIn(1); });
afterEach(() => { act(() => root?.unmount()); root = null; });

it("shows a note as soon as it is saved, and takes an emptied one away", () => {
  const at = show(1);
  act(() => { expect(saveProfileNote(ANA, "  Met in Leeds ")).toBe(true); });
  expect(at.textContent).toBe("Met in Leeds");
  act(() => { saveProfileNote(ANA, " "); });
  expect(at.textContent).toBe("");
  expect(localStorage.getItem("paper-profile-notes:1")).toBe("{}");
});

it("keeps the notes of two accounts on one device apart", () => {
  saveProfileNote(ANA, "Mine");
  signIn(2);
  expect(show(2).textContent).toBe("");
});

it("saves nothing while signed out, and no more than fits", () => {
  saveProfileNote(ANA, "x".repeat(MAX_NOTE + 50));
  expect(show(1).textContent).toHaveLength(MAX_NOTE);
  clearApiSession();
  expect(saveProfileNote(ANA, "y")).toBe(false);
});

it("reads broken storage as no notes, and an address like a built-in name as any other", () => {
  localStorage.setItem("paper-profile-notes:1", "not json");
  expect(show(1, "constructor").textContent).toBe("");
  act(() => { saveProfileNote("__proto__", "odd"); });
  expect(show(1, "__proto__").textContent).toBe("odd");
});
