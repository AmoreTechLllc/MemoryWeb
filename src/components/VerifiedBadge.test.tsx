// @vitest-environment jsdom
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import type { Verifier } from "../lib/api/accounts";
import VerifiedBadge from "./VerifiedBadge";

let root: Root;
beforeAll(() => vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true));
beforeEach(() => { root = createRoot(document.body.appendChild(document.createElement("div"))); });
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
});
const show = (by: Verifier[] | null | undefined) => act(async () => root.render(<I18nProvider i18n={i18n}><VerifiedBadge by={by} /></I18nProvider>));
const badge = () => document.querySelector<HTMLButtonElement>("button[aria-haspopup=dialog]");
const sheet = () => document.querySelector("[role=dialog]");

it("shows nothing for an account that isn't verified, or when that isn't known", async () => {
  for (const by of [null, undefined]) {
    await show(by);
    expect(document.body.textContent).toBe("");
    expect(badge()).toBeNull();
  }
});

it("opens who verified the account, and marks organizations Bluesky trusts", async () => {
  await show([{ did: "did:plc:a", name: "Bluesky", trusted: false, at: "2026-02-03T12:00:00.000Z" }, { did: "did:plc:b", name: null, trusted: true, at: null }]);
  await act(async () => badge()!.click());
  expect(sheet()!.textContent).toContain("Bluesky");
  expect(sheet()!.textContent).toContain("2026");
  expect(sheet()!.textContent).toContain("An organization");
  expect(sheet()!.textContent!.match(/Trusted verifier/g)).toHaveLength(1);
  await act(async () => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
  expect(sheet()).toBeNull();
});

it("says so for an account that is itself trusted to verify others", async () => {
  await show([]);
  await act(async () => badge()!.click());
  expect(sheet()!.textContent).toContain("trusts it to verify others");
  expect(sheet()!.textContent).not.toContain("Verified by");
});
