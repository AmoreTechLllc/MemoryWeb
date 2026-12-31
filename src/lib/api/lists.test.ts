// @vitest-environment jsdom
import { expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ asked: [] as string[], answer: [] as ((people: number) => void)[] }));
vi.mock("./client", async (original) => ({
  ...(await original<object>()),
  apiRequest: (path: string, init?: RequestInit) => {
    api.asked.push(`${path} ${String(init?.body)}`);
    return new Promise((resolve) => api.answer.push((memberCount) => resolve({ data: { id: path.split("/")[2], uri: `https://pod.example/me/data/people-lists/${path.split("/")[2]}`, atprotoUri: null, name: "Friends", description: null, isPublic: false, memberCount, people: [] } })));
  },
}));
const { saveApiSession } = await import("./session");
const { changeListPeople } = await import("./lists");
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const signIn = (id: number) => saveApiSession({ token: `t-${id}`, expiresAt: new Date(Date.now() + 3_600_000).toISOString(), user: { id, name: "Me", webId: `https://pod.example/${id}` } } as unknown as Parameters<typeof saveApiSession>[0]);
const add = (list: string, id: string) => changeListPeople(list, { add: [{ id, handle: null }] });

it("sends changes to one list one after another, and to another list meanwhile", async () => {
  signIn(1);
  const [first, second, other] = [add("1", "did:plc:a"), add("1", "did:plc:b"), add("2", "did:plc:c")];
  await settle();
  expect(api.asked.map((asked) => asked.split(" ")[0])).toEqual(["lists/mine/1/people", "lists/mine/2/people"]);
  api.answer[0]!(1);
  api.answer[1]!(1);
  await first;
  await other;
  await settle();
  expect(api.asked[2]).toContain("did:plc:b");
  api.answer[2]!(2);
  expect((await second).memberCount).toBe(2);
});

it("doesn't send a change that was waiting when someone else signs in", async () => {
  signIn(1);
  const before = api.asked.length;
  const [first, second] = [add("3", "did:plc:a"), add("3", "did:plc:b")].map((change) => change.catch((error: Error) => error.message));
  await settle();
  signIn(2);
  api.answer[before]!(1);
  expect(await Promise.all([first, second])).toEqual(["Another account signed in", "Another account signed in"]);
  expect(api.asked).toHaveLength(before + 1);
});
