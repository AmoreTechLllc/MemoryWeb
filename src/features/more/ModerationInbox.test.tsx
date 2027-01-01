// @vitest-environment jsdom
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const asked: { path: string; method: string; body: unknown }[] = [];
let answer: (path: string, method: string) => unknown;
vi.mock("framework7-react", () => ({ f7: { on() {}, off() {} } }));
vi.mock("../../lib/api/client", async (original) => ({
  ...await original<object>(),
  apiRequest: async (path: string, init?: RequestInit) => {
    asked.push({ path, method: init?.method ?? "GET", body: init?.body ? JSON.parse(String(init.body)) : null });
    return answer(path, init?.method ?? "GET");
  },
}));
const { MemoryApiRequestError } = await import("../../lib/api/client");
const { useInboxNews } = await import("../../lib/moderationInbox");
const { default: ModerationInbox } = await import("./ModerationInbox");
vi.mock("../../components/Screen", () => ({ default: ({ children }: { children: React.ReactNode }) => children }));
const { LabelersPage } = await import("./ContentLabelSettings");

const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
const strike = { id: "s1", kind: "post", uri: "at://x", said: "Buy now", category: "spam", reason: "Same link ten times", status: "active", createdAt: ago(1), liftedAt: null, appeal: null, appealUntil: ago(-19) };
const report = { id: "r1", category: "spam", comment: null, status: "resolved", createdAt: ago(60), closedAt: ago(45), subject: { kind: "account", uri: null, account: { uri: "x", name: "Bo", handle: null, avatar: null } }, to: [] };

let root: Root;
const text = () => document.body.textContent ?? "";
const button = (words: string) => [...document.querySelectorAll("button")].find((one) => one.textContent?.startsWith(words));
const tap = (words: string) => act(async () => button(words)!.click());
const write = (words: string) => act(async () => {
  const area = document.querySelector("textarea")!;
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(area, words);
  area.dispatchEvent(new Event("input", { bubbles: true }));
});
function Inbox({ open }: { open: boolean }) {
  const news = useInboxNews(true);
  return <><output>{news.reports}/{news.account}</output>{open && <ModerationInbox news={news}/>}</>;
}
const show = (what: React.ReactNode) => act(async () => root.render(<I18nProvider i18n={i18n}>{what}</I18nProvider>));

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", (media: string) => ({ media, matches: false, addEventListener() {}, removeEventListener() {} }));
  localStorage.clear();
  localStorage.setItem("paper-api-session", JSON.stringify({ token: "t1", expiresAt: "2999-01-01T00:00:00Z", user: { id: 1, webId: "https://pod.example/me" } }));
  asked.length = 0;
  answer = (path) => ({ data: { items: path.startsWith("reports") ? [report] : [strike], cursor: null } });
  root = createRoot(document.body.appendChild(document.createElement("div")));
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.innerHTML = "";
});

it("counts what is new, opens on it, and counts it no more once seen", async () => {
  await show(<Inbox open={false}/>);
  expect(document.querySelector("output")!.textContent).toBe("0/1");
  await show(<Inbox open/>);
  expect(text()).toContain("Your post was removed");
  expect(document.querySelector("output")!.textContent).toBe("0/0");
  await show(null);
  await show(<Inbox open={false}/>);
  expect(document.querySelector("output")!.textContent).toBe("0/0");
});

it("sends an appeal once, in the person's words, and shows it waiting", async () => {
  await show(<Inbox open={false}/>);
  await show(<Inbox open/>);
  await tap("Appeal");
  expect((button("Send appeal") as HTMLButtonElement).disabled).toBe(true);
  await write("  It was a mistake ");
  answer = () => { throw new MemoryApiRequestError("The 20 days to appeal have passed", 409, "APPEAL_CLOSED"); };
  await tap("Send appeal");
  expect(text()).toContain("The 20 days to appeal have passed");
  expect(document.querySelector("textarea")!.value).toBe("  It was a mistake ");
  answer = () => ({ data: { ...strike, appealUntil: null, appeal: { at: ago(0), decision: null, decidedAt: null, note: null } } });
  await tap("Send appeal");
  expect(asked.at(-1)).toEqual({ path: "moderation/strikes/s1/appeal", method: "POST", body: { text: "It was a mistake" } });
  expect(text()).toContain("Your appeal is waiting for an answer");
  expect(button("Appeal")).toBeUndefined();
});

