import { expect, test } from "vitest";
import { apiBaseUrl } from "./client";

test("Memory answers where it is configured, and on this computer otherwise", () => {
  expect(apiBaseUrl("https://memory.example/", "https://paper.example")).toBe("https://memory.example");
  expect(apiBaseUrl(" ", "https://paper.example")).toBe("http://localhost:8794");
  expect(apiBaseUrl(undefined, undefined)).toBe("http://localhost:8794");
});

test('"/" is Paper\'s own address', () => {
  expect(apiBaseUrl("/", "https://paper.example")).toBe("https://paper.example");
});
