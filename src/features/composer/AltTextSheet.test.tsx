// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { useState } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { I18nProvider } from "@lingui/react";
import { i18n } from "@lingui/core";
import { AltTextSheet } from "./AltTextSheet";

const api = vi.hoisted(() => ({ altTextModel: vi.fn(), writeAltText: vi.fn() }));
vi.mock("../../lib/api/altText", () => api);
vi.mock("./smallPictures", () => ({ smallPictures: vi.fn(async () => ["small"]) }));

let root: Root;
let box: HTMLElement;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  api.altTextModel.mockReset().mockResolvedValue({ name: "A model", url: "https://models.example", own: true });
  api.writeAltText.mockReset();
  box = document.body.appendChild(document.createElement("div"));
  root = createRoot(box);
});
afterEach(() => { act(() => root.unmount()); box.remove(); });

function Sheet({ start = "", canWrite = true }) {
  const [alt, setAlt] = useState(start);
  return <AltTextSheet item={{ url: "blob:x", name: "cat.jpg", alt, kind: "picture" }} isGif={false} canWrite={canWrite} language="pt" onChange={setAlt} onClose={() => undefined}/>;
}
const button = (text: string) => [...box.querySelectorAll("button")].find((each) => each.textContent?.includes(text));
const words = () => box.querySelector("textarea")!.value;
const show = (sheet: React.ReactElement) => act(async () => { root.render(<I18nProvider i18n={i18n}>{sheet}</I18nProvider>); });

it("writes only when it is tapped, and gives back what it replaced", async () => {
  api.writeAltText.mockResolvedValue("A grey cat on a chair.");
  await show(<Sheet start="my cat"/>);
  expect(api.writeAltText).not.toHaveBeenCalled();
  await act(async () => button("Write it again")!.click());
  expect(api.writeAltText).toHaveBeenCalledWith("picture", ["small"], "pt", expect.any(AbortSignal));
  expect(words()).toBe("A grey cat on a chair.");
  expect(box.textContent).toContain("Check it");
  await act(async () => button("Undo")!.click());
  expect(words()).toBe("my cat");
});

it("keeps the person's words when it fails or is stopped", async () => {
  api.writeAltText.mockRejectedValueOnce(new Error("Alt text can't be written right now"));
  await show(<Sheet start="my cat"/>);
  await act(async () => button("Write it again")!.click());
  expect(box.querySelector("[role=alert]")!.textContent).toContain("can't be written");
  expect(words()).toBe("my cat");

  let answer!: (text: string) => void;
  api.writeAltText.mockReturnValueOnce(new Promise((resolve) => { answer = resolve; }));
  await act(async () => button("Write it again")!.click());
  await act(async () => button("Tap to stop")!.click());
  await act(async () => answer("too late"));
  expect(words()).toBe("my cat");
});

it("offers nothing where nothing can write it", async () => {
  api.altTextModel.mockResolvedValue(null);
  await show(<Sheet/>);
  expect(button("Write it")).toBeUndefined();
  api.altTextModel.mockClear();
  await show(<Sheet key="sound" canWrite={false}/>);
  expect(api.altTextModel).not.toHaveBeenCalled();
});
