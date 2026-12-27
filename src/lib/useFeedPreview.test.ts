import { expect, it } from "vitest";
import { readInTurn } from "./useFeedPreview";

it("reads what several tiles need only once, also for those that had to wait their turn", async () => {
  const reads: string[] = [];
  const load = (key: string) => ({
    key,
    load: async () => {
      reads.push(key);
      await new Promise((done) => setTimeout(done, 5));
      return { posts: [key] };
    },
  });
  const answers = await Promise.all(["a", "b", "c", "d", "e", "f"].flatMap((feed) => [
    readInTurn(load(`test:${feed}`), () => true),
    readInTurn(load("test:trends"), () => true),
  ]));
  expect(reads.filter((key) => key === "test:trends")).toHaveLength(1);
  expect(reads).toHaveLength(7);
  expect(answers.filter((answer) => answer?.posts[0] === "test:trends")).toHaveLength(6);
});

it("reads nothing for a tile that has left the screen", async () => {
  let reads = 0;
  expect(await readInTurn({ key: "test:gone", load: async () => { reads += 1; return { posts: [1] }; } }, () => false)).toBeNull();
  expect(reads).toBe(0);
});
