import { currentLanguage } from "../../lib/i18n/language";
import { changeEntry, savingFor } from "../../lib/deviceAccounts";
import { languageName, postLanguages, rememberPostLanguage, startingPostLanguage } from "../../lib/i18n/postLanguage";
import { plural, t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Router } from "framework7/types";
import Avatar from "../../components/ui/Avatar";
import Icon from "../../components/ui/Icon";
import Screen from "../../components/Screen";
import { designPhoto } from "../../lib/designAssets";
import { asTag } from "../../lib/hashtags";
import { goBackToOpener } from "../../lib/nav";
import { getPlatform } from "../../lib/platform";
import { posts } from "../../mocks/posts";
import { rememberedPost } from "../../lib/api/feed";
import { actorImageUrl, currentProfileHandle, currentProfileName, useCurrentProfile } from "../../lib/api/profile";
import { editPost, fetchPostSource, publishPost, attachGif, describeUpload, uploadMedia, type Audience, type PostSource } from "../../lib/api/publish";
import PostedMedia from "./PostedMedia";
import { AltTextSheet } from "./AltTextSheet";
import { AttachmentPreview } from "./AttachmentPreview";
import PreviewSlides from "./PreviewSlides";
import { COMMENT_LIMIT, COMMENT_PICTURES, isInCommunity } from "../../lib/community";
import { ATTACHMENT_LIMIT, blueskyLeavesOut, isGif, pickerTypes, takeFiles, type AttachmentKind } from "./attachments";
import { GifPanel } from "./GifPanel";
import { CaptionsSheet } from "./CaptionsSheet";
import { useClipCaptions } from "./clipCaptions";
import SecondLookDialog, { type SecondLook } from "./SecondLook";
import { CHECK_OFF, readBeforePosting, useOwnAi } from "../../lib/ai/ownAi";
import { warmTunnel } from "../../lib/tunnel";
import { MemoryApiRequestError } from "../../lib/api/client";
import { dropCaptions, saveCaptions } from "../../lib/api/clipCaptions";
import { reportUse, type KlipyGif } from "../../lib/klipy";
import { incomingText, outgoingText, type FormatMark, type FormatRange } from "../../lib/postText";
import { setSettingEnabled, useSettingEnabled, useStoredSetting } from "../../lib/settings";
import { toast as shellToast } from "../../lib/toast";
import { claimPlayback, hushPlayback } from "../../lib/videoSource";
import { bottomBar } from "../../lib/bottomBar";
import { named } from "../../lib/i18n/named";
import { knownLimit, nextLimit, outgoingLimits, QUOTE_LIMITS, REPLY_LIMITS } from "../../lib/postLimits";

const audiences: Array<{ label: string; icon: string; value: Audience }> = [
  { label: t`Public`, icon: "globe", value: "public" },
  { label: t`Followers`, icon: "users-three", value: "followers" },
  { label: t`Mentioned`, icon: "at", value: "mentioned" },
];
const POST_LIMIT = 500;
/** Bluesky's own limit, for what is written under a Bluesky post. */
const BLUESKY_LIMIT = 300;
const musicServiceColors: Record<string, string> = {
  Spotify: "#1db954",
  "Apple Music": "#fa2d48",
  SoundCloud: "#ff5500",
  "YouTube Music": "#ff0033",
};

function MusicServiceIcon({ service, size = 13, color = "currentColor" }: { service: string; size?: number; color?: string }) {
  const serviceIcon = service === "All" ? "waveform" : service === "Spotify" ? "spotify-logo" : service === "Apple Music" ? "apple-logo" : service === "SoundCloud" ? "soundcloud-logo" : "youtube-logo";
  return <span style={{ color }}><Icon name={serviceIcon} size={size} filled={service !== "All"} phosphor /></span>;
}
const trackArtHues: Record<string, number> = {
  "Sea Change": 208,
  Teardrop: 260,
  "An Ending (Ascent)": 32,
  "Shingle Street": 18,
  Nightswimming: 150,
  Dungeness: 96,
};
const emojiCategories = [
  { id: "recent", icon: "history", items: "\u{1F600}\u{1F602}\u{1F60D}\u{1F62D}\u{1F914}\u{1F60E}\u{1F44D}\u{2764}\u{2728}" },
  { id: "faces", icon: "mood", items: "\u{1F600}\u{1F602}\u{1F923}\u{1F60D}\u{1F970}\u{1F618}\u{1F60E}\u{1F62D}\u{1F60A}\u{1F605}\u{1F914}\u{1F643}\u{1F634}\u{1F929}\u{1F60C}\u{1F973}" },
  { id: "animals", icon: "pets", items: "\u{1F408}\u{1F431}\u{1F436}\u{1F415}\u{1F98A}\u{1F43B}\u{1F435}\u{1F43C}\u{1F981}\u{1F42E}\u{1F984}\u{1F40D}\u{1F422}\u{1F419}\u{1F41D}\u{1F33F}" },
  { id: "food", icon: "lunch_dining", items: "\u{2615}\u{1F370}\u{1F353}\u{1F34E}\u{1F34C}\u{1F355}\u{1F354}\u{1F35C}\u{1F36A}\u{1F36B}\u{1F950}\u{1F32E}\u{1F37F}\u{1F377}\u{1F37A}\u{1F9C1}" },
  { id: "travel", icon: "flight", items: "\u{2708}\u{1F697}\u{1F68C}\u{1F6B2}\u{1F3D6}\u{1F30A}\u{2600}\u{1F319}\u{1F308}\u{1F3D4}\u{1F3D5}\u{1F3DD}\u{1F680}\u{1F6A2}\u{1F681}\u{1F3E1}" },
  { id: "objects", icon: "lightbulb", items: "\u{1F4A1}\u{1F4DA}\u{1F4F7}\u{1F3A7}\u{1F3AC}\u{1F4BB}\u{1F4F1}\u{1F4E6}\u{1F4DD}\u{1F4CC}\u{1F4A5}\u{1F525}\u{1F389}\u{1F4AF}\u{1F4B0}\u{1F512}" },
];

type VoiceClip = { url: string; duration: number; mimeType: string; file: File };
/** A file from the device, or a GIF of Klipy's, which stays there. */
type ChosenMedia = { url: string; name: string; alt: string; kind: AttachmentKind } & ({ file: File; klipy?: undefined } | { klipy: KlipyGif; file?: undefined });

function formatDuration(seconds: number) {
  const wholeSeconds = Math.max(0, Math.floor(seconds));
  return `${Math.floor(wholeSeconds / 60)}:${String(wholeSeconds % 60).padStart(2, "0")}`;
}

