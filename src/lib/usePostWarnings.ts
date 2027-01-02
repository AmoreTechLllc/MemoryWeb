import { useState } from "react";
import type { ContentSafetyFields, Reply, Post } from "./api/types";
import { useWarningDisplay } from "./contentLabelHooks";
import { checkMedia, useChecked } from "./mediaChecks";
import { closeMedia } from "./miniPlayer";
import { moderationView, revealState } from "./moderationView";
import { coveredKind } from "./warningCover";

type Warned = ContentSafetyFields & Pick<Post, "cw" | "cwKind" | "sensitive" | "sensitiveReason" | "mediaCheck"> & Partial<Pick<Post, "images" | "audio" | "moreAudio" | "video" | "slides" | "audioEmbed" | "linkCard" | "kind">> & Partial<Pick<Reply, "mediaKind">>;

/**
 * What of a post or reply is hidden right now, and the taps that open and close it. With media, everything hiding
 * it is one cover opened by one tap; what is locked stays shut whatever was tapped.
 */
export function usePostWarnings(given: Warned, keywordBlur = false) {
  const post = useChecked(given);
  const unchecked = post.mediaCheck;
  const { expandWarnings, veilSensitive, revealSpoilers } = useWarningDisplay(post);
  const view = moderationView(post);
  const kind = coveredKind(post);
  const [labelShown, setLabelShown] = useState(false);
  const [labelMediaShown, setLabelMediaShown] = useState(false);
  const [keywordShown, setKeywordShown] = useState(false);

  // The settings decide where a post starts, and again when they change.
  const autoReveal = !post.cw || expandWarnings || (post.cwKind === "spoiler" && revealSpoilers);
  const [revealed, setRevealed] = useState(autoReveal);
  const [lastAutoReveal, setLastAutoReveal] = useState(autoReveal);
  if (autoReveal !== lastAutoReveal) {
    setLastAutoReveal(autoReveal);
    setRevealed(autoReveal);
  }
  const autoShowMedia = !veilSensitive;
  const [mediaTapped, setMediaTapped] = useState(autoShowMedia);
  const [lastAutoShowMedia, setLastAutoShowMedia] = useState(autoShowMedia);
  if (autoShowMedia !== lastAutoShowMedia) {
    setLastAutoShowMedia(autoShowMedia);
    setMediaTapped(autoShowMedia);
  }

  // An earlier tap never outlasts a lock a refresh brings.
  const { labelOpen, covered, labelMedia, mediaOpen } = revealState(view, { label: labelShown, labelMedia: labelMediaShown, media: mediaTapped }, veilSensitive);
  const cwHidden = Boolean(post.cw) && (!revealed || view.locked);
  const keywordHidden = keywordBlur && (!keywordShown || view.mediaLocked);
  const mediaHidden = !mediaOpen || labelMedia !== null || keywordHidden;
  /** Nothing hides the media but that nobody has looked into it yet: it waits for the answer, with nothing to tap. */
  const checking = kind !== null && unchecked !== undefined && !cwHidden && !mediaHidden;
  const coverOn = kind !== null && (cwHidden || mediaHidden || checking);
  // Under a cover that hides several things, a tap opens what it can; locked, there is nothing left to open.
  const coverLocked = view.locked || (!cwHidden && view.mediaLocked);

  // What was popped out of the post is hidden with it.
  const hideMedia = () => closeMedia(post.video?.src, post.audio?.src, post.linkCard?.url, ...(post.slides ?? []).map((slide) => slide.video?.src), ...(post.moreAudio ?? []).map((audio) => audio.src));

  return {
    view,
    kind,
    labelOpen,
    covered,
    labelMedia,
    /** The author's warning still hides the text. */
    cwHidden,
    /** The author's warning opened by a setting: its line stays above the text. */
    cwByDefault: Boolean(post.cw) && autoReveal,
    sensitiveHidden: Boolean(post.sensitive) && !mediaOpen,
    /** What it may show, when that is why it is sensitive. */
    sensitiveReason: post.sensitiveReason,
    checking,
    /** Has the media looked into, when it comes near the screen, until the returned function says that it left. */
    check: () => (unchecked === undefined ? undefined : checkMedia(unchecked)),
    keywordHidden,
    coverOn,
    coverLocked,
    /** Opened by the reader (or a setting), and can be covered again. */
    canCover: kind !== null && !coverOn && (Boolean(post.cw) || veilSensitive || view.media !== null || keywordBlur),
    /** The author's warning is open over media that stays locked, so the words need their own way back. */
    onlyWordsOpen: coverOn && Boolean(post.cw) && !cwHidden && !autoReveal,
    openLabel: () => setLabelShown(true),
    closeLabel: () => {
      hideMedia();
      setLabelShown(false);
    },
    toggleCw: () => {
      if (revealed) hideMedia();
      setRevealed(!revealed);
    },
    reveal: () => {
      if (coverLocked) return;
      setRevealed(true);
      setMediaTapped(true);
      setLabelMediaShown(true);
      setKeywordShown(true);
    },
    cover: () => {
      hideMedia();
      if (post.cw) setRevealed(false);
      if (veilSensitive) setMediaTapped(false);
      setLabelMediaShown(false);
      setKeywordShown(false);
    },
  };
}

export type PostWarnings = ReturnType<typeof usePostWarnings>;