it("shows a labeler by its picture, handle and words, and its labels with the choices they really have", async () => {
  const did = "did:plc:crow";
  const label = (identifier: string, severity: string) => ({ identifier, severity, blurs: "none", defaultSetting: "warn", adultOnly: false, locales: [{ lang: "en", name: identifier, description: "" }] });
  answer = (path) => (path.startsWith("at/moderation/labelers")
    ? { labelers: [{ did, status: "ok", labelValues: ["porn"], definitions: [label("artisan", "inform"), label("scam", "alert"), label("quiet", "none")], profile: { name: "The Yard Crow", handle: "@crow.example", avatar: "https://cdn.example/crow.jpg", description: "Handcrafted labels" } }] }
    : { labelers: [{ did, name: `ATProto labeler ${did}`, enabled: true }], labels: [], globalLabels: [], adultContentEnabled: false });
  localStorage.setItem("paper-api-session", JSON.stringify({ token: "t2", expiresAt: "2999-01-01T00:00:00Z", user: { id: 2, webId: "https://pod.example/you" } }));
  await show(<LabelersPage/>);
  await vi.waitFor(() => expect(text()).toContain("@crow.example"));
  expect(document.querySelector("img")!.getAttribute("src")).toBe("https://cdn.example/crow.jpg");
  await act(async () => [...document.querySelectorAll("button")].find((one) => one.textContent?.includes("The Yard Crow"))!.click());
  expect(text()).toContain("Handcrafted labels");
  const choices = [...document.querySelectorAll("[role=radiogroup]")].map((group) => [group.getAttribute("aria-label"), [...group.querySelectorAll("button")].map((one) => `${one.textContent}${one.ariaChecked === "true" || one.getAttribute("aria-checked") === "true" ? "*" : ""}${one.disabled ? " locked" : ""}`).join(" ")]);
  expect(choices).toEqual([
    ["artisan", "Off Badge* Hide"],
    ["scam", "Off Warn* Hide"],
    ["quiet", "Off* Hide"],
    ["Adult content", "Off locked Warn locked Hide* locked"],
  ]);
});

it("offers to remove labelers that are gone, and only those", async () => {
  const labelers = ["builtin", "gone", "down", "fine"].map((name) => ({ did: `did:plc:${name}`, name, enabled: true, default: name === "builtin" }));
  answer = (path) => (path.startsWith("at/moderation/labelers")
    ? { labelers: labelers.map(({ did, name }) => ({ did, status: { builtin: "not_found", gone: "not_found", down: "unavailable", fine: "ok" }[name], definitions: [], labelValues: [] })) }
    : { labelers, labels: [], globalLabels: [], adultContentEnabled: false });
  await show(<LabelersPage/>);
  await vi.waitFor(() => expect(text()).toContain("no longer exist"));
  await tap("Remove");
  await vi.waitFor(() => expect(asked.find(({ method }) => method === "PATCH")?.body).toEqual({ labelers: { remove: ["did:plc:gone"] } }));
});

