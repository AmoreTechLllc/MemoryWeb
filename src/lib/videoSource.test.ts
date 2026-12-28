import { expect, it, vi } from "vitest";
import { claimPlayback, hushPlayback, releasePlayback, startsSharp } from "./videoSource";

const element = (muted: boolean) => ({ muted, pause: vi.fn() }) as unknown as HTMLMediaElement & { pause: ReturnType<typeof vi.fn> };

it("lets an episode go on while silent videos start by themselves, and stops it for one with sound", () => {
  const episode = element(false);
  const first = element(true);
  const second = element(true);
  claimPlayback(episode, { apart: true });
  claimPlayback(first);
  claimPlayback(second);
  expect(first.pause).toHaveBeenCalled();
  expect(episode.pause).not.toHaveBeenCalled();
  second.muted = false;
  claimPlayback(second);
  expect(episode.pause).toHaveBeenCalledOnce();
  expect(second.pause).not.toHaveBeenCalled();
  releasePlayback(second);
});

it("lets a silent mini player go on beside a silent video, and hushes what is heard", () => {
  const mini = element(true);
  const inline = element(true);
  claimPlayback(mini, { apart: true });
  claimPlayback(inline);
  expect(mini.pause).not.toHaveBeenCalled();
  mini.muted = false;
  claimPlayback(mini, { apart: true });
  expect(inline.pause).not.toHaveBeenCalled();
  hushPlayback();
  expect(mini.pause).toHaveBeenCalledOnce();
});

it("starts sharp, except where data is saved or the connection is slow", () => {
  expect([undefined, {}, { effectiveType: "4g" }].map((connection) => startsSharp(connection))).toEqual([true, true, true]);
  expect([{ saveData: true }, { effectiveType: "3g" }, { effectiveType: "4g", saveData: true }].map((connection) => startsSharp(connection))).toEqual([false, false, false]);
});
