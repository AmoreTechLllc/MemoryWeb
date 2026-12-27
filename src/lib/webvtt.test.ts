import { expect, it } from "vitest";
import { languageName } from "./i18n/postLanguage";
import { clockTime, parseVtt } from "./webvtt";

it("reads cues with names, settings and markup, and leaves out what is none", () => {
  expect(parseVtt("\uFEFFWEBVTT - Title\r\n\r\nNOTE a note\r\n\r\nSTYLE\r\n::cue { color: red }\r\n\r\nintro\r\n00:01.000 --> 00:02.500 line:0\r\n<v Ann>Fish &amp; <i>chips</i></v>\r\nplease\r\n\r\n1:00:00.000 --> 1:00:01.000\r\nLate\r\n\r\n00:03.000 --> 00:04.000\r\n")).toEqual([
    { start: 1, end: 2.5, text: "Fish & chips\nplease" },
    { start: 3600, end: 3601, text: "Late" },
  ]);
  expect(parseVtt("")).toEqual([]);
});

it("names times and languages", () => {
  expect([clockTime(5.9), clockTime(75), clockTime(3671)]).toEqual(["0:05", "1:15", "1:01:11"]);
  expect([languageName("pt-BR"), languageName("not a tag")]).toEqual(["Brazilian Portuguese", "not a tag"]);
});