it("adds a labeler by its handle, and says why when there is none", async () => {
  const did = "did:plc:crow";
  let found: () => unknown = () => { throw new MemoryApiRequestError("none", 404, "NOT_A_LABELER"); };
  answer = (path, method) => {
    if (path.startsWith("at/moderation/labelers/find")) return found();
    if (path.startsWith("at/moderation/labelers")) return { labelers: [] };
    return { labelers: method === "PATCH" ? [{ did, name: "Crow", enabled: true }] : [], labels: [], globalLabels: [], adultContentEnabled: false };
  };
  const type = (words: string) => act(async () => {
    const field = document.querySelector<HTMLInputElement>('input[placeholder="@moderation.bsky.app"]')!;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, words);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const patched = () => asked.filter(({ method }) => method === "PATCH").map(({ body }) => body);
  await show(<LabelersPage/>);
  await vi.waitFor(() => expect(document.querySelector("input")).toBeTruthy());
  await type("crow");
  await tap("Subscribe");
  expect(text()).toContain("Enter the labeler’s handle");
  await type("@Crow.Example");
  await tap("Subscribe");
  await vi.waitFor(() => expect(text()).toContain("@crow.example is an account, but not a labeler."));
  found = () => { throw new MemoryApiRequestError("none", 404, "HANDLE_NOT_FOUND"); };
  await tap("Subscribe");
  await vi.waitFor(() => expect(text()).toContain("Nobody on Bluesky has the handle"));
  found = () => { throw new MemoryApiRequestError("down", 503, "LABELERS_UNAVAILABLE"); };
  await tap("Subscribe");
  await vi.waitFor(() => expect(text()).toContain("Couldn’t look up that handle"));
  expect(patched()).toEqual([]);
  found = () => ({ did, profile: null });
  await type("https://bsky.app/profile/crow.example?ref=x");
  await tap("Subscribe");
  await vi.waitFor(() => expect(patched()).toEqual([{ labelers: { add: [did] } }]));
  expect(asked.filter(({ path }) => path.includes("/find")).every(({ path }) => path.endsWith("find?handle=crow.example"))).toBe(true);
});

it("explores labelers, searches them, and subscribes only from the sheet that shows their labels", async () => {
  const did = "did:plc:newone";
  const item = { did, profile: { name: "Spoiler Droid", handle: "@droid.example", avatar: null, description: "Flags spoilers" }, likeCount: 245, labelCount: 1, labels: ["Spoiler"] };
  const patched = () => asked.filter(({ method }) => method === "PATCH").map(({ body }) => body);
  let down = true;
  answer = (path, method) => {
    if (path.startsWith("at/moderation/labelers/directory")) {
      if (down) throw new MemoryApiRequestError("down", 503, "LABELERS_UNAVAILABLE");
      return path.includes("q=zzz") ? { items: [], total: 0, cursor: null } : { items: [item], total: 1, cursor: null };
    }
    if (path.startsWith("at/moderation/labelers")) return { labelers: [{ did, status: "ok", labelValues: ["spoiler"], definitions: [], profile: item.profile }] };
    return { labelers: method === "PATCH" ? [{ did, name: null, enabled: true }] : [], labels: [], globalLabels: [], adultContentEnabled: false };
  };
  localStorage.setItem("paper-api-session", JSON.stringify({ token: "t3", expiresAt: "2999-01-01T00:00:00Z", user: { id: 3, webId: "https://pod.example/third" } }));
  await show(<LabelersPage/>);
  await vi.waitFor(() => expect(text()).toContain("Labelers couldn’t be read just now."));
  down = false;
  await tap("Try again");
  await vi.waitFor(() => expect(text()).toContain("245 likes · 1 label"));
  expect(text()).toContain("None yet.");
  const search = document.querySelector<HTMLInputElement>("input[type=search]")!;
  const type = (words: string) => act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(search, words);
    search.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await type("zzz");
  await vi.waitFor(() => expect(text()).toContain("No labeler matches “zzz”."));
  await type("");
  await vi.waitFor(() => expect(text()).toContain("Spoiler Droid"));
  await act(async () => [...document.querySelectorAll("button")].find((one) => one.textContent?.includes("Spoiler Droid"))!.click());
  await vi.waitFor(() => expect(document.querySelector("[role=dialog]")!.textContent).toContain("Flags spoilers"));
  expect(patched()).toEqual([]);
  expect(text()).toContain("None yet.");
  await act(async () => [...document.querySelectorAll<HTMLButtonElement>("[role=dialog] button")].find((one) => one.textContent === "Subscribe")!.click());
  await vi.waitFor(() => expect(patched()).toEqual([{ labelers: { add: [did] } }]));
  await vi.waitFor(() => expect(text()).not.toContain("None yet."));
});
