import { afterEach, expect, it, vi } from "vitest";
import { followCaptions, tooLongForBluesky } from "./clipCaptions";

const answers: Array<{ status: number; body: unknown } | Error> = [];
const asked: string[] = [];
vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
  asked.push(`${init?.method ?? "GET"} ${new URL(url).pathname}`);
  const answer = answers.shift()!;
  if (answer instanceof Error) throw answer;
  return new Response(JSON.stringify(answer.body), { status: answer.status });
});
afterEach(() => { answers.length = 0; asked.length = 0; });

const job = (status: string, more = {}) => ({ status: 200, body: { id: "job.sig", status, progress: 0, language: null, vtt: null, ...more } });

it("follows captions until they are there, over a moment without a connection", async () => {
  answers.push(job("waiting"), new Error("offline"), job("working", { progress: 0.5 }), job("done", { language: "en", vtt: "WEBVTT\n" }));
  const told: number[] = [];
  const done = await followCaptions("up 1", "en", new AbortController().signal, ({ progress }) => told.push(progress), 1);
  expect(done).toMatchObject({ language: "en", vtt: "WEBVTT\n" });
  expect(told).toEqual([0, 0, 0.5]);
  expect(asked[0]).toBe("POST /v1/media/uploads/up%201/captions/make");
  expect(asked[1]).toBe("GET /v1/media/uploads/up%201/captions/make/job.sig");
});

it("ends with the server's own words, and when the person stops it", async () => {
  answers.push({ status: 422, body: { error: { message: "There is no sound to make captions from", code: "X" } } });
  await expect(followCaptions("u", undefined, new AbortController().signal, () => undefined, 1)).rejects.toThrow("There is no sound");
  answers.push(job("working"), job("failed"));
  await expect(followCaptions("u", undefined, new AbortController().signal, () => undefined, 1)).rejects.toThrow("couldn’t be made");
  answers.push(job("waiting"));
  const stop = new AbortController();
  await expect(followCaptions("u", undefined, stop.signal, () => stop.abort(new Error("stopped")), 5)).rejects.toThrow();
  expect(asked.filter((entry) => entry.startsWith("GET"))).toHaveLength(1);
});

it("knows what is more than Bluesky takes", () => {
  const cue = { start: 0, end: 1, text: "x".repeat(67) };
  expect([tooLongForBluesky(Array(199).fill(cue)), tooLongForBluesky(Array(201).fill(cue))]).toEqual([false, true]);
});
