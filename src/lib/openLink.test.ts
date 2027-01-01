// @vitest-environment jsdom
import { beforeEach, expect, it } from "vitest";
import { keepForReopening, keepOpenedLink, takeOpenedLink } from "./openLink";

const PACK = "https://pod.example/alice/data/starter-packs/1";

beforeEach(() => {
  sessionStorage.clear();
  window.history.replaceState(null, "", "/");
});

it("opens the pack a link names, once, and leaves Paper's own address", () => {
  window.history.replaceState(null, "", `/starter-packs/?${new URLSearchParams({ uri: PACK })}`);
  keepOpenedLink();
  expect(window.location.pathname + window.location.search).toBe("/");
  expect(takeOpenedLink()).toBe(`/starter-packs/?${new URLSearchParams({ uri: PACK })}`);
  expect(takeOpenedLink()).toBeNull();
});

it("keeps the pack while signing in leaves the page and returns to another address", () => {
  window.history.replaceState(null, "", `/starter-packs?${new URLSearchParams({ uri: PACK })}`);
  keepOpenedLink();
  window.history.replaceState(null, "", "/auth/callback?code=1");
  keepOpenedLink();
  expect(takeOpenedLink()).toContain(encodeURIComponent(PACK));
});

it("ignores other addresses, and anything that isn't a pack's address", () => {
  window.history.replaceState(null, "", `/?${new URLSearchParams({ uri: PACK })}`);
  keepOpenedLink();
  expect(takeOpenedLink()).toBeNull();
  window.history.replaceState(null, "", `/starter-packs/?${new URLSearchParams({ uri: "javascript:alert(1)" })}`);
  keepOpenedLink();
  expect(takeOpenedLink()).toBeNull();
});

it("keeps a pack that is already open when Paper opens again in the account's language", () => {
  const page = `/starter-packs/?${new URLSearchParams({ uri: PACK })}`;
  window.history.replaceState(null, "", page);
  keepOpenedLink();
  expect(takeOpenedLink()).toBe(page);
  keepForReopening(page);
  keepOpenedLink();
  expect(takeOpenedLink()).toBe(page);
  expect(takeOpenedLink()).toBeNull();
});
