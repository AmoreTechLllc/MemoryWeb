// @vitest-environment jsdom
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryApiRequestError } from "../lib/api/client";
import { closeLook, openLook } from "../lib/quickLook";

const { apiRequest, drawPost } = vi.hoisted(() => ({ apiRequest: vi.fn(), drawPost: vi.fn() }));
vi.mock("framework7-react", () => ({ f7: { on() {}, off() {} } }));
vi.mock("../lib/api/client", async (original) => ({ ...await original<object>(), apiRequest }));
vi.mock("../features/feed/ThreadPage", () => ({ ThreadLook: drawPost }));
vi.mock("../features/profile/ProfileLook", () => ({ default: () => null }));
const { default: QuickLook } = await import("./QuickLook");

let root: Root;
beforeAll(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", (media: string) => ({ media, matches: false, addEventListener() {}, removeEventListener() {} }));
});
beforeEach(async () => {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => root.render(<I18nProvider i18n={i18n}><p>The page</p><QuickLook /></I18nProvider>));
});
afterEach(async () => {
  await act(async () => { closeLook(); root.unmount(); });
  localStorage.clear();
});
const sheet = () => document.querySelector("[role=dialog]")!;
const look = (what: Parameters<typeof openLook>[0]) => act(async () => openLook(what));

describe("a quick look", () => {
  it("shows a page's words as words, and the address they come from", async () => {
    apiRequest.mockResolvedValue({ title: "<img src=x onerror=alert(1)>Bank", description: "<script>alert(1)</script>", image: "javascript:alert(1)" });
    await look({ kind: "link", url: "https://evil.example/a" });
    expect(sheet().textContent).toContain("<img src=x onerror=alert(1)>Bank");
    expect(sheet().textContent).toContain("https://evil.example/a");
    expect(sheet().querySelector("img, script")).toBeNull();
    expect(sheet().querySelector("a")!.getAttribute("href")).toBe("https://evil.example/a");
    expect(sheet().querySelector("a")!.rel).toContain("noopener");
  });

  it("warns about an address Memory wouldn't open, but not when Memory is only busy", async () => {
    apiRequest.mockRejectedValue(new MemoryApiRequestError("url failed safe browsing check", 400, "API_ERROR"));
    await look({ kind: "link", url: "https://unsafe.example/" });
    expect(sheet().querySelector("[role=alert]")?.textContent).toContain("couldn’t check this address");
    await act(async () => closeLook());
    apiRequest.mockRejectedValue(new MemoryApiRequestError("busy", 503, "API_ERROR"));
    await look({ kind: "link", url: "https://busy.example/" });
    expect(sheet().querySelector("[role=alert]")).toBeNull();
  });

  it("leaves out a preview with words the reader filters", async () => {
    localStorage.setItem("paper-keyword-filters", JSON.stringify([{ word: "spiders", match: "contains", action: "drop", contexts: ["Replies and threads"], paused: false, group: "" }]));
    apiRequest.mockResolvedValue({ title: "Ten spiders", description: "Up close" });
    await look({ kind: "link", url: "https://nature.example/" });
    expect(sheet().textContent).toContain("nature.example");
    expect(sheet().textContent).not.toContain("spiders");
  });

  it("keeps the page when what is looked at can't be drawn", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    drawPost.mockImplementation(() => { throw new Error("broken"); });
    await look({ kind: "post", uri: "https://a.example/1" });
    expect(sheet().textContent).toContain("This couldn’t be shown.");
    expect(document.body.textContent).toContain("The page");
    quiet.mockRestore();
  });
});
