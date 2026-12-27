import { expect, it } from "vitest";
import { captionsFor, captionsOn, pickCaptions } from "./captions";

const track = (language: string, kind: TextTrackKind = "subtitles") => ({ kind, language, label: language });

it("takes the captions in the reader's language, else the video's first", () => {
  const tracks = [track("", "metadata"), track("ja"), track("pt-BR"), track("en")];
  expect(pickCaptions(tracks, ["en-US"])?.language).toBe("en");
  expect(pickCaptions(tracks, ["pt-PT", "en"])?.language).toBe("pt-BR");
  expect(pickCaptions(tracks, ["de"])?.language).toBe("ja");
  expect(pickCaptions([track("", "metadata")], ["en"])).toBeUndefined();
});

it("goes with a muted video until the reader chooses", () => {
  expect([captionsOn("", true), captionsOn("", false), captionsOn("on", false), captionsOn("off", true)]).toEqual([true, false, true, false]);
});

it("gives a post's captions in the reader's language", () => {
  const captions = [{ language: "en", url: "/en" }, { language: "de", url: "/de" }];
  expect(captionsFor(captions, ["de-AT"])).toMatchObject({ url: "/de", label: "German" });
  expect(captionsFor(captions, ["ja"])?.url).toBe("/en");
  expect(captionsFor(undefined, ["en"])).toBeUndefined();
});
