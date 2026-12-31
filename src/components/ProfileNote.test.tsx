// @vitest-environment jsdom
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ProfileNoteSheet } from "./ProfileNote";

let root: Root;
const onClose = vi.fn();
beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  onClose.mockReset();
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => root.render(<I18nProvider i18n={i18n}><ProfileNoteSheet account="https://one.example/ana" first="Ana" note="Met in Leeds" onClose={onClose} /></I18nProvider>));
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
});
const beside = () => act(async () => document.querySelector<HTMLElement>("[role=dialog]")!.parentElement!.click());
const write = (text: string) => act(async () => {
  const field = document.querySelector("textarea")!;
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, text);
  field.dispatchEvent(new Event("input", { bubbles: true }));
});

it("closes with a tap beside it, but not once something was written", async () => {
  await write("Met in Leeds, plays the cello");
  await beside();
  expect(onClose).not.toHaveBeenCalled();
  await write("Met in Leeds");
  await beside();
  expect(onClose).toHaveBeenCalledTimes(1);
});

it("closes with Escape", async () => {
  await act(async () => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
  expect(onClose).toHaveBeenCalledTimes(1);
});
