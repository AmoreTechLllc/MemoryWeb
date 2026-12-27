import { expect, test } from "vitest";
import { comesThroughPipeline, RETRY_AFTER_MS, retryDelay } from "./mediaRetry";

const proxied = "https://media.example/media/proxy/c2ln/aHR0cHM6Ly9hLmV4YW1wbGU?variant=thumbnail";

test("a file our pipeline is still fetching is asked for again, then given up", () => {
  expect([1, 2, 3, 4].map((failures) => retryDelay(proxied, failures))).toEqual([...RETRY_AFTER_MS, null]);
});

test("any other file that fails is not asked for again", () => {
  for (const src of ["https://cdn.bsky.app/img/a", "https://a.example/?x=https://b.example/media/proxy/", "/media/proxy/a", ""]) {
    expect(comesThroughPipeline(src)).toBe(false);
    expect(retryDelay(src, 1)).toBeNull();
  }
});