function renderFormattedText(value: string, ranges: FormatRange[]) {
  const segments: Array<{ text: string; mark: FormatMark | "" }> = [];
  for (let index = 0; index < value.length;) {
    const mark = ranges.find((range) => index >= range.start && index < range.end)?.mark ?? "";
    let end = index + 1;
    while (end < value.length && (ranges.find((range) => end >= range.start && end < range.end)?.mark ?? "") === mark) end++;
    segments.push({ text: value.slice(index, end), mark });
    index = end;
  }
  return segments.flatMap(({ text: segment, mark }, index) => {
    if (!mark) {
      const parts = segment.split(/(https?:\/\/[^\s]+|(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/[^\s]*)?|#[A-Za-z0-9_]+|@[A-Za-z0-9_.-]+)/gi);
      return parts.map((part, partIndex) => {
        const isUrl = /^https?:\/\//i.test(part) || /^(?:[a-z0-9-]+\.)+[a-z]{2,}/i.test(part);
        const isTag = /^[#@]/.test(part);
        return <span key={`${index}-${partIndex}`} className={isUrl ? "text-accent underline underline-offset-2" : isTag ? "text-accent" : ""}>{part}</span>;
      });
    }
    const className = mark === "Spoiler" ? "rounded px-[3px]" : mark === "Link" ? "text-accent underline underline-offset-2" : "";
    const style = mark === "B" ? { fontWeight: 700 } : mark === "I" ? { fontStyle: "italic" } : mark === "U" ? { textDecoration: "underline", textUnderlineOffset: "2px" } : mark === "Spoiler" ? { background: "var(--chip)", boxShadow: "inset 0 -1px 0 var(--ink2)" } : undefined;
    return <span key={index} className={className} style={style}>{segment}</span>;
  });
}

function renderFormattedHtml(value: string, ranges: FormatRange[]) {
  const escapeHtml = (text: string) => text.replace(/[&<>]/g, (character) => {
    if (character === "&") return "&amp;";
    if (character === "<") return "&lt;";
    return "&gt;";
  });
  const span = (text: string, style: string) => `<span style="${style}">${escapeHtml(text)}</span>`;
  let html = "";

  for (let index = 0; index < value.length;) {
    const mark = ranges.find((range) => index >= range.start && index < range.end)?.mark ?? "";
    let end = index + 1;
    while (end < value.length && (ranges.find((range) => end >= range.start && end < range.end)?.mark ?? "") === mark) end++;
    const segment = value.slice(index, end);

    if (mark) {
      const styles: Record<FormatMark, string> = {
        B: "font-weight:700",
        I: "font-style:italic",
        U: "text-decoration:underline;text-underline-offset:2px",
        Spoiler: "border-radius:3px;background:var(--chip);box-shadow:inset 0 -1px 0 var(--ink2)",
        Link: "color:var(--accent);text-decoration:underline;text-underline-offset:2px",
      };
      html += span(segment, styles[mark]);
    } else {
      const parts = segment.split(/(https?:\/\/[^\s]+|(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/[^\s]*)?|#[A-Za-z0-9_]+|@[A-Za-z0-9_.-]+)/gi);
      html += parts.map((part) => {
        const isUrl = /^https?:\/\//i.test(part) || /^(?:[a-z0-9-]+\.)+[a-z]{2,}/i.test(part);
        const isTag = /^[#@]/.test(part);
        if (isUrl) return span(part, "color:var(--accent);text-decoration:underline;text-underline-offset:2px");
        if (isTag) return span(part, "color:var(--accent)");
        return escapeHtml(part);
      }).join("");
    }

    index = end;
  }

  return html;
}

/** The editor's text: its line breaks are the "\n" in it, and the <br> that keeps an empty last line open isn't one. */
function readEditorText(node: Node): string {
  const read = (current: Node): string => current.nodeName === "BR" ? "\n" : current.nodeType === Node.TEXT_NODE ? current.nodeValue ?? "" : Array.from(current.childNodes, read).join("");
  const value = read(node).replace(/\r\n?/g, "\n");
  return node.lastChild?.nodeName === "BR" ? value.slice(0, -1) : value;
}

/** An empty last line is only shown, and can only be typed on, with a <br> after it. */
const editorHtml = (text: string, ranges: FormatRange[]) => renderFormattedHtml(text, ranges) + (text.endsWith("\n") ? "<br>" : "");

/** How far into the text the selection reaches: its start and its end. */
function readSelection(root: HTMLElement): { start: number; end: number } | null {
  const selection = window.getSelection();
  if (!selection?.rangeCount || !selection.focusNode || !root.contains(selection.focusNode)) return null;
  const range = selection.getRangeAt(0);
  const before = document.createRange();
  before.selectNodeContents(root);
  before.setEnd(range.startContainer, range.startOffset);
  const start = before.toString().length;
  return { start, end: start + range.toString().length };
}

function readCaretOffset(root: HTMLElement) {
  return readSelection(root)?.end ?? null;
}

function restoreCaretOffset(root: HTMLElement, offset: number) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let remaining = offset;
  let node = walker.nextNode();
  while (node) {
    const length = node.textContent?.length ?? 0;
    if (remaining <= length) {
      const range = document.createRange();
      range.setStart(node, remaining);
      range.collapse(true);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      return;
    }
    remaining -= length;
    node = walker.nextNode();
  }
  root.focus();
}

const readDataUrl = (file: File) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result));
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(file);
});

export default function ComposePage({ f7route }: { f7route: Router.Route }) {
  // "Post to" on a hashtag's timeline starts the post with that hashtag.
  const [text, setText] = useState(() => {
    const name = (new URL(f7route.url, window.location.origin).searchParams.get("tag") ?? "").trim().replace(/^[#＃]/, "");
    const tag = asTag(name);
    return tag ? `#${name.toLocaleLowerCase() === tag ? name : tag} ` : "";
  });
  const [media, setMedia] = useState<ChosenMedia[]>([]);
  const [pollOpen, setPollOpen] = useState(false);
  const [pollQuestion, setPollQuestion] = useState("");
  const [pollOptions, setPollOptions] = useState(["", ""]);
  const [warningOpen, setWarningOpen] = useState(false);
  const [warningText, setWarningText] = useState("");
  const [warningKind, setWarningKind] = useState<"cw" | "spoiler" | "inline" | "">("");
  const [sensitive, setSensitive] = useState(false);
  const [mediaPreviewRevealed, setMediaPreviewRevealed] = useState(false);
  const [activePanel, setActivePanel] = useState<"" | "gif" | "music" | "voice" | "warn" | "emoji">("");
  const [gateOpen, setGateOpen] = useState(false);
  const [emojiSearch, setEmojiSearch] = useState("");
  const [emojiCategory, setEmojiCategory] = useState("recent");
  const [musicSearch, setMusicSearch] = useState("");
  const [musicService, setMusicService] = useState("All");
  const [selectedTrack, setSelectedTrack] = useState<{ title: string; sub: string; service: string } | null>(null);
  const [recordingVoice, setRecordingVoice] = useState(false);
  const [pausedVoice, setPausedVoice] = useState(false);
  const [voiceClip, setVoiceClip] = useState<VoiceClip | null>(null);
  const [voiceDuration, setVoiceDuration] = useState(0);
  const [recordingError, setRecordingError] = useState("");
  const [formatOpen, setFormatOpen] = useState(false);
  const [activeFormat, setActiveFormat] = useState<FormatMark | "">("");
  const [keyboardLayer, setKeyboardLayer] = useState<"abc" | "123" | "sym">("abc");
  const [keyboardShift, setKeyboardShift] = useState(false);
  const [formatRanges, setFormatRanges] = useState<FormatRange[]>([]);
  const [leavePrompt, setLeavePrompt] = useState(false);
  const [altPrompt, setAltPrompt] = useState(false);
  /** What the person's own AI thinks the post may come across as, until they decide. */
  const [secondLook, setSecondLook] = useState<SecondLook | null>(null);
  /** The post as it stands, to tell whether it changed while it was read; null once the page is left. */
  const standing = useRef<(() => string) | null>(null);
  /** The address of the file whose alt text is being written. */
  const [describing, setDescribing] = useState("");
  /** Editing a post: new descriptions of its files, by file. */
  const [postedAlts, setPostedAlts] = useState<Record<string, string>>({});
  const [toast, setToast] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const gifInput = useRef<HTMLInputElement>(null);
  const voiceFileInput = useRef<HTMLInputElement>(null);
  const textInput = useRef<HTMLDivElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const voiceStreamRef = useRef<MediaStream | null>(null);
  const voiceChunksRef = useRef<Blob[]>([]);
  const voiceTimerRef = useRef<number | null>(null);
  const voiceStartedAtRef = useRef(0);
  const voiceElapsedRef = useRef(0);
  const attachRecordingRef = useRef(false);
  const voiceUrlRef = useRef<string | null>(null);
  const renderedFormatRanges = useRef<string | null>(null);
  const [caretOffset, setCaretOffset] = useState(text.length);
  const isAndroid = getPlatform() === "android";
  const useNativeKeyboard = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
    || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const [keyboardInset, setKeyboardInset] = useState(0);
  useEffect(() => {
    if (!useNativeKeyboard || !window.visualViewport) return;

    const viewport = window.visualViewport;
    const updateKeyboardInset = () => {
      const inset = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
      setKeyboardInset(inset > 40 ? inset : 0);
    };

    updateKeyboardInset();
    viewport.addEventListener("resize", updateKeyboardInset);
    viewport.addEventListener("scroll", updateKeyboardInset);
    window.addEventListener("resize", updateKeyboardInset);
    return () => {
      viewport.removeEventListener("resize", updateKeyboardInset);
      viewport.removeEventListener("scroll", updateKeyboardInset);
      window.removeEventListener("resize", updateKeyboardInset);
    };
  }, [useNativeKeyboard]);
  const returnToKeyboard = () => {
    setActivePanel("");
    textInput.current?.focus();
  };
  const openAccessoryPanel = (panel: "gif" | "music" | "voice" | "warn" | "emoji") => {
    setFormatOpen(false);
    setActivePanel(panel);
    textInput.current?.blur();
  };
  const chooseWarning = (kind: "cw" | "spoiler" | "inline") => {
    if (warningKind === kind) {
      setWarningKind("");
      setWarningOpen(false);
      setWarningText("");
      if (kind === "inline") setActiveFormat("");
      return;
    }
    setWarningKind(kind);
    setWarningOpen(true);
    setGateOpen(false);
    setWarningText("");
    // A spoiler veils its media too; the media switch is otherwise the author's own choice, kept as it is.
    if (kind === "spoiler") {
      setSensitive(true);
      setMediaPreviewRevealed(false);
    }
    if (kind === "inline") setActiveFormat("Spoiler");
  };
  const [audienceIndex, setAudienceIndex] = useState(0);
  const [previewOpened, setPreviewOpened] = useState(false);
  const [dismissedLink, setDismissedLink] = useState("");
  const replyDefault = knownLimit(REPLY_LIMITS, useStoredSetting("paper-reply-default", "Anyone"));
  const quoteDefault = knownLimit(QUOTE_LIMITS, useStoredSetting("paper-quote-default", "Anyone"));
  const { session, profile } = useCurrentProfile();
  const [canReply, setCanReply] = useState(replyDefault);
  const [lastReplyDefault, setLastReplyDefault] = useState(replyDefault);
  if (replyDefault !== lastReplyDefault) {
    setLastReplyDefault(replyDefault);
    setCanReply(replyDefault);
  }
  const [canQuote, setCanQuote] = useState(quoteDefault);
  const [lastQuoteDefault, setLastQuoteDefault] = useState(quoteDefault);
  if (quoteDefault !== lastQuoteDefault) {
    setLastQuoteDefault(quoteDefault);
    setCanQuote(quoteDefault);
  }
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [livePreview, setLivePreview] = useState(true);
  const [keepUnsent, setKeepUnsent] = useState(true);
  const altNag = useSettingEnabled("alt-nag", true);
  const ownAi = useOwnAi();
  const checksPosts = !useSettingEnabled(CHECK_OFF);
  const [hashtagInsights, setHashtagInsights] = useState(true);
  const [suggestionStyle, setSuggestionStyle] = useState<"Strip" | "List">("Strip");
  const [multipleChoices, setMultipleChoices] = useState(false);
  const [pollDuration, setPollDuration] = useState("1 day");
  const composeParams = new URL(f7route.url, window.location.origin).searchParams;
  const replyToId = composeParams.get("replyTo");
  const quoteToId = composeParams.get("quoteTo");
  const parentId = replyToId ?? quoteToId;
  /** The person's own post that is being changed, by its address, and as it was written once that is read. */
  const editUri = composeParams.get("edit");
  // A post being edited starts with its own, which can be none.
  const [postLanguage, setPostLanguage] = useState<string | null>(() => (editUri ? null : startingPostLanguage()));
  const [source, setSource] = useState<PostSource | null>(null);
  const [sourceFailed, setSourceFailed] = useState("");
  const [sourceTry, setSourceTry] = useState(0);
  const unchanged = useRef("");
  /** The account and post the composer holds the words of. */
  const readFor = useRef("");
  // A sample post, or a live post (its id is its address) already loaded by the feed or a thread.
  const parent = parentId ? posts.find((post) => post.id === parentId) ?? rememberedPost(parentId) : undefined;
  const isReply = !!replyToId && !!parent;
  const isQuote = !isReply && !!quoteToId && !!parent;
  const characterCount = Array.from(text).length;
  // A longer post, written in another app, can be changed without having to shorten it.
  /** A comment on a post in a community, which has limits of its own. */
  const isComment = (isReply && isInCommunity(parent?.live?.uri)) || isInCommunity(editUri || undefined);
  const characterLimit = isComment ? COMMENT_LIMIT : parent?.live?.source === "atproto" || source?.network === "atproto" ? BLUESKY_LIMIT : Math.max(POST_LIMIT, Array.from(source?.content ?? "").length);
  const warningBadge = warningKind === "spoiler" ? t`Spoiler` : warningKind === "inline" ? t`Hidden words` : t`Content warning`;
  const previewBodyGated = warningOpen && warningKind !== "inline" && !previewOpened && !gateOpen;
  const previewBodyClipped = !previewOpened && characterCount > 210 && !gateOpen;
  const detectedLink = text.match(/https?:\/\/[^\s]+/)?.[0] ?? "";
  const visibleLink = detectedLink && detectedLink !== dismissedLink ? detectedLink : "";
  const linkHost = visibleLink ? visibleLink.replace(/^https?:\/\//, "").split(/[/?#]/)[0] : "";
  // What is written under a Bluesky post is a Bluesky post too: always public, and within Bluesky's own length.
  const underBlueskyPost = parent?.live?.source === "atproto" || source?.network === "atproto";
  const audience = audiences[underBlueskyPost ? 0 : audienceIndex];
  const overBluesky = audience.value === "public" && !underBlueskyPost && characterCount > BLUESKY_LIMIT;
  const blueskyNote = audience.value === "public" ? blueskyLeavesOut([...media.map((item) => ({ kind: item.kind, gif: item.klipy !== undefined || isGif(item.file) })), ...(voiceClip ? [{ kind: "audio" as const }] : [])]) : null;
  const cycleAudience = () => {
    if (editUri) showToast(t`Who can see a post stays as it was`);
    else if (underBlueskyPost) showToast(isComment ? t`A comment in a community is always public` : isQuote ? t`A quote of a Bluesky post is always public` : t`A reply to a Bluesky post is always public`);
    else setAudienceIndex((current) => (current + 1) % audiences.length);
  };
  const missingAltCount = media.filter((item) => !item.alt.trim()).length;
  const hashtagDraft = hashtagInsights ? text.match(/#[\w]*$/)?.[0] : undefined;
  const hashtagOptions = hashtagDraft ? ["#filmphotography", "#dungeness", "#35mm"].filter((tag) => tag.toLowerCase().startsWith(hashtagDraft.toLowerCase()) && tag.toLowerCase() !== hashtagDraft.toLowerCase()) : [];
  const tracks = [
    { title: "Sea Change", sub: "Beck — Sea Change", service: "Spotify" },
    { title: "Teardrop", sub: "Massive Attack — Mezzanine", service: "Apple Music" },
    { title: "An Ending (Ascent)", sub: "Brian Eno — Apollo", service: "Spotify" },
    { title: "Shingle Street", sub: "The Leisure Society — Alone Aboard the Ark", service: "SoundCloud" },
    { title: "Nightswimming", sub: "R.E.M. — Automatic for the People", service: "YouTube Music" },
    { title: "Dungeness", sub: "Hannah Peel — Fir Wave", service: "Spotify" },
  ].filter((track) => (musicService === "All" || track.service === musicService) && `${track.title} ${track.sub}`.toLowerCase().includes(musicSearch.toLowerCase()));
  const postedFiles = source?.media ?? [];
  const changedAlts = postedFiles.flatMap(({ id, alt }) => (postedAlts[id] !== undefined && postedAlts[id].trim() !== alt.trim() ? [{ id, alt: postedAlts[id].trim() }] : []));
  /** What an edit would send, to see whether anything was changed. */
  const pickPostLanguage = (language: string) => {
    if (!language) return;
    setPostLanguage(language);
    if (!editUri) rememberPostLanguage(language);
  };
  const editOf = () => {
    const warning = warningOpen && warningKind !== "inline" ? warningText.trim() : "";
    return {
      ...outgoingText(text, formatRanges),
      summary: warning ? (warningKind === "spoiler" && !/^spoiler/i.test(warning) ? `Spoiler: ${warning}` : warning) : null,
      // Without media there is no switch: the mark stays, unless the warning it came with is taken off.
      sensitive: source?.hasMedia ? sensitive : source?.sensitive === true && !(source.summary && !warning),
      ...(changedAlts.length > 0 ? { alts: changedAlts } : {}),
      ...(postLanguage !== (source?.language ?? null) ? { language: postLanguage } : {}),
    };
  };
  useEffect(() => {
    standing.current = () => JSON.stringify([text, formatRanges, audienceIndex, canReply, canQuote, postLanguage, warningOpen, warningText, warningKind, sensitive, media.map(({ url, alt }) => [url, alt]), voiceClip?.url, leavePrompt]);
  });
  useEffect(() => () => { standing.current = null; }, []);
  // The first post shouldn't wait for the tunnel to arrive.
  const tunnelled = checksPosts && ownAi?.own?.service === "openai";
  useEffect(() => { if (tunnelled) warmTunnel(); }, [tunnelled]);
  const closeComposer = () => {
    if (editUri) {
      if (source && JSON.stringify(editOf()) !== unchanged.current) setLeavePrompt(true);
      else goBackToOpener();
      return;
    }
    if (text.trim() || media.length || pollOpen || warningOpen || selectedTrack || voiceClip) {
      setLeavePrompt(true);
      return;
    }
    goBackToOpener();
  };
  const saveDraft = async () => {
    const account = savingFor();
    try {
      // Only pictures: a video or a song is far larger than a browser keeps here.
      const pictures = await Promise.all(media.filter((item) => item.kind === "picture").map(async ({ file, klipy, name, alt }) => klipy ? { klipy, name, alt } : { dataUrl: await readDataUrl(file), name, alt }));
      const draft = { text, media: pictures, pollQuestion, pollOptions, multipleChoices, pollDuration, selectedTrack, voiceNote: voiceClip ? { duration: voiceClip.duration, mimeType: voiceClip.mimeType } : null, warningText, warningKind, sensitive, language: postLanguage, audienceIndex, canReply, canQuote, activeFormat, formatRanges, savedAt: new Date().toISOString() };
      // Reading the pictures takes a moment, in which another tab can have changed accounts.
      changeEntry(account, "paper:composer-drafts", (before) => JSON.stringify([draft, ...(JSON.parse(before || "[]") as Array<Record<string, unknown>>)].slice(0, 20)));
      setLeavePrompt(false);
      if (pictures.length < media.length || voiceClip) shellToast(t`Draft saved without its video or audio`);
      goBackToOpener();
    } catch {
      showToast(t`Could not save this draft on this device`);
    }
  };
  const showToast = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 2200);
  };
  const clearVoiceTimer = () => {
    if (voiceTimerRef.current !== null) window.clearInterval(voiceTimerRef.current);
    voiceTimerRef.current = null;
  };
  const startVoiceTimer = () => {
    voiceStartedAtRef.current = Date.now();
    clearVoiceTimer();
    voiceTimerRef.current = window.setInterval(() => {
      const elapsed = voiceElapsedRef.current + Date.now() - voiceStartedAtRef.current;
      setVoiceDuration(Math.floor(elapsed / 1000));
      if (elapsed >= 120_000 && recorderRef.current?.state === "recording") {
        voiceElapsedRef.current = 120_000;
        attachRecordingRef.current = true;
        recorderRef.current.stop();
      }
    }, 250);
  };
  /** A post that is full has no place for a voice note beside its files; one that has a note may change it. */
  const noRoomForVoice = () => {
    if (voiceClip || media.length < ATTACHMENT_LIMIT) return false;
    setRecordingError(t`A post can carry up to ${ATTACHMENT_LIMIT} files. Remove one to add a voice note.`);
    return true;
  };
  const handleVoiceFile = (file: File | undefined) => {
    if (!file || noRoomForVoice()) return;
    if (voiceUrlRef.current) URL.revokeObjectURL(voiceUrlRef.current);
    const url = URL.createObjectURL(file);
    voiceUrlRef.current = url;
    const clip = { url, duration: 0, mimeType: file.type || "audio/*", file };
    setVoiceClip(clip);
    setVoiceDuration(0);
    const audio = new Audio();
    audio.preload = "metadata";
    audio.onloadedmetadata = () => {
      const duration = Number.isFinite(audio.duration) ? Math.round(audio.duration) : 0;
      setVoiceClip((current) => current?.url === url ? { ...current, duration } : current);
      setVoiceDuration(duration);
    };
    audio.src = url;
    setRecordingError("");
  };
  const startVoiceRecording = async () => {
    const recorder = recorderRef.current;
    if (recorder?.state === "paused") {
      recorder.resume();
      setPausedVoice(false);
      startVoiceTimer();
      return;
    }
    if (recorder?.state === "recording") {
      voiceElapsedRef.current += Date.now() - voiceStartedAtRef.current;
      clearVoiceTimer();
      recorder.pause();
      setVoiceDuration(Math.floor(voiceElapsedRef.current / 1000));
      setPausedVoice(true);
      return;
    }

    setRecordingError("");
    if (noRoomForVoice()) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setRecordingError(t`Opening your device recorder because live microphone access is unavailable here.`);
      voiceFileInput.current?.click();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      hushPlayback();
      const mimeType = ["audio/mp4;codecs=mp4a.40.2", "audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"]
        .find((type) => MediaRecorder.isTypeSupported(type));
      const mediaRecorder = new MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), audioBitsPerSecond: 96_000 });
      if (voiceUrlRef.current) URL.revokeObjectURL(voiceUrlRef.current);
      voiceUrlRef.current = null;
      setVoiceClip(null);
      setVoiceDuration(0);
      voiceElapsedRef.current = 0;
      voiceChunksRef.current = [];
      attachRecordingRef.current = false;
      voiceStreamRef.current = stream;
      recorderRef.current = mediaRecorder;
      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) voiceChunksRef.current.push(event.data);
      };
      mediaRecorder.onstop = () => {
        clearVoiceTimer();
        stream.getTracks().forEach((track) => track.stop());
        voiceStreamRef.current = null;
        const blob = new Blob(voiceChunksRef.current, { type: mediaRecorder.mimeType || "audio/webm" });
        const url = URL.createObjectURL(blob);
        if (attachRecordingRef.current && blob.size > 0) {
          voiceUrlRef.current = url;
          const duration = Math.floor(voiceElapsedRef.current / 1000);
          setVoiceClip({ url, duration, mimeType: blob.type, file: new File([blob], `voice-note.${blob.type.includes("mp4") ? "m4a" : blob.type.includes("ogg") ? "ogg" : "webm"}`, { type: blob.type }) });
          setVoiceDuration(duration);
          setActivePanel("");
        } else {
          URL.revokeObjectURL(url);
        }
        voiceChunksRef.current = [];
        recorderRef.current = null;
        setRecordingVoice(false);
        setPausedVoice(false);
      };
      mediaRecorder.onerror = () => {
        setRecordingError(t`The microphone recording stopped unexpectedly.`);
        attachRecordingRef.current = false;
      };
      mediaRecorder.start(250);
      setRecordingVoice(true);
      setPausedVoice(false);
      startVoiceTimer();
    } catch (error) {
      const denied = error instanceof DOMException && (error.name === "NotAllowedError" || error.name === "SecurityError");
      setRecordingError(denied
        ? t`Microphone access was blocked. On a phone, live recording may require HTTPS.`
        : t`Could not start microphone recording. Use your device recorder below.`);
    }
  };
  const attachVoiceNote = () => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      if (recorder.state === "recording") voiceElapsedRef.current += Date.now() - voiceStartedAtRef.current;
      clearVoiceTimer();
      attachRecordingRef.current = true;
      recorder.stop();
      return;
    }
    if (voiceClip) {
      setActivePanel("");
      return;
    }
    setRecordingError(t`Record a voice note before attaching it.`);
  };
  const cancelVoiceNote = () => {
    attachRecordingRef.current = false;
    clearVoiceTimer();
    if (recorderRef.current && recorderRef.current.state !== "inactive") recorderRef.current.stop();
    voiceStreamRef.current?.getTracks().forEach((track) => track.stop());
    voiceStreamRef.current = null;
    recorderRef.current = null;
    if (voiceUrlRef.current) URL.revokeObjectURL(voiceUrlRef.current);
    voiceUrlRef.current = null;
    setVoiceClip(null);
    setVoiceDuration(0);
    voiceElapsedRef.current = 0;
    setRecordingVoice(false);
    setPausedVoice(false);
    setActivePanel("");
    textInput.current?.focus();
  };
  useEffect(() => () => {
    if (voiceTimerRef.current !== null) window.clearInterval(voiceTimerRef.current);
    recorderRef.current?.stop();
    voiceStreamRef.current?.getTracks().forEach((track) => track.stop());
    if (voiceUrlRef.current) URL.revokeObjectURL(voiceUrlRef.current);
  }, []);
  const addFiles = (files: FileList | File[] | null) => {
    if (!files) return;
    if (editUri) {
      showToast(t`Media can’t be added to a post that is already out`);
      return;
    }
    const { taken, problem } = takeFiles(Array.from(files), [...media.map((item) => item.kind), ...(voiceClip || recordingVoice ? ["audio" as const] : [])], isComment ? COMMENT_PICTURES : undefined);
    if (problem) showToast(problem);
    const additions = taken.map(({ file, kind }) => ({ url: URL.createObjectURL(file), name: file.name, alt: "", file, kind }));
    if (additions.length) setMedia((current) => [...current, ...additions]);
  };
  const addGif = (gif: KlipyGif, query: string) => {
    if (editUri) {
      showToast(t`Media can’t be added to a post that is already out`);
      return;
    }
    if (media.length + (voiceClip || recordingVoice ? 1 : 0) >= ATTACHMENT_LIMIT) {
      showToast(t`A post can carry up to ${ATTACHMENT_LIMIT} files`);
      return;
    }
    // Klipy's own words describe it until its poster writes better ones.
    setMedia((current) => current.some((item) => item.klipy?.slug === gif.slug) ? current : [...current, { url: gif.url, name: gif.title || "GIF", alt: gif.title, kind: "picture", klipy: gif }]);
    reportUse(gif.slug, query);
    returnToKeyboard();
  };
  const applyFormat = (mark: string) => {
    const selected = mark as FormatMark;
    setCaretOffset(textInput.current ? readCaretOffset(textInput.current) ?? caretOffset : caretOffset);
    setActiveFormat((current) => current === selected ? "" : selected);
    textInput.current?.focus();
  };
  const handleTextChange = (next: string) => {
    let start = 0;
    while (start < text.length && start < next.length && text[start] === next[start]) start++;
    let oldEnd = text.length;
    let newEnd = next.length;
    while (oldEnd > start && newEnd > start && text[oldEnd - 1] === next[newEnd - 1]) { oldEnd--; newEnd--; }
    const delta = newEnd - oldEnd;
    setFormatRanges((ranges) => {
      const shifted = ranges.flatMap((range) => {
        if (range.end <= start) return [range];
        if (range.start >= oldEnd) return [{ ...range, start: range.start + delta, end: range.end + delta }];
        const retained = [] as FormatRange[];
        if (range.start < start) retained.push({ ...range, end: start });
        if (range.end > oldEnd) retained.push({ ...range, start: newEnd, end: range.end + delta });
        return retained.filter((item) => item.end > item.start);
      });
      return activeFormat && newEnd > start ? [...shifted, { start, end: newEnd, mark: activeFormat }] : shifted;
    });
    setText(next);
  };
  const typeKeyboardText = (value: string) => {
    const position = Math.max(0, Math.min(caretOffset, text.length));
    const insertion = keyboardShift ? value.toUpperCase() : value;
    textInput.current?.focus({ preventScroll: true });
    handleTextChange(text.slice(0, position) + insertion + text.slice(position));
    setCaretOffset(position + insertion.length);
    if (keyboardShift) setKeyboardShift(false);
  };
  const deleteKeyboardText = () => {
    const position = Math.max(0, Math.min(caretOffset, text.length));
    if (position === 0) return;
    textInput.current?.focus({ preventScroll: true });
    const before = Array.from(text.slice(0, position));
    const removeLength = before.at(-1)?.length ?? 1;
    handleTextChange(text.slice(0, position - removeLength) + text.slice(position));
    setCaretOffset(position - removeLength);
  };
  // A line break or a paste goes in as plain text; the browser's own would add markup that the editor can't keep.
  const insertPlainText = (value: string) => {
    const editor = textInput.current;
    const { start, end } = (editor && readSelection(editor)) ?? { start: caretOffset, end: caretOffset };
    const insertion = value.replace(/\r\n?/g, "\n");
    handleTextChange(text.slice(0, start) + insertion + text.slice(end));
    setCaretOffset(start + insertion.length);
  };
  const insertPlainTextRef = useRef(insertPlainText);
  useLayoutEffect(() => {
    insertPlainTextRef.current = insertPlainText;
  });
  useEffect(() => {
    const editor = textInput.current;
    if (!editor) return;
    // React's onBeforeInput doesn't tell a line break from typing.
    const onBeforeInput = (event: InputEvent) => {
      if (event.inputType !== "insertParagraph" && event.inputType !== "insertLineBreak") return;
      event.preventDefault();
      insertPlainTextRef.current("\n");
    };
    editor.addEventListener("beforeinput", onBeforeInput);
    return () => editor.removeEventListener("beforeinput", onBeforeInput);
  }, []);
  const applyHashtagSuggestion = (tag: string) => {
    const next = text.replace(/#[\w]*$/, tag);
    handleTextChange(next);
    setCaretOffset(next.length);
    textInput.current?.focus({ preventScroll: true });
  };
  useLayoutEffect(() => {
    const editor = textInput.current;
    if (!editor) return;

    const rangeSignature = formatRanges.map(({ start, end, mark }) => `${start}:${end}:${mark}`).join("|");
    const formatChanged = renderedFormatRanges.current !== rangeSignature;
    renderedFormatRanges.current = rangeSignature;
    if (formatChanged || readEditorText(editor) !== text || (text.endsWith("\n") && editor.lastChild?.nodeName !== "BR")) {
      editor.innerHTML = editorHtml(text, formatRanges);
      if (document.activeElement === editor) restoreCaretOffset(editor, Math.min(caretOffset, text.length));
    } else if (document.activeElement === editor) {
      restoreCaretOffset(editor, caretOffset);
    }
  }, [text, formatRanges, caretOffset, activeFormat]);
  const accountId = session?.user.id;
  useEffect(() => {
    if (!editUri || accountId === undefined) return;
    // Signing in again while the post is open doesn't put its old words over what was typed.
    const reading = `${accountId} ${editUri}`;
    if (readFor.current === reading) return;
    const controller = new AbortController();
    fetchPostSource(editUri, controller.signal)
      .then((read) => {
        if (controller.signal.aborted) return;
        if (read.postType === "article") {
          setSourceFailed(t`Articles can’t be edited here yet.`);
          return;
        }
        const { text: written, ranges } = incomingText(read.content, read.formats);
        const spoiler = /^spoiler: *(?=\S)/i.exec(read.summary ?? "");
        setText(written);
        setFormatRanges(ranges);
        setCaretOffset(written.length);
        setWarningKind(read.summary ? (spoiler ? "spoiler" : "cw") : "");
        setWarningOpen(Boolean(read.summary));
        setWarningText(spoiler ? (read.summary ?? "").slice(spoiler[0].length) : read.summary ?? "");
        setSensitive(read.hasMedia && read.sensitive);
        setPostLanguage(read.language ?? null);
        setAudienceIndex(Math.max(0, audiences.findIndex(({ value }) => value === read.audience)));
        unchanged.current = JSON.stringify({ ...outgoingText(written, ranges), summary: read.summary && spoiler ? `Spoiler: ${read.summary.slice(spoiler[0].length).trim()}` : read.summary?.trim() || null, sensitive: read.sensitive });
        readFor.current = reading;
        setPostedAlts({});
        setSource(read);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setSourceFailed(error instanceof Error && error.message ? error.message : t`The post couldn’t be opened. Try again.`);
      });
    return () => controller.abort();
  }, [editUri, accountId, sourceTry]);
  const myName = session ? currentProfileName(profile, session) : t`You`;
  const myHandle = session ? currentProfileHandle(profile, session) : "";
  const myAvatar = actorImageUrl(profile?.icon);

  const [posting, setPosting] = useState(false);
  // Kept over a failed try, so the next one neither posts twice nor uploads a file again.
  const attempt = useRef<{ content: string; key: string } | null>(null);
  const uploads = useRef(new Map<string, { id: Promise<string>; alt: string }>());
  /** The captions each upload has on the server, as they were sent. */
  const captionsSent = useRef(new Map<string, string>());
  const clipCaptions = useClipCaptions();
  const [captionsFor, setCaptionsFor] = useState("");
  const [spokenLanguage, setSpokenLanguage] = useState("");
  const voiceFiles: ChosenMedia[] = voiceClip ? [{ url: voiceClip.url, name: t`Voice note`, alt: "", kind: "audio", file: voiceClip.file }] : [];
  /** Two or more files of any kind are one carousel, in the order they are in; a voice note comes last. */
  const fileCount = media.length + voiceFiles.length;
  const isCarousel = fileCount > 1;
  const describedItem = media.find((item) => item.url === describing);
  const captionedClip = [...media, ...voiceFiles].find((item) => item.url === captionsFor);
  /** The id of a file on the server. It goes there once, whatever is written about it since. */
  const uploadOf = async ({ url, file, klipy, alt }: ChosenMedia): Promise<string> => {
    const words = alt.trim();
    const known = uploads.current.get(url);
    if (!known) {
      const upload = { id: klipy ? attachGif(klipy, words) : uploadMedia(file, words), alt: words };
      uploads.current.set(url, upload);
      upload.id.catch(() => { if (uploads.current.get(url) === upload) uploads.current.delete(url); });
      return upload.id;
    }
    const id = await known.id;
    if (known.alt !== words) {
      await describeUpload(id, words);
      known.alt = words;
    }
    return id;
  };
  const captionsButton = (item: { url: string; name: string }) => {
    const { making, problem, written } = clipCaptions.clips[item.url] ?? {};
    const { name } = item;
    const label = making ? t`Making captions for ${name}` : written?.added ? t`Edit captions for ${name}` : written ? t`Check captions for ${name}` : problem ? t`Captions failed for ${name}` : t`Add captions for ${name}`;
    return <button type="button" onClick={() => setCaptionsFor(item.url)} aria-label={label} className={`relative rounded-[5px] border border-white/30 px-1.5 py-[3px] font-mono text-[9px] tracking-[0.05em] text-white after:absolute after:-inset-y-3 after:inset-x-0 ${written?.added ? "bg-accent" : "bg-black/65"}`}>{making ? "CC…" : written?.added ? "CC" : written ? t`CHECK CC` : "+ CC"}</button>;
  };
  const send = async () => {
    if (posting) return;
    setPosting(true);
    try {
      const attachmentIds: string[] = [];
      for (const item of [...media, ...voiceFiles]) {
        const id = await uploadOf(item);
        const written = clipCaptions.clips[item.url]?.written;
        const wanted = written?.added ? { language: written.language, automatic: written.automatic, cues: written.cues.filter((cue) => cue.text.trim()) } : null;
        const said = wanted ? JSON.stringify(wanted) : "";
        if (said !== (captionsSent.current.get(id) ?? "")) {
          await (wanted ? saveCaptions(id, wanted) : dropCaptions(id));
          captionsSent.current.set(id, said);
        }
        attachmentIds.push(id);
      }
      const warning = warningOpen && warningKind !== "inline" ? warningText.trim() : "";
      const post = {
        ...outgoingText(text, formatRanges),
        audience: audience.value,
        summary: warning ? (warningKind === "spoiler" && !/^spoiler/i.test(warning) ? `Spoiler: ${warning}` : warning) : undefined,
        sensitive: (sensitive && attachmentIds.length > 0) || undefined,
        language: postLanguage ?? undefined,
        attachmentIds: attachmentIds.length > 0 ? attachmentIds : undefined,
        replyTo: isReply ? parent?.live?.uri : undefined,
        quoteOf: isQuote ? parent?.live?.uri : undefined,
        ...outgoingLimits(canReply, canQuote, isReply),
      };
      const content = JSON.stringify(post);
      if (attempt.current?.content !== content) attempt.current = { content, key: crypto.randomUUID() };
      const published = await publishPost({ ...post, idempotencyKey: attempt.current.key });
      shellToast(published.pendingApproval ? t`Sent. The author approves replies first` : missingAltCount ? t`Posted without alt text` : t`Posted`);
      goBackToOpener();
    } catch (error) {
      // The server keeps a file without a post for a day. After that, the next try sends it again.
      if (error instanceof MemoryApiRequestError && (error.status === 404 || error.status === 409)) {
        uploads.current.clear();
        captionsSent.current.clear();
      }
      showToast(error instanceof Error && error.message ? error.message : t`Your post didn’t go out. Try again.`);
    } finally {
      setPosting(false);
    }
  };

  const save = async (post: PostSource, shown: string) => {
    setPosting(true);
    try {
      await editPost(post.uri, editOf(), shown);
      shellToast(t`Post updated`);
      goBackToOpener();
    } catch (error) {
      showToast(error instanceof Error && error.message ? error.message : t`Your edit wasn’t saved. Try again.`);
    } finally {
      setPosting(false);
    }
  };

  const handlePost = () => {
    if (posting || (editUri && !source)) return;
    if (editUri && !text.trim() && !source?.hasMedia) {
      showToast(t`Add text before saving the edit`);
      return;
    }
    if (!editUri && !text.trim() && !media.length && !pollOpen && !selectedTrack && !voiceClip) return;
    if (!session) {
      showToast(t`Sign in to post`);
      return;
    }
    if (parentId && !parent?.live) {
      showToast(parent ? t`This is a sample post, so it can’t be answered` : t`Open the post again, then reply`);
      return;
    }
    // Not connected yet: said here, rather than posting without them.
    const missing = editUri ? "" : pollOpen ? t`Polls aren’t connected yet. Remove it to post` : selectedTrack ? t`Songs aren’t connected yet. Remove it to post` : "";
    if (missing) {
      showToast(missing);
      return;
    }
    if (warningOpen && warningKind !== "inline" && !warningText.trim()) {
      showToast(t`Add a short warning so readers know what to expect`);
      return;
    }
    if (characterCount > characterLimit) {
      showToast(isComment ? t`Comments here can be up to ${characterLimit} characters` : characterLimit === BLUESKY_LIMIT ? t`Posts under a Bluesky post can be up to ${characterLimit} characters` : t`Posts can be up to ${characterLimit} characters`);
      return;
    }
    if (editUri) {
      if (source) void (JSON.stringify(editOf()) === unchanged.current ? goBackToOpener() : save(source, editUri));
      return;
    }
    const unready = [...media, ...voiceFiles].find(({ url }) => clipCaptions.clips[url]?.making || clipCaptions.clips[url]?.written?.added === false);
    if (unready) {
      showToast(clipCaptions.clips[unready.url]?.making ? t`The captions aren’t ready yet. Wait for them, or stop them` : t`Check the captions first, or remove them`);
      setCaptionsFor(unready.url);
      return;
    }
    if (altNag && missingAltCount) {
      setAltPrompt(true);
      return;
    }
    void lookAndSend();
  };
  /** A public post is read by the person's own AI first, when they set one; anything less public never leaves for it. */
  const lookAndSend = async () => {
    if (posting) return;
    if (checksPosts && audience.value === "public" && text.trim()) {
      const before = standing.current?.();
      setPosting(true);
      const look = await readBeforePosting(text);
      setPosting(false);
      // They went on writing, chose who sees it, or are leaving: what they do now counts, not the tap before it.
      if (standing.current?.() !== before) {
        if (standing.current) showToast(t`Your post changed. Tap Post again when it’s ready`);
        return;
      }
      if (look?.kinds.length) {
        setSecondLook(look);
        return;
      }
    }
    void send();
  };

  return (
    <Screen ownHeader contentClassName="flex h-full min-h-0 flex-col px-3 pt-[calc(env(safe-area-inset-top)+12px)]">
      <div className="flex min-h-0 flex-col" style={keyboardInset ? { height: `calc(100% - ${keyboardInset}px)` } : { height: "100%" }}>
      <header className="flex shrink-0 items-center gap-3 px-1 pb-3">
        <button type="button" onClick={closeComposer} aria-label={t`Back`} className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-chip">
          <Icon name="caret-left" size={17} />
        </button>
        <h1 className="flex-1 text-center font-serif text-[25px] font-semibold leading-none tracking-[-0.022em]">
          {editUri ? t`edit post.` : isReply ? t`reply.` : isQuote ? t`quote.` : t`new post.`}
        </h1>
        <div className="flex shrink-0 items-center gap-2">
          {!editUri && <button type="button" onClick={() => setSettingsOpen(true)} aria-label={t`Post settings`} className="grid h-9 w-9 place-items-center rounded-full bg-chip text-ink">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-[17px] w-[17px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M4 8h16M4 16h16"/><circle cx="9" cy="8" r="2" fill="var(--chip)"/><circle cx="15" cy="16" r="2" fill="var(--chip)"/></svg>
          </button>}
          <button type="button" onClick={handlePost} disabled={posting || Boolean(editUri && !source)} aria-busy={posting} title={editUri ? t`Save` : t`Post`} aria-label={editUri ? (posting ? t`Saving` : t`Save edit`) : posting ? t`Posting` : isReply ? t`Post reply` : t`Post`} className="grid h-9 w-9 place-items-center rounded-full bg-accent text-white disabled:opacity-60">
            {posting ? <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> : <Icon name={editUri ? "check" : "paper-plane-right"} size={17} filled />}
          </button>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-1 pb-3">
        {parent && (
          <section aria-label={t`Post you are replying to`} className="mb-3 rounded-[18px] border border-hair bg-tint px-3.5 py-3">
            <div className="mb-2 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.06em] text-ink2">
              <Icon name="arrow-left" size={13} />
              <span>{isQuote ? t`Quoting` : t`Replying to`}</span>
            </div>
            <div className="flex items-center gap-2">
              <Avatar name={parent.author.name} src={parent.author.avatar} size={30} />
              <div className="min-w-0">
                <p className="truncate text-[13px] font-bold">{parent.author.name}</p>
                <p className="truncate font-mono text-[10px] text-ink2">{parent.author.handle}{"\u00b7 "}{parent.when}</p>
              </div>
            </div>
            <p className="mt-2 line-clamp-4 whitespace-pre-line font-serif text-[15px] leading-[1.42]">{parent.text}</p>
          </section>
        )}

        <section className="flex min-h-[220px] flex-col rounded-[20px] border border-rule bg-surface p-3.5">
          <div className="mb-3 flex items-center gap-2.5">
            <Avatar name={myName} src={myAvatar} size={34} />
            <span className="min-w-0 truncate text-[14px] font-bold">{myName}</span>
            <button type="button" onClick={cycleAudience} aria-label={editUri ? t`Audience: ${audience.label}` : t`Audience: ${audience.label}. Change audience`} className="ml-auto flex h-[30px] shrink-0 items-center gap-1.5 rounded-full border border-rule bg-surface px-2.5 font-mono text-[10px] uppercase tracking-[0.045em] text-ink2">
              <Icon name={audience.icon} size={13} phosphor />
              {audience.label}
            </button>
          </div>
          <div
            ref={textInput}
            contentEditable={!editUri || Boolean(source)}
            autoFocus
            suppressContentEditableWarning
            inputMode={useNativeKeyboard ? "text" : "none"}
            role="textbox"
            aria-multiline="true"
            aria-label={editUri ? t`Edit your post` : isReply ? t`Write your reply` : isQuote ? t`Write your quote` : t`Write your post`}
            data-placeholder={editUri ? (source ? t`Your post` : sourceFailed ? "" : t`Opening your post…`) : isReply ? t`Write your reply` : t`What’s happening?`}
            onInput={(event) => {
              const element = event.currentTarget;
              const next = readEditorText(element);
              setCaretOffset(readCaretOffset(element) ?? next.length);
              handleTextChange(next);
              setDismissedLink("");
            }}
            onPaste={(event) => {
              const pasted = Array.from(event.clipboardData.files);
              event.preventDefault();
              if (pasted.length > 0) addFiles(pasted);
              else insertPlainText(event.clipboardData.getData("text/plain"));
            }}
            onKeyUp={(event) => setCaretOffset(readCaretOffset(event.currentTarget) ?? caretOffset)}
            onMouseUp={(event) => setCaretOffset(readCaretOffset(event.currentTarget) ?? caretOffset)}
            className="min-h-[150px] w-full flex-1 whitespace-pre-wrap break-words border-0 bg-transparent p-0 font-serif text-[17px] leading-[1.42] text-ink outline-none empty:before:pointer-events-none empty:before:content-[attr(data-placeholder)] empty:before:text-ink2 focus:ring-0"
          />
          {sourceFailed && <div role="alert" className="mt-2 text-[13px] text-ink2">{sourceFailed} <button type="button" onClick={() => { setSourceFailed(""); setSourceTry((count) => count + 1); }} className="font-semibold text-accent"><Trans>Try again</Trans></button></div>}
          {visibleLink && <div className="mt-2 flex min-h-[64px] overflow-hidden rounded-[12px] border border-rule bg-tint">
            <span aria-hidden="true" className="w-16 shrink-0 bg-cover bg-center" style={{ backgroundImage: `url("${designPhoto("paper-hero-1", 220)}")` }} />
            <span className="min-w-0 flex-1 self-center px-3 py-2"><span className="block truncate font-mono text-[8px] uppercase tracking-[0.08em] text-ink2">{linkHost}</span><span className="mt-0.5 block text-[12px] font-semibold leading-tight">{linkHost}</span></span>
            <button type="button" onClick={() => setDismissedLink(visibleLink)} aria-label={t`Remove link preview`} className="mr-2 mt-2 grid h-6 w-6 shrink-0 place-items-center self-start rounded-full bg-surface text-ink2"><Icon name="x" size={13} /></button>
          </div>}
          {pollOpen && <div className="mt-3 rounded-[14px] border border-rule bg-tint p-3"><div className="mb-2 flex items-center justify-between"><span className="font-mono text-[10px] uppercase tracking-[0.06em] text-ink2"><Trans>Poll</Trans></span><button type="button" onClick={() => setPollOpen(false)} aria-label={t`Remove poll`}><Icon name="x" size={15}/></button></div><input value={pollQuestion} onChange={(event) => setPollQuestion(event.target.value)} placeholder={t`Add poll question…`} className="w-full border-0 bg-transparent text-sm outline-none placeholder:text-ink2"/><div className="mt-2 space-y-2">{pollOptions.map((option, index) => <div key={index} className="flex items-center gap-2 rounded-lg border border-rule bg-surface px-3 py-2"><input value={option} onChange={(event) => setPollOptions((items) => items.map((item, itemIndex) => itemIndex === index ? event.target.value : item))} placeholder={t`Option ${index + 1}`} className="min-w-0 flex-1 bg-transparent text-xs outline-none"/>{pollOptions.length > 2 && <button type="button" onClick={() => setPollOptions((items) => items.filter((_, itemIndex) => itemIndex !== index))} aria-label={t`Remove option ${index + 1}`}><Icon name="x" size={13}/></button>}</div>)}</div>{pollOptions.length < 4 && <button type="button" onClick={() => setPollOptions((items) => [...items, ""])} className="mt-2 text-xs font-semibold text-accent"><Trans>+ Add option</Trans></button>}<div className="mt-3 flex items-center justify-between border-t border-hair pt-2 text-[11px] text-ink2"><button type="button" role="switch" aria-checked={multipleChoices} onClick={() => setMultipleChoices((value) => !value)} className="flex items-center gap-1.5"><span className={`grid h-4 w-4 place-items-center rounded-full border ${multipleChoices ? "border-accent bg-accent text-white" : "border-ink2"}`}>{multipleChoices && <Icon name="check" size={10}/>}</span><Trans>Allow multiple choices</Trans></button><select aria-label={t`Poll duration`} value={pollDuration} onChange={(event) => setPollDuration(event.target.value)} className="bg-transparent text-[11px] text-ink2 outline-none"><option><Trans>1 day</Trans></option><option><Trans>1 hour</Trans></option><option><Trans>6 hours</Trans></option><option><Trans>3 days</Trans></option><option><Trans>7 days</Trans></option></select></div></div>}
          {editUri && <PostedMedia files={postedFiles} alts={postedAlts} onChange={(id, alt) => setPostedAlts((current) => ({ ...current, [id]: alt }))}/>}
          {isCarousel && <p role="status" className="mt-3 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.06em] text-ink2"><Icon name="images" size={14}/><Trans>Carousel · {fileCount} files</Trans></p>}
          {media.length > 0 && <div className={`${isCarousel ? "mt-2" : "mt-3"} grid grid-cols-2 gap-2`}>{media.map((item, index) => <div key={item.url} className="relative overflow-hidden rounded-xl border border-rule bg-tint"><div className="relative aspect-square"><AttachmentPreview item={item} controls className="h-full w-full"/><div className={`absolute ${item.kind !== "video" ? "bottom-1.5" : isCarousel ? "top-9" : "top-1.5"} left-1.5 flex gap-1`}><button type="button" onClick={() => setDescribing(item.url)} aria-label={item.alt ? t`Edit alt text for ${item.name}` : t`Add alt text for ${item.name}`} className={`rounded-[5px] border border-white/30 px-1.5 py-[3px] font-mono text-[9px] tracking-[0.05em] text-white ${item.alt ? "bg-accent" : "bg-black/65"}`}>{item.alt ? "ALT" : "+ ALT"}</button>{item.kind !== "picture" && session && captionsButton(item)}</div>{isCarousel && <span aria-hidden="true" className="pointer-events-none absolute left-1.5 top-1.5 grid h-6 min-w-6 place-items-center rounded-full bg-black/65 px-1.5 font-mono text-[11px] tabular-nums text-white">{index + 1}</span>}<button type="button" onClick={() => { URL.revokeObjectURL(item.url); clipCaptions.forget(item.url); setMedia((items) => items.filter((_, itemIndex) => itemIndex !== index)); }} aria-label={t`Remove ${item.name}`} className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-black/65 text-white"><Icon name="x" size={13}/></button></div></div>)}</div>}
          {selectedTrack && <div className="mt-3 flex items-center gap-2.5 rounded-[14px] border border-rule bg-tint p-2.5"><span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-lg" style={{ background: `linear-gradient(145deg, hsl(${trackArtHues[selectedTrack.title] ?? 208} 28% 46%), hsl(${((trackArtHues[selectedTrack.title] ?? 208) + 40) % 360} 24% 30%))` }}><span className="absolute -bottom-1 -right-1 grid h-4 w-4 place-items-center rounded-full bg-surface" style={{ color: musicServiceColors[selectedTrack.service] }}><MusicServiceIcon service={selectedTrack.service} size={11}/></span></span><span className="min-w-0 flex-1"><b className="block truncate text-xs">{selectedTrack.title}</b><span className="block truncate text-[10px] text-ink2">{selectedTrack.sub}</span></span><button type="button" onClick={() => setSelectedTrack(null)} aria-label={t`Remove song`}><Icon name="x" size={14}/></button></div>}
          {voiceClip && <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-rule bg-tint px-3 py-2 text-xs"><Icon name="microphone" size={16} className="text-accent"/><span className="font-semibold"><Trans>Voice note - {formatDuration(voiceClip.duration)}</Trans></span><audio controls onPlay={(event) => claimPlayback(event.currentTarget)} src={voiceClip.url} aria-label={t`Play attached voice note`} className="h-8 min-w-0 flex-1"/>{session && captionsButton({ url: voiceClip.url, name: t`voice note` })}<button type="button" onClick={() => { URL.revokeObjectURL(voiceClip.url); clipCaptions.forget(voiceClip.url); voiceUrlRef.current = null; setVoiceClip(null); setVoiceDuration(0); }} aria-label={t`Remove voice note`}><Icon name="x" size={14}/></button></div>}
          <div className="mt-3 flex items-center justify-between border-t border-hair pt-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.045em] text-ink2">{editUri && source?.hasMedia ? (postedFiles.length > 0 ? t`Files stay, alt text can change` : t`Media stays as it is`) : overBluesky ? t`Bluesky shows the first 300` : blueskyNote ? blueskyNote : media.length ? (missingAltCount ? t`Alt text missing` : t`All media described`) : editUri ? t`Editing` : t`Draft`}</span>
            <span className={`text-[11.5px] ${characterCount > characterLimit ? "font-semibold text-[#c8412a]" : "text-ink2"}`}>
              <Trans><strong className="font-semibold">{characterCount}</strong> of {characterLimit} characters</Trans>
            </span>
          </div>
        </section>
        {livePreview && (text.trim() || media.length > 0 || selectedTrack || voiceClip) && <section className="mt-3"><div className="mb-2 flex items-center gap-2"><span className="font-mono text-[10px] uppercase tracking-[0.06em] text-ink2"><Trans>Live preview</Trans></span><span className="h-px flex-1 bg-rule"/><div className="flex rounded-full bg-chip p-0.5 font-mono text-[8px] uppercase tracking-[0.04em]"><button type="button" onClick={() => setPreviewOpened(false)} className={`rounded-full px-2 py-1 ${!previewOpened ? "bg-surface text-ink" : "text-ink2"}`}><Trans>In timeline</Trans></button><button type="button" onClick={() => setPreviewOpened(true)} className={`rounded-full px-2 py-1 ${previewOpened ? "bg-surface text-ink" : "text-ink2"}`}><Trans>Opened</Trans></button></div></div><article className={`border border-rule bg-surface ${previewOpened ? "rounded-[20px] p-4" : "rounded-[16px] p-3.5"}`}><div className="mb-2 flex items-center gap-2"><Avatar name={myName} src={myAvatar} size={30}/><div className="min-w-0 flex-1"><div className="flex items-center gap-1 text-[13px] font-bold">{myName}</div><p className="font-mono text-[10px] text-ink2">{myHandle ? t`${myHandle} · now` : t`now`}</p></div><Icon name="dots-three" size={15} className="text-ink2"/></div>{warningOpen && <span className="mb-2 inline-flex rounded-full border border-[#c88a4a]/40 bg-[#c88a4a]/15 px-2.5 py-1 font-mono text-[10px] uppercase text-[#b0712e]">{warningBadge}{warningText.trim() ? ` · ${warningText.trim()}` : ""}</span>}{text.trim() && !previewBodyGated && <p className={`whitespace-pre-wrap font-serif leading-[1.42] ${previewOpened ? "text-[17.5px]" : "text-[16px]"} ${previewBodyClipped ? "line-clamp-6" : ""}`}>{renderFormattedText(text, formatRanges)}</p>}{!previewOpened && text.trim() && (warningOpen && warningKind !== "inline" || characterCount > 210) && <button type="button" onClick={() => setGateOpen((value) => !value)} className="mt-2 self-start rounded-[7px] border border-rule bg-transparent px-3 py-1.5 font-mono text-[9px] uppercase tracking-[0.05em]">{gateOpen ? t`Show less` : t`Show more`}</button>}{visibleLink && <div className="mt-3 overflow-hidden rounded-xl border border-rule bg-tint px-3 py-2"><p className="font-mono text-[8px] uppercase tracking-wide text-ink2">{linkHost}</p><p className="text-xs font-semibold">{linkHost}</p></div>}{isCarousel && <div className="relative mt-3"><PreviewSlides items={[...media, ...voiceFiles]} className={`relative overflow-hidden rounded-xl bg-tint ${previewOpened ? "aspect-[4/5]" : "aspect-square"} ${sensitive && !mediaPreviewRevealed ? "blur-[22px] saturate-[.7]" : ""}`}/>{sensitive && <button type="button" onClick={() => setMediaPreviewRevealed((value) => !value)} aria-label={mediaPreviewRevealed ? t`Hide sensitive media preview` : t`Reveal sensitive media preview`} className={mediaPreviewRevealed ? "absolute bottom-2 right-2 z-[3] rounded-full bg-black/65 px-2.5 py-1.5 font-mono text-[9px] uppercase tracking-wide text-white" : "absolute inset-0 grid place-items-center rounded-xl bg-black/45 font-mono text-[9px] uppercase tracking-wide text-white"}>{mediaPreviewRevealed ? t`Tap to hide` : t`Tap to reveal`}</button>}</div>}{media.length > 0 && !isCarousel && <div className="mt-3 overflow-hidden rounded-xl">{media.map((item) => <div key={item.url} className="relative"><AttachmentPreview item={item} className={`w-full ${previewOpened ? "aspect-square" : "aspect-[4/3]"} ${sensitive && !mediaPreviewRevealed ? "blur-[22px] saturate-[.7]" : ""}`} />{item.alt.trim() && !sensitive && <span className="absolute bottom-[7px] left-[7px] rounded-[5px] border border-white/30 bg-black/65 px-1.5 py-[3px] font-mono text-[9px] tracking-[0.05em] text-white">ALT</span>}{sensitive && <button type="button" onClick={() => setMediaPreviewRevealed((value) => !value)} aria-label={mediaPreviewRevealed ? t`Hide sensitive media preview` : t`Reveal sensitive media preview`} className="absolute inset-0 grid place-items-center bg-black/45 font-mono text-[9px] uppercase tracking-wide text-white">{mediaPreviewRevealed ? t`Tap to hide` : t`Tap to reveal`}</button>}</div>)}</div>}{selectedTrack && <div className="mt-3 flex items-center gap-2 rounded-xl bg-tint p-2 text-xs"><Icon name="music-note" size={15} className="text-accent"/><span className="font-semibold">{selectedTrack.title}</span><span className="text-ink2">· {selectedTrack.sub}</span></div>}{voiceClip && !isCarousel && <div className="mt-3 flex items-center gap-2 rounded-xl bg-tint p-2 text-xs"><Icon name="microphone" size={15} className="text-accent"/><span><Trans>Voice note - {formatDuration(voiceClip.duration)}</Trans></span><audio controls onPlay={(event) => claimPlayback(event.currentTarget)} src={voiceClip.url} aria-label={t`Play voice note preview`} className="h-8 min-w-0 flex-1"/></div>}{pollOpen && <div className="mt-3 rounded-xl border border-rule bg-tint p-3"><p className="text-sm font-semibold">{pollQuestion || t`Poll question`}</p>{pollOptions.map((option, index) => <div key={index} className="mt-2 rounded-lg border border-rule bg-surface px-3 py-2 text-xs">{option || t`Option ${index + 1}`}</div>)}</div>}</article></section>}
      </div>

      {/* The tools sit right on the keyboard, or on the home indicator's room while it is away. */}
      <div ref={bottomBar} className={`shrink-0 border-t border-rule bg-kbplate px-2 pt-2 ${keyboardInset ? "pb-1.5" : "pb-[calc(env(safe-area-inset-bottom)+6px)]"}`}>
        {formatOpen && <div className="mb-2 flex gap-1.5 overflow-x-auto">{["B", "I", "U", "Spoiler", "Link"].map((mark) => <button key={mark} type="button" onClick={() => applyFormat(mark)} aria-pressed={activeFormat === mark} className={`flex shrink-0 items-center justify-center rounded-full border px-[13px] py-[7px] text-[11.5px] font-semibold ${activeFormat === mark ? "border-transparent bg-accent text-white" : "border-rule bg-surface text-ink"} ${mark === "B" ? "min-w-10 font-serif font-bold" : mark === "I" ? "min-w-10 font-serif italic" : mark === "U" ? "min-w-10 font-serif underline underline-offset-2" : ""}`}>{named(mark)}</button>)}</div>}
        {hashtagOptions.length > 0 && <div className={`mb-2 ${suggestionStyle === "List" ? "flex flex-col" : "flex overflow-x-auto"}`}>{hashtagOptions.map((tag, index) => <button key={tag} type="button" onClick={() => applyHashtagSuggestion(tag)} className={`flex items-center justify-between gap-3 ${suggestionStyle === "List" ? "border-b border-hair px-3 py-2.5 text-left" : "mr-1 rounded-full bg-tint px-3 py-2"}`}><span className="text-xs font-semibold">{tag}</span><span className="font-mono text-[10px] text-ink2">{["18.4k", "6.2k", "2.1k"][index]}</span></button>)}</div>}
        <div className="flex gap-1.5 overflow-x-auto">{[
          { id: "format", label: "Format", icon: "text-aa", phosphor: true },
          { id: "media", label: "Media", icon: "image", filled: true, phosphor: true },
          { id: "gif", label: "GIF", icon: "gif", phosphor: true },
          { id: "music", label: "Music", icon: "headphones", phosphor: true },
          { id: "poll", label: "Poll", icon: "chart-bar-horizontal", phosphor: true },
          { id: "voice", label: "Voice", icon: "microphone", filled: true, phosphor: true },
          { id: "warn", label: "Warn", icon: "eye-slash", phosphor: true },
          // An edit changes the words and the warning; what is attached stays.
        ].filter((tool) => (!editUri || tool.id === "format" || tool.id === "warn") && (!isComment || ["media", "warn"].includes(tool.id))).map((tool) => {
          const active = (tool.label === "Format" && formatOpen)
            || (tool.label === "Media" && media.length > 0)
            || (tool.label === "GIF" && activePanel === "gif")
            || (tool.label === "Music" && (activePanel === "music" || !!selectedTrack))
            || (tool.label === "Poll" && pollOpen)
            || (tool.label === "Voice" && (activePanel === "voice" || !!voiceClip))
            || (tool.label === "Warn" && (warningOpen || activePanel === "warn"));
          return <button key={tool.label} type="button" onClick={() => {
            switch (tool.id) {
              case "format": setFormatOpen((value) => !value); setActivePanel(""); textInput.current?.focus({ preventScroll: true }); break;
              case "media": setFormatOpen(false); setActivePanel(""); document.getElementById("compose-media-input")?.click(); break;
              case "gif": case "music": case "voice": case "warn":
                if (activePanel === tool.id) returnToKeyboard();
                else openAccessoryPanel(tool.id);
                break;
              case "poll": setFormatOpen(false); setActivePanel(""); setPollOpen((value) => !value); break;
            }
          }} aria-label={tool.label} title={tool.label} className={`grid h-11 min-w-[46px] flex-1 place-items-center rounded-full border ${active ? "border-transparent bg-accent text-white" : "border-rule bg-surface text-ink2"}`}><Icon name={tool.icon} size={17} filled={!!tool.filled} phosphor={tool.phosphor}/></button>;
        })}<input id="compose-media-input" ref={fileInput} type="file" accept={pickerTypes(undefined, isComment)} multiple className="hidden" onChange={(event) => { addFiles(event.target.files); event.target.value = ""; }}/><input ref={gifInput} type="file" accept="image/gif,.gif" className="hidden" aria-label={t`Choose an animated GIF`} onChange={(event) => { if (event.target.files?.length) { addFiles(event.target.files); returnToKeyboard(); } event.target.value = ""; }}/><input ref={voiceFileInput} type="file" accept="audio/*" capture className="hidden" aria-label={t`Record or choose a voice note`} onChange={(event) => { handleVoiceFile(event.target.files?.[0]); event.target.value = ""; }}/></div>
        {activePanel === "emoji" && <div className="-mx-2 mb-2 flex h-[274px] shrink-0 flex-col bg-kbplate px-2 py-2"><div className="flex shrink-0 items-center gap-2 rounded-lg bg-chip px-2.5 py-2 text-xs text-ink2"><Icon name="magnifying-glass" size={14}/><input value={emojiSearch} onChange={(event) => setEmojiSearch(event.target.value)} placeholder={t`Search Emoji`} className="min-w-0 flex-1 bg-transparent outline-none"/></div>{isAndroid && <div className="flex shrink-0 justify-around border-b border-hair px-1 py-2">{emojiCategories.map((category) => <button key={category.id} type="button" onClick={() => setEmojiCategory(category.id)} aria-label={category.id} className={`grid h-8 w-9 place-items-center rounded-lg ${emojiCategory === category.id ? "bg-keyalt text-ink" : "text-ink2"}`}><Icon name={category.icon} size={17}/></button>)}</div>}<div className="min-h-0 flex-1 overflow-y-auto pt-2"><p className="mb-1 text-[12px] font-semibold text-ink2">{emojiCategory === "recent" ? t`Frequently used` : emojiCategory}</p><div className="grid grid-cols-8 gap-y-1">{Array.from(emojiCategories.find((category) => category.id === emojiCategory)?.items ?? emojiCategories[1].items).filter((emoji) => !emojiSearch || emoji.includes(emojiSearch)).map((emoji, index) => <button key={`${emoji}-${index}`} type="button" onClick={() => typeKeyboardText(emoji)} className="grid h-9 place-items-center text-[22px]">{emoji}</button>)}</div></div><button type="button" onClick={returnToKeyboard} className="h-[34px] shrink-0 rounded-lg bg-keyalt px-4 text-[12px] font-semibold">ABC</button></div>}
        {activePanel === "gif" && <GifPanel onPick={addGif} onChooseFile={() => gifInput.current?.click()} onClose={returnToKeyboard}/>}
        {activePanel === "music" && <div className="-mx-2 mb-2 flex h-[274px] shrink-0 flex-col overflow-y-auto bg-bg px-3 py-2.5"><div className="mb-2 flex items-center gap-2 rounded-full bg-chip px-3 py-2"><Icon name="magnifying-glass" size={14} className="text-ink2"/><input value={musicSearch} onChange={(event) => setMusicSearch(event.target.value)} placeholder={t`Search a song`} className="min-w-0 flex-1 bg-transparent text-xs outline-none"/><button type="button" onClick={returnToKeyboard} className="font-mono text-[9px] uppercase text-ink2"><Trans>Keyboard</Trans></button></div><div className="mb-2 flex gap-1.5 overflow-x-auto">{["All", "Spotify", "Apple Music", "SoundCloud", "YouTube Music"].map((service) => <button key={service} type="button" onClick={() => setMusicService(service)} className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-[11px] py-1.5 text-[11px] font-semibold ${musicService === service ? "border-transparent bg-accent text-white" : "border-rule bg-surface text-ink"}`}><MusicServiceIcon service={service} size={12} color={service === musicService ? "currentColor" : musicServiceColors[service]}/>{service}</button>)}</div><p className="mb-1 px-1 font-mono text-[9px] uppercase tracking-wide text-ink2">{musicService === "All" ? t`What people are listening to` : musicService}</p>{tracks.map((track) => <button key={track.title} type="button" onClick={() => { setSelectedTrack(track); returnToKeyboard(); }} className="flex w-full items-center gap-2.5 border-t border-hair py-2 text-left"><span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-lg" style={{ background: `linear-gradient(145deg, hsl(${trackArtHues[track.title] ?? 208} 28% 46%), hsl(${((trackArtHues[track.title] ?? 208) + 40) % 360} 24% 30%))` }}><span className="absolute -bottom-1 -right-1 grid h-4 w-4 place-items-center rounded-full bg-surface" style={{ color: musicServiceColors[track.service] }}><MusicServiceIcon service={track.service} size={11}/></span></span><span className="min-w-0 flex-1"><span className="block truncate text-[13.5px] font-semibold">{track.title}</span><span className="block truncate text-[11.5px] text-ink2">{track.sub}</span></span><Icon name="plus" size={14} className="text-ink2"/></button>)}</div>}
        {activePanel === "voice" && <div className="-mx-2 mb-2 flex h-[274px] shrink-0 flex-col items-center justify-center gap-3 overflow-y-auto bg-bg px-5 py-3"><span className="font-mono text-[9px] uppercase tracking-wide text-ink2"><Trans>Voice note · max 2:00</Trans></span><div className="flex h-[62px] w-full items-center justify-center gap-[3px]">{Array.from({ length: 42 }, (_, index) => <span key={index} className={`w-[3px] rounded-full transition-colors ${recordingVoice && !pausedVoice ? "bg-accent animate-pulse" : voiceDuration > index ? "bg-accent" : "bg-rule"}`} style={{ height: `${8 + Math.abs(Math.sin(index * 0.7)) * 34 + (index % 5) * 2}px`, animationDelay: `${index * 18}ms` }}/>)}</div><span className="font-mono text-[15px] tabular-nums tracking-[0.04em]">{formatDuration(voiceDuration)}</span><span className="min-h-4 text-center text-[10px] text-[#b0712e]">{recordingError || (recordingVoice ? pausedVoice ? t`Recording paused` : t`Recording from your microphone` : voiceClip ? t`Voice note ready` : t`Nothing has been recorded yet`)}</span><div className="flex items-center gap-[22px]"><button type="button" onClick={cancelVoiceNote} className="font-mono text-[9px] uppercase tracking-[0.05em] text-ink2"><Trans>Cancel</Trans></button><button type="button" onClick={startVoiceRecording} aria-label={recordingVoice ? pausedVoice ? t`Resume recording` : t`Pause recording` : t`Start recording`} className="grid h-[58px] w-[58px] place-items-center rounded-full bg-accent text-white"><Icon name={recordingVoice && !pausedVoice ? "pause" : pausedVoice ? "play" : "microphone"} size={22}/></button><button type="button" onClick={attachVoiceNote} disabled={!recordingVoice && !voiceClip} className="font-mono text-[9px] font-medium uppercase tracking-[0.05em] text-accent disabled:opacity-40"><Trans>Attach</Trans></button></div><button type="button" onClick={() => voiceFileInput.current?.click()} className="font-mono text-[9px] uppercase tracking-[0.05em] text-ink2"><Trans>Use device recorder or choose audio</Trans></button></div>}
        {activePanel === "warn" && <div className="-mx-2 mb-2 flex h-[274px] shrink-0 flex-col gap-[11px] overflow-y-auto bg-bg px-[14px] pt-[13px]"><div className="flex items-center justify-between"><span className="font-mono text-[9px] uppercase tracking-[0.06em] text-ink2"><Trans>Add a content warning</Trans></span><button type="button" onClick={returnToKeyboard} className="font-mono text-[9px] uppercase tracking-[0.05em] text-ink2"><Trans>Keyboard</Trans></button></div><div className="flex gap-1.5 overflow-x-auto">{[{ id: "cw" as const, label: t`Content warning`, icon: "warning" }, { id: "spoiler" as const, label: t`Spoiler`, icon: "warning" }, { id: "inline" as const, label: t`Inline`, icon: "eye-slash" }].map((kind) => <button key={kind.id} type="button" onClick={() => chooseWarning(kind.id)} className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-2 text-[11px] font-semibold ${warningKind === kind.id ? "border-transparent bg-accent text-white" : "border-rule bg-surface text-ink"}`}><Icon name={kind.icon} size={13}/>{kind.label}</button>)}</div>{warningKind ? <><div className="flex flex-col gap-1 rounded-[10px] border border-[#c88a4a]/40 bg-[#c88a4a]/10 px-[11px] py-[9px]"><span className="font-mono text-[9px] uppercase tracking-[0.06em] text-[#b0712e]">{warningKind === "spoiler" ? t`Spoiler for` : warningKind === "inline" ? t`Hidden inline` : t`Warning label`}</span><input aria-label={t`Warning text`} value={warningText} onChange={(event) => setWarningText(event.target.value)} placeholder={warningKind === "spoiler" ? t`What does this spoil?` : warningKind === "inline" ? t`Describe the words to hide` : t`What should readers know?`} className="w-full bg-transparent font-serif text-[15px] leading-tight text-ink outline-none" /></div><p className="text-[10px] leading-[1.4] text-ink2">{warningKind === "spoiler" ? t`Readers see the spoiler label and your note before they open the post.` : warningKind === "inline" ? t`Inline spoiler formatting hides only the marked words in the post.` : t`Readers see this warning and your note before the post text, then choose whether to open it.`}</p></> : <p className="text-[11px] leading-[1.4] text-ink2"><Trans>Choose a warning type, then describe what the reader should know.</Trans></p>}<button type="button" role="switch" aria-checked={sensitive} onClick={() => { setSensitive((value) => !value); setMediaPreviewRevealed(false); }} className="flex items-center gap-[11px] border-t border-hair pt-[11px] text-left"><span className="flex-1"><b className="block text-[12px]"><Trans>Mark media as sensitive</Trans></b><span className="block text-[10px] leading-[1.4] text-ink2"><Trans>Attached media stays veiled until a reader reveals it.</Trans></span></span><span className={`relative h-6 w-10 shrink-0 rounded-full p-[3px] transition-colors ${sensitive ? "bg-accent" : "bg-rule"}`}><span className={`block h-[18px] w-[18px] rounded-full bg-surface shadow transition-transform ${sensitive ? "translate-x-4" : "translate-x-0"}`} /></span></button></div>}
        {!useNativeKeyboard && !activePanel && <div className={`mt-2 flex flex-col ${isAndroid ? "gap-[7px]" : "gap-[9px]"}`}>
          <div className="flex h-[30px] items-center justify-around gap-1 px-1">
            {isAndroid && <button type="button" aria-label={t`Emoji`} className="px-1 text-ink2" onClick={() => openAccessoryPanel("emoji")}>☺</button>}
            {(isAndroid ? ["Portra", "portrait", "Porta"] : ['"Portra"', "Portra", "Porto"]).map((word, index) => <button key={word} type="button" onClick={() => typeKeyboardText(word.replace(/"/g, "") + " ")} className={`min-w-0 flex-1 truncate px-2 text-[13px] ${isAndroid ? `rounded-full ${index === 0 ? "bg-black/5 font-semibold text-ink" : "text-ink2"}` : `text-ink ${index ? "border-l border-black/15" : ""} ${index === 1 ? "font-semibold" : ""}`}`}>{word}</button>)}
            {isAndroid && <Icon name="microphone" size={15} className="text-ink2"/>}
          </div>
          {(keyboardLayer === "abc" ? ["qwertyuiop", "asdfghjkl", "zxcvbnm"] : keyboardLayer === "123" ? (isAndroid ? ["1234567890", "@#$_&-+()/", "*\"':;!?"] : ["1234567890", "-/:;()$&@", ".,?!'"]) : (isAndroid ? ["~`|•√π÷×¶", "£¢€¥^°={}\\", "%©®™✓[]"] : ["[]{}#%^*+=", "_\\|~<>€£¥•", ".,?!'"])).map((row, rowIndex) => <div key={`${keyboardLayer}-${rowIndex}`} className={`flex justify-center ${isAndroid ? "gap-1" : "gap-[5px]"} ${rowIndex === 1 ? "px-[4%]" : ""}`}>
            {rowIndex === 2 && keyboardLayer === "abc" && <button type="button" onClick={() => setKeyboardShift((shift) => !shift)} aria-label={t`Shift`} className="h-[38px] min-w-[42px] rounded-[5px] px-2 text-[18px]" style={{ backgroundColor: "var(--keyalt)" }}>⇧</button>}
            {rowIndex === 2 && keyboardLayer !== "abc" && <button type="button" onClick={() => setKeyboardLayer((layer) => layer === "123" ? "sym" : "abc")} className="h-[38px] min-w-[42px] rounded-[5px] px-2 text-[11px]" style={{ backgroundColor: "var(--keyalt)" }}>{keyboardLayer === "123" ? isAndroid ? "=\\" : "#+=" : "ABC"}</button>}
            {Array.from(row).map((letter, letterIndex) => <button key={`${letter}-${letterIndex}`} type="button" onClick={() => typeKeyboardText(letter)} className="h-[38px] min-w-0 flex-1 rounded-[5px] text-[19px] text-ink shadow-sm" style={{ backgroundColor: "var(--key)" }}>{keyboardShift && keyboardLayer === "abc" ? letter.toUpperCase() : letter}</button>)}
            {rowIndex === 2 && <button type="button" onClick={deleteKeyboardText} aria-label={t`Backspace`} className="h-[38px] min-w-[42px] rounded-[5px] px-2 text-[16px]" style={{ backgroundColor: "var(--keyalt)" }}>⌫</button>}
          </div>)}
          <div className={`flex ${isAndroid ? "gap-1" : "gap-[5px]"}`}>
            <button type="button" onClick={() => setKeyboardLayer((layer) => layer === "abc" ? "123" : layer === "123" ? "sym" : "abc")} className="h-[38px] rounded-[5px] px-2 text-[12px]" style={{ backgroundColor: "var(--keyalt)" }}>{keyboardLayer === "abc" ? (isAndroid ? "?123" : "123") : keyboardLayer === "123" ? (isAndroid ? "=\\<" : "#+=") : "ABC"}</button>
            {!isAndroid && <button type="button" onClick={() => openAccessoryPanel("emoji")} aria-label={t`Emoji`} className="h-[38px] rounded-[5px] px-2 text-[16px]" style={{ backgroundColor: "var(--keyalt)" }}>☺</button>}
            {isAndroid && <button type="button" onClick={() => typeKeyboardText(",")} className="h-[38px] rounded-[5px] px-3 text-[16px]" style={{ backgroundColor: "var(--keyalt)" }}>,</button>}
            <button type="button" onClick={() => typeKeyboardText(" ")} aria-label={t`Space`} className="h-[38px] flex-1 rounded-[5px] text-[12px] text-ink2 shadow-sm" style={{ backgroundColor: "var(--key)" }}>{isAndroid ? languageName(postLanguage ?? currentLanguage()) : t`space`}</button>
            {isAndroid && <button type="button" onClick={() => typeKeyboardText(".")} className="h-[38px] rounded-[5px] px-3 text-[16px]" style={{ backgroundColor: "var(--keyalt)" }}>.</button>}
            {!isAndroid && <button type="button" onClick={() => openAccessoryPanel("voice")} aria-label={t`Dictate`} className="h-[38px] rounded-[5px] px-2 text-[16px]" style={{ backgroundColor: "var(--keyalt)" }}>🎙</button>}
            <button type="button" onClick={() => typeKeyboardText("\n")} aria-label={t`Return`} className={`h-[38px] rounded-[5px] px-3 text-[15px] ${isAndroid ? "bg-accent text-white" : "bg-chip text-ink"}`}>{isAndroid ? "↵" : t`return`}</button>
          </div>
          <div className="flex justify-center py-[5px] pb-1"><span className={`rounded-full bg-ink ${isAndroid ? "h-[3px] w-[104px] opacity-55" : "h-[5px] w-[124px] opacity-70"}`}/></div>
        </div>}
      </div>

      {describedItem && <AltTextSheet
        key={describedItem.url}
        item={describedItem}
        isGif={describedItem.file !== undefined && isGif(describedItem.file)}
        canWrite={session !== null && describedItem.file !== undefined && describedItem.kind !== "audio"}
        language={postLanguage ?? currentLanguage()}
        onChange={(alt) => setMedia((items) => items.map((item) => (item.url === describedItem.url ? { ...item, alt } : item)))}
        onClose={() => setDescribing("")}
      />}
      {captionedClip && <CaptionsSheet
        clip={captionedClip}
        captions={clipCaptions.clips[captionedClip.url] ?? {}}
        spoken={spokenLanguage}
        onSpoken={setSpokenLanguage}
        onBluesky={captionedClip.kind === "video" && audience.value === "public"}
        onMake={() => void clipCaptions.make(captionedClip.url, () => uploadOf(captionedClip), clipCaptions.clips[captionedClip.url]?.written?.language ?? (spokenLanguage || undefined))}
        onStop={() => clipCaptions.stop(captionedClip.url)}
        onChange={(next) => clipCaptions.write(captionedClip.url, next)}
        onRemove={() => clipCaptions.forget(captionedClip.url)}
        onClose={() => setCaptionsFor("")}
      />}
      {settingsOpen && (
        <div className="fixed inset-0 z-[10000] flex items-end justify-center">
          <button type="button" aria-label={t`Close post settings`} onClick={() => setSettingsOpen(false)} className="absolute inset-0 bg-black/40" />
          <section aria-label={t`Post settings`} className="relative max-h-[88dvh] w-full max-w-[480px] overflow-y-auto rounded-t-[22px] border-t border-rule bg-surface pb-[calc(env(safe-area-inset-bottom)+20px)] pt-2 shadow-2xl">
            <div className="mx-auto mb-3 h-1 w-[38px] rounded-full bg-rule" />
            <h2 className="px-[18px] pb-2 font-serif text-[19px] font-semibold tracking-[-0.015em]"><Trans>Post settings</Trans></h2>
            <button type="button" onClick={cycleAudience} className="flex w-full items-center gap-3 border-t border-hair px-[18px] py-3 text-left">
              <Icon name="globe" phosphor size={17} className="text-ink2" />
              <span className="min-w-0 flex-1"><span className="block text-[13.5px] font-semibold"><Trans>Audience</Trans></span><span className="text-[11.5px] text-ink2"><Trans>Who this post reaches</Trans></span></span>
              <span className="font-mono text-[10px] uppercase tracking-wide text-accent">{audience.label}</span>
            </button>
            {/* On a reply, whoever started the conversation decides who may answer. An edit can't change either limit. */}
            {!isReply && !editUri && <button type="button" onClick={() => setCanReply((current) => nextLimit(REPLY_LIMITS, current))} className="flex w-full items-center gap-3 border-t border-hair px-[18px] py-3 text-left">
              <Icon name="chat-teardrop-text" phosphor size={17} className="text-ink2" />
              <span className="min-w-0 flex-1"><span className="block text-[13.5px] font-semibold"><Trans>Who can reply</Trans></span><span className="text-[11.5px] text-ink2">{canReply === "Anyone" ? <Trans>No restriction</Trans> : canReply === "Nobody" ? <Trans>People you mention still can</Trans> : canReply === "Mentioned only" ? <Trans>Nobody else can reply</Trans> : <Trans>Plus anyone you mention</Trans>}</span></span>
              <span className="font-mono text-[10px] uppercase tracking-wide text-accent">{named(canReply)}</span>
            </button>}
            {!editUri && <button type="button" onClick={() => setCanQuote((current) => nextLimit(QUOTE_LIMITS, current))} className="flex w-full items-center gap-3 border-t border-hair px-[18px] py-3 text-left">
              <Icon name="quotes" phosphor size={17} className="text-ink2" />
              <span className="min-w-0 flex-1"><span className="block text-[13.5px] font-semibold"><Trans>Who can quote</Trans></span><span className="text-[11.5px] text-ink2">{canQuote === "Anyone" ? <Trans>No restriction</Trans> : canQuote === "Nobody" ? <Trans>Replies still allowed</Trans> : <Trans>On Bluesky, nobody can</Trans>}</span></span>
              <span className="font-mono text-[10px] uppercase tracking-wide text-accent">{named(canQuote)}</span>
            </button>}
            <label className="relative flex items-center gap-3 border-t border-hair px-[18px] py-3 text-left">
              <Icon name="translate" phosphor size={17} className="text-ink2" />
              <span className="min-w-0 flex-1"><span className="block text-[13.5px] font-semibold"><Trans>Language</Trans></span><span className="text-[11.5px] text-ink2"><Trans>Helps filters and translation</Trans></span></span>
              <span className="font-mono text-[10px] uppercase tracking-wide text-accent">{postLanguage ? languageName(postLanguage) : t`Not set`}</span>
              <select aria-label={t`Language of this post`} value={postLanguage ?? ""} onChange={(event) => pickPostLanguage(event.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0">
                {!postLanguage && <option value="">{t`Not set`}</option>}
                {postLanguages(postLanguage).map(({ tag, name }) => <option key={tag} value={tag}>{name}</option>)}
              </select>
            </label>
            <div className="flex items-center gap-3 border-t border-hair px-[18px] py-3 text-left">
              <Icon name="house-line" phosphor size={17} className="text-ink2" />
              <span className="min-w-0 flex-1"><span className="block text-[13.5px] font-semibold"><Trans>Local only</Trans></span><span className="text-[11.5px] text-ink2"><Trans>Stays on your server, never federates</Trans></span></span>
              <span className="font-mono text-[10px] uppercase tracking-wide text-accent"><Trans>Off</Trans></span>
            </div>
            <div className="flex items-center gap-3 border-t border-hair px-[18px] py-3 text-left">
              <Icon name="clock-countdown" phosphor size={17} className="text-ink2" />
              <span className="min-w-0 flex-1"><span className="block text-[13.5px] font-semibold"><Trans>Schedule</Trans></span><span className="text-[11.5px] text-ink2"><Trans>Send later instead of now</Trans></span></span>
              <span className="font-mono text-[10px] uppercase tracking-wide text-accent"><Trans>Now</Trans></span>
            </div>
            <div className="px-[18px] pb-2 pt-4 font-mono text-[10px] uppercase tracking-[0.06em] text-ink2"><Trans>Composer</Trans></div>
            {[
              { label: t`Live preview`, detail: t`Show how the post lands as you write it`, icon: "layout", phosphor: true, value: livePreview, toggle: () => setLivePreview((value) => !value) },
              { label: t`Keep unsent posts`, detail: t`Offer to save a draft when you leave the composer`, icon: "floppy-disk", phosphor: true, value: keepUnsent, toggle: () => setKeepUnsent((value) => !value) },
              { label: t`Warn me if I post without alt text`, detail: t`Asks once before an undescribed image goes out`, icon: "text-aa", phosphor: true, value: altNag, toggle: () => setSettingEnabled("alt-nag", !altNag) },
              { label: t`Hashtag insights`, detail: t`Suggest tags as you type, with how widely each is used`, icon: "hash", phosphor: true, value: hashtagInsights, toggle: () => setHashtagInsights((value) => !value) },
            ].map((item) => (
              <button key={item.label} type="button" role="switch" aria-checked={item.value} onClick={item.toggle} className="flex w-full items-center gap-3 border-t border-hair px-[18px] py-3 text-left">
                <Icon name={item.icon} size={17} phosphor={item.phosphor} className="text-ink2" />
                <span className="min-w-0 flex-1"><span className="block text-[13.5px] font-semibold">{item.label}</span><span className="text-[11.5px] text-ink2">{item.detail}</span></span>
                <span className={`relative h-[22px] w-[38px] shrink-0 rounded-full transition-colors ${item.value ? "bg-accent" : "bg-chip"}`}><span className={`absolute top-[3px] h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${item.value ? "translate-x-[19px]" : "translate-x-[3px]"}`} /></span>
              </button>
            ))}
            <div className="flex w-full items-center gap-3 border-t border-hair px-[18px] py-3 text-left">
              <Icon name="rows" phosphor size={17} className="text-ink2" />
              <span className="min-w-0 flex-1"><span className="block text-[13.5px] font-semibold"><Trans>Suggestion style</Trans></span><span className="text-[11.5px] text-ink2"><Trans>Strip keeps the draft visible. List shows more tags at once.</Trans></span></span>
              <button type="button" onClick={() => setSuggestionStyle((value) => value === "Strip" ? "List" : "Strip")} aria-label={t`Suggestion style: ${named(suggestionStyle)}. Change style`} className="shrink-0 border-0 bg-transparent p-0 font-mono text-[11px] uppercase tracking-[0.036em] text-accent active:opacity-70">{named(suggestionStyle)}</button>
            </div>
          </section>
        </div>
      )}
      {(leavePrompt || altPrompt) && <div className="fixed inset-0 z-[11000] flex items-center justify-center bg-black/45 px-[34px]" role="presentation" onClick={() => { setLeavePrompt(false); setAltPrompt(false); }}><section role="dialog" aria-modal="true" aria-labelledby="composer-dialog-title" onClick={(event) => event.stopPropagation()} className="w-full max-w-[300px] rounded-[24px] border border-rule bg-surface p-3 shadow-2xl"><div className="px-2 py-2 text-center"><h2 id="composer-dialog-title" className="font-serif text-[19px] font-semibold">{leavePrompt ? (editUri ? t`Leave without saving?` : t`Save this as a draft?`) : t`Missing alt text`}</h2><p className="mt-1 text-[11.5px] leading-relaxed text-ink2">{leavePrompt ? editUri ? t`Your post stays as it was before this edit.` : keepUnsent ? t`Unsent posts are kept for 30 days. Attachments, warnings and formatting come back with it.` : t`Auto-save is off in Composer settings, so leaving without saving loses this post.` : plural(missingAltCount, { one: "# attachment has no description. Screen readers will skip it.", other: "# attachments have no description. Screen readers will skip them." })}</p></div><div className="flex flex-col items-center gap-1.5 rounded-[18px] bg-tint p-2">{!(leavePrompt && editUri) && <button type="button" onClick={leavePrompt ? saveDraft : () => { setAltPrompt(false); setDescribing(media.find((item) => !item.alt.trim())?.url ?? ""); }} className="h-[38px] w-full max-w-[190px] rounded-full bg-accent text-[13px] font-bold text-white">{leavePrompt ? t`Save draft` : t`Add alt text`}</button>}<button type="button" onClick={() => { if (leavePrompt) setLeavePrompt(false); else { setAltPrompt(false); void lookAndSend(); } }} className="h-[38px] w-full max-w-[190px] rounded-full border border-rule bg-surface text-[13px] font-semibold">{leavePrompt ? (editUri ? t`Keep editing` : t`Keep writing`) : t`Post anyway`}</button>{leavePrompt && <button type="button" onClick={() => { setLeavePrompt(false); goBackToOpener(); }} className="h-[34px] w-full max-w-[190px] rounded-full text-[13px] font-semibold text-[#c8412a]">{editUri ? t`Discard changes` : t`Discard post`}</button>}</div></section></div>}
      {secondLook && <SecondLookDialog look={secondLook} onChange={() => setSecondLook(null)} onPost={() => { setSecondLook(null); void send(); }}/>}
      {toast && <div role="status" className="fixed bottom-[calc(env(safe-area-inset-bottom)+72px)] left-1/2 z-[12000] -translate-x-1/2 rounded-full bg-ink px-4 py-2.5 text-center text-xs text-bg shadow-xl">{toast}</div>}
      </div>
    </Screen>
  );
}
