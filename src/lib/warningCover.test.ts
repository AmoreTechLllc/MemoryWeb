// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { LabelView } from "./moderationView";
import { coveredKind, isSpoilerWarning, mediaTag, warningCover, type CoverCauses } from "./warningCover";

const image = { src: "https://a.example/1.png" };
const label = (over: Partial<LabelView> = {}): NonNullable<CoverCauses["label"]> => ({
  view: { reason: { kind: "label", action: "blur-media", label: "graphic-media" }, noOverride: false, adultLocked: false, ...over },
  name: "Graphic media", description: "Violent or bloody imagery.", by: "Bluesky Moderation",
});

describe("what the cover stands in for", () => {
  it("knows every kind of media, pictures before audio before a link", () => {
    expect(coveredKind({ kind: "photo", images: [image] })).toBe("photo");
    expect(coveredKind({ kind: "photo", images: [image, image] })).toBe("carousel");
    expect(coveredKind({ kind: "gif", images: [image] })).toBe("gif");
    expect(coveredKind({ kind: "video", images: [image], audio: { src: "https://a.example/1.mp3" } })).toBe("video");
    expect(coveredKind({ mediaKind: "video", images: [image] })).toBe("video");
    expect(coveredKind({ kind: "audio", audio: { src: "https://a.example/1.mp3" } })).toBe("audio");
    expect(coveredKind({ kind: "link", linkCard: { url: "https://a.example", domain: "a.example", title: "A" } })).toBe("link");
    expect(coveredKind({ kind: "text" })).toBeNull();
    expect(mediaTag("carousel", { images: [image, image, image] })).toBe("3 photos");
    expect(mediaTag("video", { duration: "0:43" })).toBe("Video · 0:43");
    expect(mediaTag("photo", {})).toBeNull();
  });
});

describe("the cover's words", () => {
  it("is absent when nothing hides the media", () => expect(warningCover("photo", {})).toBeNull());

  it("names the reason in words that fit the media", () => {
    expect(warningCover("video", { sensitive: true, sensitiveReason: "injury" })).toMatchObject({ chip: "Sensitive", lead: "This video may show", subject: "Injury" });
    expect(warningCover("audio", { sensitive: true, sensitiveReason: "shouting" })).toMatchObject({ lead: "This audio may contain", subject: "Shouting" });
    // Neither network gives a reason, so the cover doesn't pretend to know one.
    expect(warningCover("gif", { sensitive: true })).toMatchObject({ lead: "The author marked this GIF as sensitive.", subject: null });
    expect(warningCover("photo", { sensitive: true, sensitiveReason: "Hidden preview: marked as sensitive by its author." })).toMatchObject({ lead: "Hidden preview: marked as sensitive by its author.", subject: null });
  });

  it("puts the author's warning and the sensitive mark on one cover", () => {
    expect(warningCover("photo", { cw: "Kitchen accident", sensitive: true, sensitiveReason: "injury" })).toMatchObject({ tone: "warning", chip: "Content warning · Injury", lead: "Kitchen accident" });
    expect(warningCover("photo", { cw: "Final ten laps", cwKind: "spoiler", cwSubject: "NASCAR" })).toMatchObject({ tone: "spoiler", chip: "Spoiler", lead: "Final ten laps", subject: "NASCAR" });
  });

  it("reads an author's own spoiler line as a spoiler, and nothing else", () => {
    for (const cw of ["Spoiler", "spoilers for Dune", "[Spoiler] ending"]) expect(isSpoilerWarning(cw, undefined)).toBe(true);
    for (const cw of ["Spoiled food", "no spoilers", undefined]) expect(isSpoilerWarning(cw, undefined)).toBe(false);
  });

  it("names a label and who applied it, alone or beside a warning", () => {
    expect(warningCover("photo", { sensitive: true, label: label() })).toMatchObject({ chip: "Graphic media", lead: "Violent or bloody imagery.", by: "Labeled by Bluesky Moderation", locked: false });
    expect(warningCover("photo", { cw: "Protest footage", label: label() })).toMatchObject({ chip: "Content warning · Graphic media", lead: "Protest footage", by: "Labeled by Bluesky Moderation" });
  });

  it("shows a lock only when a tap can open nothing", () => {
    const locked = { label: label({ noOverride: true, adultLocked: true }) };
    expect(warningCover("photo", locked, true)).toMatchObject({ icon: "lock", locked: true, adultLocked: true });
    // The author's warning still opens to the text; the media stays locked after.
    expect(warningCover("photo", { ...locked, cw: "Nude study" }, false)).toMatchObject({ icon: "warning", locked: false, adultLocked: false });
  });

  it("covers what a keyword filter blurs", () => expect(warningCover("link", { keyword: "election" })).toMatchObject({ tone: "filter", lead: "Hidden by your keyword filter", subject: "election" }));
});
