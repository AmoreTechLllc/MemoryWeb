// @vitest-environment jsdom
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

const pages: Record<string, unknown> = {};
vi.mock("../../lib/api/client", async (original) => ({ ...await original<object>(), apiRequest: async (path: string) => { if (!pages[path]) throw new Error("down"); return pages[path]; } }));
const { isReported } = await import("../../lib/report");
const { default: SentReports } = await import("./SentReports");

const one = (id: string, more: object) => ({
  id, category: "spam", comment: null, status: "open", createdAt: "2026-12-30T10:00:00Z", closedAt: null,
  subject: { kind: "post", uri: `https://far.example/${id}`, account: { uri: "https://far.example/bo", name: "Bo", handle: null, avatar: null } },
  to: [{ kind: "moderators", host: null, state: null, why: null }], ...more,
});

it("says where each report went and what came of it, a page at a time", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  localStorage.setItem("paper-api-session", JSON.stringify({ token: "t", expiresAt: "2999-01-01T00:00:00Z", user: { id: 1, webId: "https://pod.example/me" } }));
  pages.reports = { data: { items: [one("a", { to: [{ kind: "server", host: "far.example", state: "failed", why: null }] }), one("b", { status: "resolved", category: "something-new" })], cursor: "2" } };
  const place = document.createElement("div");
  const root = createRoot(place);
  await act(async () => root.render(<I18nProvider i18n={i18n}><SentReports /></I18nProvider>));
  expect(place.textContent).toContain("A post by Bo");
  expect(place.textContent).toContain("Waiting for Paper’s moderators");
  expect(place.textContent).toContain("The admins of far.example · Not delivered");
  expect(place.textContent).toContain("Something else");
  expect(place.textContent).toContain("dealt with this");
  expect(place.textContent).toContain("help.amoretech@pm.me");
  // Reported on another device: covered here too from now on.
  expect(isReported("https://far.example/a")).toBe(true);

  const tap = () => act(async () => place.querySelector("button")!.click());
  await tap();
  expect(place.querySelector("[role=alert]")).toBeTruthy();
  pages["reports?cursor=2"] = { data: { items: [one("c", { status: "dismissed" })], cursor: null } };
  await tap();
  expect(place.querySelectorAll("article")).toHaveLength(3);
  expect(place.querySelector("button")).toBeNull();
  await act(async () => root.unmount());
});
