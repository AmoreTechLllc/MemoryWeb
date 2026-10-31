import { useLayoutEffect, useRef, useState } from "react";
import type { Router } from "framework7/types";
import Avatar from "../../components/ui/Avatar";
import Icon from "../../components/ui/Icon";
import Screen from "../../components/Screen";
import { designAvatar, designPhoto } from "../../lib/designAssets";
import { goBack } from "../../lib/nav";
import { getPlatform } from "../../lib/platform";
import { posts } from "../../mocks/posts";

const audiences = [
  { label: "Public", icon: "globe-simple" },
  { label: "Followers", icon: "users-three" },
  { label: "Mentioned", icon: "at" },
] as const;
const musicServiceColors: Record<string, string> = {
  Spotify: "#1db954",
  "Apple Music": "#fa2d48",
  SoundCloud: "#ff5500",
  "YouTube Music": "#ff0033",
};

function MusicServiceIcon({ service, size = 13, color = "currentColor" }: { service: string; size?: number; color?: string }) {
  if (service === "All") return <span style={{ color }}><Icon name="waves" size={size}/></span>;
  if (service === "Spotify") return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="currentColor" style={{ color }}><circle cx="12" cy="12" r="11"/><path d="M5.5 9c4.4-1.2 9.7-.6 13.1 1.4M6.4 12.2c3.8-1 8-.5 10.9 1.2m-9.8 1.8c3-.7 6.3-.3 8.7 1" fill="none" stroke="var(--surface)" strokeWidth="1.7" strokeLinecap="round"/></svg>;
  if (service === "Apple Music") return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="currentColor" style={{ color }}><path d="M16.7 1.8c-.1 1.5-.6 2.6-1.5 3.6-.9 1-2 1.5-3.4 1.4-.1-1.3.4-2.5 1.3-3.5 1-.9 2.1-1.4 3.6-1.5ZM20.8 17.2c-.4.9-.9 1.8-1.5 2.6-.8 1.1-1.7 2.5-3.1 2.5-1.2 0-1.6-.8-3.3-.8s-2.2.8-3.4.8c-1.3 0-2.3-1.3-3.1-2.4C4.2 16.9 4 12.4 5.5 10.1c1.1-1.7 2.8-2.7 4.6-2.7 1.4 0 2.4.8 3.5.8 1.1 0 2.3-.9 3.9-.8 1.6.1 3 .9 4 2.2-3.5 1.9-3 6.6-.7 7.6Z"/></svg>;
  if (service === "SoundCloud") return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="currentColor" style={{ color }}><path d="M3 13v5M6 10v8M9 8v10M12 7v11h8.1a3.9 3.9 0 0 0 .3-7.8A6.5 6.5 0 0 0 12 7Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>;
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="currentColor" style={{ color }}><path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.6 3.6 12 3.6 12 3.6s-7.6 0-9.4.5A3 3 0 0 0 .5 6.2 31 31 0 0 0 0 12a31 31 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.8.5 9.4.5 9.4.5s7.6 0 9.4-.5a3 3 0 0 0 2.1-2.1A31 31 0 0 0 24 12a31 31 0 0 0-.5-5.8ZM9.6 15.7V8.3l6.3 3.7-6.3 3.7Z"/></svg>;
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

type FormatMark = "B" | "I" | "U" | "Spoiler" | "Link";
type FormatRange = { start: number; end: number; mark: FormatMark };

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

function readCaretOffset(root: HTMLElement) {
  const selection = window.getSelection();
  if (!selection?.focusNode || !root.contains(selection.focusNode)) return null;
  const range = document.createRange();
  range.selectNodeContents(root);
  range.setEnd(selection.focusNode, selection.focusOffset);
  return range.toString().length;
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

export default function ComposePage({ f7route }: { f7route: Router.Route }) {
  const [text, setText] = useState("");
  const [media, setMedia] = useState<Array<{ url: string; dataUrl: string; name: string; alt: string }>>([]);
  const [pollOpen, setPollOpen] = useState(false);
  const [pollQuestion, setPollQuestion] = useState("");
  const [pollOptions, setPollOptions] = useState(["", ""]);
  const [warningOpen, setWarningOpen] = useState(false);
  const [warningText, setWarningText] = useState("");
  const [warningKind, setWarningKind] = useState<"cw" | "spoiler" | "inline" | "">("");
  const [sensitive, setSensitive] = useState(false);
  const [activePanel, setActivePanel] = useState<"" | "gif" | "music" | "voice" | "warn" | "emoji">("");
  const [gateOpen, setGateOpen] = useState(false);
  const [gifSearch, setGifSearch] = useState("");
  const [emojiSearch, setEmojiSearch] = useState("");
  const [emojiCategory, setEmojiCategory] = useState("recent");
  const [gifTab, setGifTab] = useState("Trending");
  const [musicSearch, setMusicSearch] = useState("");
  const [musicService, setMusicService] = useState("All");
  const [selectedTrack, setSelectedTrack] = useState<{ title: string; sub: string; service: string } | null>(null);
  const [recordingVoice, setRecordingVoice] = useState(false);
  const [voiceAttached, setVoiceAttached] = useState(false);
  const [formatOpen, setFormatOpen] = useState(false);
  const [activeFormat, setActiveFormat] = useState<FormatMark | "">("");
  const [keyboardLayer, setKeyboardLayer] = useState<"abc" | "123" | "sym">("abc");
  const [keyboardShift, setKeyboardShift] = useState(false);
  const [formatRanges, setFormatRanges] = useState<FormatRange[]>([]);
  const [leavePrompt, setLeavePrompt] = useState(false);
  const [altPrompt, setAltPrompt] = useState(false);
  const [altEditingIndex, setAltEditingIndex] = useState<number | null>(null);
  const [toast, setToast] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const textInput = useRef<HTMLDivElement>(null);
  const [caretOffset, setCaretOffset] = useState(0);
  const isAndroid = getPlatform() === "android";
  const firstAltInput = useRef<HTMLInputElement>(null);
  const returnToKeyboard = () => {
    setActivePanel("");
    textInput.current?.focus();
  };
  const openAccessoryPanel = (panel: "gif" | "music" | "voice" | "warn" | "emoji") => {
    setActivePanel(panel);
    textInput.current?.blur();
  };
  const chooseWarning = (kind: "cw" | "spoiler" | "inline") => {
    if (warningKind === kind) {
      setWarningKind("");
      setWarningOpen(false);
      setWarningText("");
      setSensitive(false);
      if (kind === "inline") setActiveFormat("");
      return;
    }
    setWarningKind(kind);
    setWarningOpen(true);
    setGateOpen(false);
    setWarningText(kind === "cw" ? "Long thread about a funeral" : kind === "spoiler" ? "Darlington, final ten laps" : "Selected words hide behind ||pipes||");
    setSensitive(kind === "spoiler");
    if (kind === "inline") setActiveFormat("Spoiler");
  };
  const [audienceIndex, setAudienceIndex] = useState(0);
  const [previewOpened, setPreviewOpened] = useState(false);
  const [dismissedLink, setDismissedLink] = useState("");
  const [canReply, setCanReply] = useState("Everyone");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [livePreview, setLivePreview] = useState(true);
  const [keepUnsent, setKeepUnsent] = useState(true);
  const [altNag, setAltNag] = useState(true);
  const [hashtagInsights, setHashtagInsights] = useState(true);
  const [suggestionStyle, setSuggestionStyle] = useState<"Strip" | "List">("Strip");
  const [multipleChoices, setMultipleChoices] = useState(false);
  const [pollDuration, setPollDuration] = useState("1 day");
  const composeParams = new URL(f7route.url, window.location.origin).searchParams;
  const replyToId = composeParams.get("replyTo");
  const quoteToId = composeParams.get("quoteTo");
  const parent = posts.find((post) => post.id === (replyToId ?? quoteToId));
  const isReply = !!replyToId && !!parent;
  const isQuote = !isReply && !!quoteToId && !!parent;
  const characterCount = Array.from(text).length;
  const warningBadge = warningKind === "spoiler" ? "Spoiler" : warningKind === "inline" ? "Hidden words" : "Content warning";
  const previewBodyGated = warningOpen && warningKind !== "inline" && !previewOpened && !gateOpen;
  const previewBodyClipped = !previewOpened && characterCount > 210 && !gateOpen;
  const detectedLink = text.match(/https?:\/\/[^\s]+/)?.[0] ?? "";
  const visibleLink = detectedLink && detectedLink !== dismissedLink ? detectedLink : "";
  const linkHost = visibleLink ? visibleLink.replace(/^https?:\/\//, "").split(/[/?#]/)[0] : "";
  const audience = audiences[audienceIndex];
  const cycleAudience = () => setAudienceIndex((current) => (current + 1) % audiences.length);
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
  const closeComposer = () => {
    if (text.trim() || media.length || pollOpen || warningOpen || selectedTrack || voiceAttached) {
      setLeavePrompt(true);
      return;
    }
    goBack("/");
  };
  const saveDraft = () => {
    try {
      const drafts = JSON.parse(localStorage.getItem("paper:composer-drafts") || "[]") as Array<Record<string, unknown>>;
      drafts.unshift({ text, media, pollQuestion, pollOptions, multipleChoices, pollDuration, selectedTrack, voiceAttached, warningText, warningKind, sensitive, audienceIndex, canReply, activeFormat, formatRanges, savedAt: new Date().toISOString() });
      localStorage.setItem("paper:composer-drafts", JSON.stringify(drafts.slice(0, 20)));
      setLeavePrompt(false);
      goBack("/");
    } catch {
      showToast("Could not save this draft on this device");
    }
  };
  const showToast = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 2200);
  };
  const addFiles = (files: FileList | null) => {
    if (!files) return;
    const images = Array.from(files).filter((file) => file.type.startsWith("image/"));
    Promise.all(images.map((file) => new Promise<{ url: string; dataUrl: string; name: string; alt: string }>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve({ url: URL.createObjectURL(file), dataUrl: String(reader.result), name: file.name, alt: "" });
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    }))).then((additions) => setMedia((current) => [...current, ...additions].slice(0, 4))).catch(() => showToast("Could not read that image"));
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
  const applyHashtagSuggestion = (tag: string) => {
    const next = text.replace(/#[\w]*$/, tag);
    handleTextChange(next);
    setCaretOffset(next.length);
    textInput.current?.focus({ preventScroll: true });
  };
  useLayoutEffect(() => {
    const editor = textInput.current;
    if (editor && document.activeElement === editor) restoreCaretOffset(editor, caretOffset);
  }, [text, formatRanges, caretOffset, activeFormat]);
  const handlePost = () => {
    if (!text.trim() && !media.length && !pollOpen && !selectedTrack && !voiceAttached) return;
    if (characterCount > 500) {
      showToast("Posts can be up to 500 characters");
      return;
    }
    if (altNag && missingAltCount) {
      setAltPrompt(true);
      return;
    }
    showToast("Posting will be available when the backend is connected");
  };

  return (
    <Screen ownHeader contentClassName="flex h-full min-h-0 flex-col px-3 pb-[calc(env(safe-area-inset-bottom)+16px)] pt-[calc(env(safe-area-inset-top)+12px)]">
      <header className="flex shrink-0 items-center gap-3 px-1 pb-3">
        <button type="button" onClick={closeComposer} aria-label="Back" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-chip">
          <Icon name="caret-left" size={17} />
        </button>
        <h1 className="flex-1 text-center font-serif text-[25px] font-semibold leading-none tracking-[-0.022em]">
          {isReply ? "reply." : isQuote ? "quote." : "new post."}
        </h1>
        <div className="flex shrink-0 items-center gap-2">
          <button type="button" onClick={() => setSettingsOpen(true)} aria-label="Post settings" className="grid h-9 w-9 place-items-center rounded-full bg-chip text-ink">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-[17px] w-[17px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M4 8h16M4 16h16"/><circle cx="9" cy="8" r="2" fill="var(--chip)"/><circle cx="15" cy="16" r="2" fill="var(--chip)"/></svg>
          </button>
          <button type="button" onClick={handlePost} title="Post" aria-label={isReply ? "Post reply" : "Post"} className="grid h-9 w-9 place-items-center rounded-full bg-accent text-white">
            <Icon name="paper-plane-right" size={17} filled />
          </button>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-1 pb-3">
        {parent && (
          <section aria-label="Post you are replying to" className="mb-3 rounded-[18px] border border-hair bg-tint px-3.5 py-3">
            <div className="mb-2 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.06em] text-ink2">
              <Icon name="arrow-left" size={13} />
              <span>{isQuote ? "Quoting" : "Replying to"}</span>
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
            <Avatar name="Mara Okonjo" src={designAvatar("Mara Okonjo")} size={34} />
            <span className="min-w-0 truncate text-[14px] font-bold">Mara Okonjo</span>
            <Icon name="seal-check" size={14} filled className="shrink-0 text-accent" />
            <button type="button" onClick={cycleAudience} aria-label={`Audience: ${audience.label}. Change audience`} className="ml-auto flex h-[30px] shrink-0 items-center gap-1.5 rounded-full border border-rule bg-surface px-2.5 font-mono text-[10px] uppercase tracking-[0.045em] text-ink2">
              <Icon name={audience.icon} size={13} />
              {audience.label}
            </button>
          </div>
          <div
            ref={textInput}
            contentEditable
            autoFocus
            suppressContentEditableWarning
            inputMode="none"
            role="textbox"
            aria-multiline="true"
            aria-label={isReply ? "Write your reply" : isQuote ? "Write your quote" : "Write your post"}
            data-placeholder={isReply ? "Write your reply" : "What’s happening?"}
            onInput={(event) => {
              const element = event.currentTarget;
              const next = element.innerText.replace(/\r\n/g, "\n");
              setCaretOffset(readCaretOffset(element) ?? next.length);
              handleTextChange(next);
              setDismissedLink("");
            }}
            onKeyUp={(event) => setCaretOffset(readCaretOffset(event.currentTarget) ?? caretOffset)}
            onMouseUp={(event) => setCaretOffset(readCaretOffset(event.currentTarget) ?? caretOffset)}
            className="min-h-[150px] w-full flex-1 whitespace-pre-wrap break-words border-0 bg-transparent p-0 font-serif text-[17px] leading-[1.42] text-ink outline-none empty:before:pointer-events-none empty:before:content-[attr(data-placeholder)] empty:before:text-ink2 focus:ring-0"
          >{renderFormattedText(text, formatRanges)}</div>
          {visibleLink && <div className="mt-2 flex min-h-[64px] overflow-hidden rounded-[12px] border border-rule bg-tint">
            <span aria-hidden="true" className="w-16 shrink-0 bg-cover bg-center" style={{ backgroundImage: `url("${designPhoto("paper-hero-1", 220)}")` }} />
            <span className="min-w-0 flex-1 self-center px-3 py-2"><span className="block truncate font-mono text-[8px] uppercase tracking-[0.08em] text-ink2">{linkHost}</span><span className="mt-0.5 block text-[12px] font-semibold leading-tight">{linkHost}</span></span>
            <button type="button" onClick={() => setDismissedLink(visibleLink)} aria-label="Remove link preview" className="mr-2 mt-2 grid h-6 w-6 shrink-0 place-items-center self-start rounded-full bg-surface text-ink2"><Icon name="x" size={13} /></button>
          </div>}
          {pollOpen && <div className="mt-3 rounded-[14px] border border-rule bg-tint p-3"><div className="mb-2 flex items-center justify-between"><span className="font-mono text-[10px] uppercase tracking-[0.06em] text-ink2">Poll</span><button type="button" onClick={() => setPollOpen(false)} aria-label="Remove poll"><Icon name="x" size={15}/></button></div><input value={pollQuestion} onChange={(event) => setPollQuestion(event.target.value)} placeholder="Add poll question…" className="w-full border-0 bg-transparent text-sm outline-none placeholder:text-ink2"/><div className="mt-2 space-y-2">{pollOptions.map((option, index) => <div key={index} className="flex items-center gap-2 rounded-lg border border-rule bg-surface px-3 py-2"><input value={option} onChange={(event) => setPollOptions((items) => items.map((item, itemIndex) => itemIndex === index ? event.target.value : item))} placeholder={`Option ${index + 1}`} className="min-w-0 flex-1 bg-transparent text-xs outline-none"/>{pollOptions.length > 2 && <button type="button" onClick={() => setPollOptions((items) => items.filter((_, itemIndex) => itemIndex !== index))} aria-label={`Remove option ${index + 1}`}><Icon name="x" size={13}/></button>}</div>)}</div>{pollOptions.length < 4 && <button type="button" onClick={() => setPollOptions((items) => [...items, ""])} className="mt-2 text-xs font-semibold text-accent">+ Add option</button>}<div className="mt-3 flex items-center justify-between border-t border-hair pt-2 text-[11px] text-ink2"><button type="button" role="switch" aria-checked={multipleChoices} onClick={() => setMultipleChoices((value) => !value)} className="flex items-center gap-1.5"><span className={`grid h-4 w-4 place-items-center rounded-full border ${multipleChoices ? "border-accent bg-accent text-white" : "border-ink2"}`}>{multipleChoices && <Icon name="check" size={10}/>}</span>Allow multiple choices</button><select aria-label="Poll duration" value={pollDuration} onChange={(event) => setPollDuration(event.target.value)} className="bg-transparent text-[11px] text-ink2 outline-none"><option>1 day</option><option>1 hour</option><option>6 hours</option><option>3 days</option><option>7 days</option></select></div></div>}
          {media.length > 0 && <div className="mt-3 grid grid-cols-2 gap-2">{media.map((item, index) => <div key={item.url} className="relative overflow-hidden rounded-xl border border-rule bg-tint"><div className="relative aspect-square"><img src={item.url} alt={item.alt} className="h-full w-full object-cover"/><button type="button" onClick={() => { setAltEditingIndex(index); requestAnimationFrame(() => firstAltInput.current?.focus()); }} aria-label={item.alt ? `Edit alt text for ${item.name}` : `Add alt text for ${item.name}`} className={`absolute bottom-1.5 left-1.5 rounded-[5px] border border-white/30 px-1.5 py-[3px] font-mono text-[9px] tracking-[0.05em] text-white ${item.alt ? "bg-accent" : "bg-black/65"}`}>{item.alt ? "ALT" : "+ ALT"}</button><button type="button" onClick={() => { URL.revokeObjectURL(item.url); setMedia((items) => items.filter((_, itemIndex) => itemIndex !== index)); setAltEditingIndex(null); }} aria-label={`Remove ${item.name}`} className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-black/65 text-white"><Icon name="x" size={13}/></button></div>{altEditingIndex === index && <input autoFocus ref={firstAltInput} aria-label={`Alt text for ${item.name}`} value={item.alt} onChange={(event) => setMedia((items) => items.map((entry, itemIndex) => itemIndex === index ? { ...entry, alt: event.target.value } : entry))} onBlur={() => setAltEditingIndex(null)} placeholder="Describe this image…" className="w-full bg-surface px-2.5 py-2 text-xs outline-none"/>}</div>)}</div>}
          {selectedTrack && <div className="mt-3 flex items-center gap-2.5 rounded-[14px] border border-rule bg-tint p-2.5"><span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-lg" style={{ background: `linear-gradient(145deg, hsl(${trackArtHues[selectedTrack.title] ?? 208} 28% 46%), hsl(${((trackArtHues[selectedTrack.title] ?? 208) + 40) % 360} 24% 30%))` }}><span className="absolute -bottom-1 -right-1 grid h-4 w-4 place-items-center rounded-full bg-surface" style={{ color: musicServiceColors[selectedTrack.service] }}><MusicServiceIcon service={selectedTrack.service} size={11}/></span></span><span className="min-w-0 flex-1"><b className="block truncate text-xs">{selectedTrack.title}</b><span className="block truncate text-[10px] text-ink2">{selectedTrack.sub}</span></span><button type="button" onClick={() => setSelectedTrack(null)} aria-label="Remove song"><Icon name="x" size={14}/></button></div>}
          {voiceAttached && <div className="mt-3 flex items-center gap-2 rounded-xl border border-rule bg-tint px-3 py-2 text-xs"><Icon name="microphone" size={16} className="text-accent"/><span className="flex-1">Voice note · 0:08</span><button type="button" onClick={() => setVoiceAttached(false)} aria-label="Remove voice note"><Icon name="x" size={14}/></button></div>}
          <div className="mt-3 flex items-center justify-between border-t border-hair pt-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.045em] text-ink2">{media.length ? (missingAltCount ? "Alt text missing" : "All media described") : "Draft"}</span>
            <span className={`text-[11.5px] ${characterCount > 500 ? "font-semibold text-[#c8412a]" : "text-ink2"}`}>
              <strong className="font-semibold">{characterCount}</strong> of 500 characters
            </span>
          </div>
        </section>
        {livePreview && (text.trim() || media.length > 0 || selectedTrack || voiceAttached) && <section className="mt-3"><div className="mb-2 flex items-center gap-2"><span className="font-mono text-[10px] uppercase tracking-[0.06em] text-ink2">Live preview</span><span className="h-px flex-1 bg-rule"/><div className="flex rounded-full bg-chip p-0.5 font-mono text-[8px] uppercase tracking-[0.04em]"><button type="button" onClick={() => setPreviewOpened(false)} className={`rounded-full px-2 py-1 ${!previewOpened ? "bg-surface text-ink" : "text-ink2"}`}>In timeline</button><button type="button" onClick={() => setPreviewOpened(true)} className={`rounded-full px-2 py-1 ${previewOpened ? "bg-surface text-ink" : "text-ink2"}`}>Opened</button></div></div><article className={`border border-rule bg-surface ${previewOpened ? "rounded-[20px] p-4" : "rounded-[16px] p-3.5"}`}><div className="mb-2 flex items-center gap-2"><Avatar name="Mara Okonjo" src={designAvatar("Mara Okonjo")} size={30}/><div className="min-w-0 flex-1"><div className="flex items-center gap-1 text-[13px] font-bold">Mara Okonjo <Icon name="seal-check" size={13} filled className="text-accent"/></div><p className="font-mono text-[10px] text-ink2">@mara.paper · now</p></div><Icon name="dots-three" size={15} className="text-ink2"/></div>{warningOpen && <span className="mb-2 inline-flex rounded-full border border-[#c88a4a]/40 bg-[#c88a4a]/15 px-2.5 py-1 font-mono text-[10px] uppercase text-[#b0712e]">{warningBadge}</span>}{text.trim() && !previewBodyGated && <p className={`whitespace-pre-wrap font-serif leading-[1.42] ${previewOpened ? "text-[17.5px]" : "text-[16px]"} ${previewBodyClipped ? "line-clamp-6" : ""}`}>{renderFormattedText(text, formatRanges)}</p>}{!previewOpened && text.trim() && (warningOpen && warningKind !== "inline" || characterCount > 210) && <button type="button" onClick={() => setGateOpen((value) => !value)} className="mt-2 self-start rounded-[7px] border border-rule bg-transparent px-3 py-1.5 font-mono text-[9px] uppercase tracking-[0.05em]">{gateOpen ? "Show less" : "Show more"}</button>}{visibleLink && <div className="mt-3 overflow-hidden rounded-xl border border-rule bg-tint px-3 py-2"><p className="font-mono text-[8px] uppercase tracking-wide text-ink2">{linkHost}</p><p className="text-xs font-semibold">{linkHost}</p></div>}{media.length > 0 && <div className="mt-3 grid grid-cols-2 gap-1 overflow-hidden rounded-xl">{media.map((item) => <div key={item.url} className="relative"><img src={item.url} alt={item.alt} className={`w-full object-cover ${previewOpened ? "aspect-square" : "aspect-[4/3]"} ${sensitive ? "blur-[22px] saturate-[.7]" : ""}`} />{item.alt.trim() && !sensitive && <span className="absolute bottom-[7px] left-[7px] rounded-[5px] border border-white/30 bg-black/65 px-1.5 py-[3px] font-mono text-[9px] tracking-[0.05em] text-white">ALT</span>}{sensitive && <span className="absolute inset-0 grid place-items-center bg-black/45 font-mono text-[9px] uppercase tracking-wide text-white">Tap to reveal</span>}</div>)}</div>}{selectedTrack && <div className="mt-3 flex items-center gap-2 rounded-xl bg-tint p-2 text-xs"><Icon name="music-note" size={15} className="text-accent"/><span className="font-semibold">{selectedTrack.title}</span><span className="text-ink2">· {selectedTrack.sub}</span></div>}{voiceAttached && <div className="mt-3 flex items-center gap-2 rounded-xl bg-tint p-2 text-xs"><Icon name="microphone" size={15} className="text-accent"/>Voice note · 0:08</div>}{pollOpen && <div className="mt-3 rounded-xl border border-rule bg-tint p-3"><p className="text-sm font-semibold">{pollQuestion || "Poll question"}</p>{pollOptions.map((option, index) => <div key={index} className="mt-2 rounded-lg border border-rule bg-surface px-3 py-2 text-xs">{option || `Option ${index + 1}`}</div>)}</div>}</article></section>}
      </div>

      <div className="shrink-0 border-t border-rule bg-kbplate px-2 pb-[calc(env(safe-area-inset-bottom)+6px)] pt-2">
        {formatOpen && <div className="mb-2 flex gap-1.5 overflow-x-auto">{["B", "I", "U", "Spoiler", "Link"].map((mark) => <button key={mark} type="button" onClick={() => applyFormat(mark)} aria-pressed={activeFormat === mark} className={`flex shrink-0 items-center justify-center rounded-full border px-[13px] py-[7px] text-[11.5px] font-semibold ${activeFormat === mark ? "border-transparent bg-accent text-white" : "border-rule bg-surface text-ink"} ${mark === "B" ? "min-w-10 font-serif font-bold" : mark === "I" ? "min-w-10 font-serif italic" : mark === "U" ? "min-w-10 font-serif underline underline-offset-2" : ""}`}>{mark}</button>)}</div>}
        {activePanel === "emoji" && <div className="-mx-2 mb-2 flex h-[274px] shrink-0 flex-col bg-kbplate px-2 py-2"><div className="flex shrink-0 items-center gap-2 rounded-lg bg-chip px-2.5 py-2 text-xs text-ink2"><Icon name="magnifying-glass" size={14}/><input value={emojiSearch} onChange={(event) => setEmojiSearch(event.target.value)} placeholder="Search Emoji" className="min-w-0 flex-1 bg-transparent outline-none"/></div>{isAndroid && <div className="flex shrink-0 justify-around border-b border-hair px-1 py-2">{emojiCategories.map((category) => <button key={category.id} type="button" onClick={() => setEmojiCategory(category.id)} aria-label={category.id} className={`grid h-8 w-9 place-items-center rounded-lg ${emojiCategory === category.id ? "bg-keyalt text-ink" : "text-ink2"}`}><Icon name={category.icon} size={17}/></button>)}</div>}<div className="min-h-0 flex-1 overflow-y-auto pt-2"><p className="mb-1 text-[12px] font-semibold text-ink2">{emojiCategory === "recent" ? "Frequently used" : emojiCategory}</p><div className="grid grid-cols-8 gap-y-1">{Array.from(emojiCategories.find((category) => category.id === emojiCategory)?.items ?? emojiCategories[1].items).filter((emoji) => !emojiSearch || emoji.includes(emojiSearch)).map((emoji, index) => <button key={`${emoji}-${index}`} type="button" onClick={() => typeKeyboardText(emoji)} className="grid h-9 place-items-center text-[22px]">{emoji}</button>)}</div></div><button type="button" onClick={returnToKeyboard} className="h-[34px] shrink-0 rounded-lg bg-keyalt px-4 text-[12px] font-semibold">ABC</button></div>}
        {activePanel === "gif" && <div className="-mx-2 mb-2 flex h-[274px] shrink-0 flex-col bg-bg px-3 py-2.5"><div className="mb-2 flex items-center gap-2"><Icon name="magnifying-glass" size={15} className="text-ink2"/><input value={gifSearch} onChange={(event) => setGifSearch(event.target.value)} placeholder="Search GIFs" className="min-w-0 flex-1 bg-transparent text-xs outline-none"/><button type="button" onClick={returnToKeyboard} className="font-mono text-[9px] uppercase text-ink2">Keyboard</button></div><div className="mb-2 flex gap-1 overflow-x-auto">{["Trending", "Reactions", "Sea", "Film", "Slow"].map((tab) => <button key={tab} type="button" onClick={() => setGifTab(tab)} className={`rounded-full px-2.5 py-1 font-mono text-[9px] uppercase ${gifTab === tab ? "bg-accent text-white" : "bg-chip text-ink2"}`}>{tab}</button>)}</div><div className="grid min-h-0 flex-1 grid-cols-3 gap-1 overflow-y-auto">{["Tide coming in", "Shutter click", "Slow clap", "Rain on glass", "Lighthouse sweep", "Wave break"].filter((label) => label.toLowerCase().includes(gifSearch.toLowerCase())).map((label, index) => { const url = designPhoto(["paper-hero-1", "paper-hero-2", "paper-hero-3", "paper-hero-4", "paper-hero-5", "paper-bench"][index], 320); return <button key={label} type="button" onClick={() => { setMedia((items) => [...items, { url, dataUrl: url, name: `${label}.gif`, alt: label }].slice(0, 4)); returnToKeyboard(); }} className="relative aspect-[4/3] overflow-hidden rounded-lg bg-cover bg-center text-left" style={{ backgroundImage: `url("${url}")` }}><span className="absolute bottom-1 left-1 rounded bg-black/65 px-1.5 py-1 text-[9px] text-white">{label}</span></button>; })}</div><div className="mt-2 border-t border-hair pt-2 font-mono text-[9px] uppercase tracking-wide text-ink2">GIFs by Klipy</div></div>}
        {activePanel === "music" && <div className="-mx-2 mb-2 flex h-[274px] shrink-0 flex-col overflow-y-auto bg-bg px-3 py-2.5"><div className="mb-2 flex items-center gap-2 rounded-full bg-chip px-3 py-2"><Icon name="magnifying-glass" size={14} className="text-ink2"/><input value={musicSearch} onChange={(event) => setMusicSearch(event.target.value)} placeholder="Search a song" className="min-w-0 flex-1 bg-transparent text-xs outline-none"/><button type="button" onClick={returnToKeyboard} className="font-mono text-[9px] uppercase text-ink2">Keyboard</button></div><div className="mb-2 flex gap-1 overflow-x-auto">{["All", "Spotify", "Apple Music", "SoundCloud", "YouTube Music"].map((service) => <button key={service} type="button" onClick={() => setMusicService(service)} className={`shrink-0 rounded-full px-2.5 py-1 font-mono text-[9px] ${musicService === service ? "bg-accent text-white" : "bg-chip text-ink2"}`}><MusicServiceIcon service={service} size={12} color={service === musicService ? "currentColor" : musicServiceColors[service]}/>{service}</button>)}</div><p className="mb-1 px-1 font-mono text-[9px] uppercase tracking-wide text-ink2">{musicService === "All" ? "What people are listening to" : musicService}</p>{tracks.map((track) => <button key={track.title} type="button" onClick={() => { setSelectedTrack(track); returnToKeyboard(); }} className="flex w-full items-center gap-2.5 border-t border-hair py-2 text-left"><span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-lg" style={{ background: `linear-gradient(145deg, hsl(${trackArtHues[track.title] ?? 208} 28% 46%), hsl(${((trackArtHues[track.title] ?? 208) + 40) % 360} 24% 30%))` }}><span className="absolute -bottom-1 -right-1 grid h-4 w-4 place-items-center rounded-full bg-surface" style={{ color: musicServiceColors[track.service] }}><MusicServiceIcon service={track.service} size={11}/></span></span><span className="min-w-0 flex-1"><span className="block truncate text-xs font-semibold">{track.title}</span><span className="block truncate text-[10px] text-ink2">{track.sub}</span></span><Icon name="plus" size={14} className="text-ink2"/></button>)}</div>}
        {activePanel === "voice" && <div className="-mx-2 mb-2 flex h-[274px] shrink-0 flex-col items-center justify-center gap-4 bg-bg px-5"><span className="font-mono text-[9px] uppercase tracking-wide text-ink2">Voice note · max 2:00</span><div className="flex h-[62px] w-full items-center justify-center gap-[3px]">{Array.from({ length: 42 }, (_, index) => <span key={index} className={`w-[3px] rounded-full ${index < 24 ? "bg-accent" : "bg-rule"}`} style={{ height: `${8 + Math.abs(Math.sin(index * 0.7)) * 34 + (index % 5) * 2}px` }}/>)}</div><span className="font-mono text-[15px] tracking-[0.04em]">{recordingVoice ? "0:08" : "0:07"}</span><div className="flex items-center gap-[22px]"><button type="button" onClick={() => { setRecordingVoice(false); returnToKeyboard(); }} className="font-mono text-[9px] uppercase tracking-[0.05em] text-ink2">Cancel</button><button type="button" onClick={() => setRecordingVoice((value) => !value)} className="grid h-[58px] w-[58px] place-items-center rounded-full bg-accent text-white"><Icon name={recordingVoice ? "pause" : "microphone"} size={22}/></button><button type="button" onClick={() => { setVoiceAttached(true); setRecordingVoice(false); returnToKeyboard(); }} className="font-mono text-[9px] uppercase tracking-[0.05em] font-medium text-accent">Attach</button></div></div>}
        {activePanel === "warn" && <div className="-mx-2 mb-2 flex h-[274px] shrink-0 flex-col gap-[11px] overflow-y-auto bg-bg px-[14px] pt-[13px]"><div className="flex items-center justify-between"><span className="font-mono text-[9px] uppercase tracking-[0.06em] text-ink2">Warn before this opens</span><button type="button" onClick={returnToKeyboard} className="font-mono text-[9px] uppercase tracking-[0.05em] text-ink2">Keyboard</button></div><div className="flex gap-1.5 overflow-x-auto">{[{ id: "cw" as const, label: "Content warning", icon: "warning" }, { id: "spoiler" as const, label: "Spoiler", icon: "warning" }, { id: "inline" as const, label: "Inline", icon: "eye-slash" }].map((kind) => <button key={kind.id} type="button" onClick={() => chooseWarning(kind.id)} className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-2 text-[11px] font-semibold ${warningKind === kind.id ? "border-transparent bg-accent text-white" : "border-rule bg-surface text-ink"}`}><Icon name={kind.icon} size={13}/>{kind.label}</button>)}</div>{warningKind ? <><div className="flex flex-col gap-1 rounded-[10px] border border-[#c88a4a]/40 bg-[#c88a4a]/10 px-[11px] py-[9px]"><span className="font-mono text-[9px] uppercase tracking-[0.06em] text-[#b0712e]">{warningKind === "spoiler" ? "Spoiler for" : warningKind === "inline" ? "Hidden inline" : "Warning"}</span><input aria-label="Warning text" value={warningText} onChange={(event) => setWarningText(event.target.value)} className="w-full bg-transparent font-serif text-[15px] leading-tight text-ink outline-none" /></div><p className="text-[10px] leading-[1.4] text-ink2">{warningKind === "spoiler" ? "Spoiler writes the warning line and marks attached media sensitive in one go, and badges both with the diamond." : warningKind === "inline" ? "Inline hides only the words you mark, so the rest of the post reads normally." : "The body stays gated until the reader taps Show more. A caution chip rides above it in the timeline."}</p><button type="button" role="switch" aria-checked={sensitive} onClick={() => setSensitive((value) => !value)} className="flex items-center gap-[11px] border-t border-hair pt-[11px] text-left"><span className="flex-1"><b className="block text-[12px]">Mark media as sensitive</b><span className="block text-[10px] leading-[1.4] text-ink2">Attachments go out veiled behind a tap.</span></span><span className={`relative h-6 w-10 shrink-0 rounded-full p-[3px] transition-colors ${sensitive ? "bg-accent" : "bg-rule"}`}><span className={`block h-[18px] w-[18px] rounded-full bg-surface shadow transition-transform ${sensitive ? "translate-x-4" : "translate-x-0"}`} /></span></button></> : <p className="text-[11px] leading-[1.4] text-ink2">Pick a kind. Nothing is added to the post until you do.</p>}</div>}
        {hashtagOptions.length > 0 && <div className={`mb-2 ${suggestionStyle === "List" ? "flex flex-col" : "flex overflow-x-auto"}`}>{hashtagOptions.map((tag, index) => <button key={tag} type="button" onClick={() => applyHashtagSuggestion(tag)} className={`flex items-center justify-between gap-3 ${suggestionStyle === "List" ? "border-b border-hair px-3 py-2.5 text-left" : "mr-1 rounded-full bg-tint px-3 py-2"}`}><span className="text-xs font-semibold">{tag}</span><span className="font-mono text-[10px] text-ink2">{["18.4k", "6.2k", "2.1k"][index]}</span></button>)}</div>}
        <div className="flex gap-1.5 overflow-x-auto">{[
          { label: "Format", icon: "text-aa", action: () => { setFormatOpen((value) => !value); setActivePanel(""); } },
          { label: "Media", icon: "image", filled: true, action: () => fileInput.current?.click() },
          { label: "GIF", icon: "gif", action: () => openAccessoryPanel("gif") },
          { label: "Music", icon: "headphones", action: () => openAccessoryPanel("music") },
          { label: "Poll", icon: "chart-bar", action: () => setPollOpen((value) => !value) },
          { label: "Voice", icon: "microphone", filled: true, action: () => openAccessoryPanel("voice") },
          { label: "Warn", icon: "eye-slash", action: () => activePanel === "warn" ? returnToKeyboard() : openAccessoryPanel("warn") },
        ].map((tool) => {
          const active = (tool.label === "Format" && formatOpen)
            || (tool.label === "Media" && media.length > 0)
            || (tool.label === "GIF" && activePanel === "gif")
            || (tool.label === "Music" && (activePanel === "music" || !!selectedTrack))
            || (tool.label === "Poll" && pollOpen)
            || (tool.label === "Voice" && activePanel === "voice")
            || (tool.label === "Warn" && (warningOpen || activePanel === "warn"));
          return <button key={tool.label} type="button" onClick={tool.action} aria-label={tool.label} title={tool.label} className={`grid h-11 min-w-[46px] flex-1 place-items-center rounded-full border ${active ? "border-transparent bg-accent text-white" : "border-rule bg-surface text-ink2"}`}><Icon name={tool.icon} size={17} filled={!!tool.filled}/></button>;
        })}<input ref={fileInput} type="file" accept="image/*" multiple className="hidden" onChange={(event) => addFiles(event.target.files)}/></div>
        {!activePanel && <div className={`mt-2 flex flex-col ${isAndroid ? "gap-[7px]" : "gap-[9px]"}`}>
          <div className="flex h-[30px] items-center justify-around gap-1 px-1">
            {isAndroid && <button type="button" aria-label="Emoji" className="px-1 text-ink2" onClick={() => openAccessoryPanel("emoji")}>☺</button>}
            {(isAndroid ? ["Portra", "portrait", "Porta"] : ['"Portra"', "Portra", "Porto"]).map((word, index) => <button key={word} type="button" onClick={() => typeKeyboardText(word.replace(/"/g, "") + " ")} className={`min-w-0 flex-1 truncate px-2 text-[13px] ${isAndroid ? `rounded-full ${index === 0 ? "bg-black/5 font-semibold text-ink" : "text-ink2"}` : `text-ink ${index ? "border-l border-black/15" : ""} ${index === 1 ? "font-semibold" : ""}`}`}>{word}</button>)}
            {isAndroid && <Icon name="microphone" size={15} className="text-ink2"/>}
          </div>
          {(keyboardLayer === "abc" ? ["qwertyuiop", "asdfghjkl", "zxcvbnm"] : keyboardLayer === "123" ? (isAndroid ? ["1234567890", "@#$_&-+()/", "*\"':;!?"] : ["1234567890", "-/:;()$&@", ".,?!'"]) : (isAndroid ? ["~`|•√π÷×¶", "£¢€¥^°={}\\", "%©®™✓[]"] : ["[]{}#%^*+=", "_\\|~<>€£¥•", ".,?!'"])).map((row, rowIndex) => <div key={`${keyboardLayer}-${rowIndex}`} className={`flex justify-center ${isAndroid ? "gap-1" : "gap-[5px]"} ${rowIndex === 1 ? "px-[4%]" : ""}`}>
            {rowIndex === 2 && keyboardLayer === "abc" && <button type="button" onClick={() => setKeyboardShift((shift) => !shift)} aria-label="Shift" className="h-[38px] min-w-[42px] rounded-[5px] px-2 text-[18px]" style={{ backgroundColor: "var(--keyalt)" }}>⇧</button>}
            {rowIndex === 2 && keyboardLayer !== "abc" && <button type="button" onClick={() => setKeyboardLayer((layer) => layer === "123" ? "sym" : "abc")} className="h-[38px] min-w-[42px] rounded-[5px] px-2 text-[11px]" style={{ backgroundColor: "var(--keyalt)" }}>{keyboardLayer === "123" ? isAndroid ? "=\\" : "#+=" : "ABC"}</button>}
            {Array.from(row).map((letter, letterIndex) => <button key={`${letter}-${letterIndex}`} type="button" onClick={() => typeKeyboardText(letter)} className="h-[38px] min-w-0 flex-1 rounded-[5px] text-[19px] text-ink shadow-sm" style={{ backgroundColor: "var(--key)" }}>{keyboardShift && keyboardLayer === "abc" ? letter.toUpperCase() : letter}</button>)}
            {rowIndex === 2 && <button type="button" onClick={deleteKeyboardText} aria-label="Backspace" className="h-[38px] min-w-[42px] rounded-[5px] px-2 text-[16px]" style={{ backgroundColor: "var(--keyalt)" }}>⌫</button>}
          </div>)}
          <div className={`flex ${isAndroid ? "gap-1" : "gap-[5px]"}`}>
            <button type="button" onClick={() => setKeyboardLayer((layer) => layer === "abc" ? "123" : layer === "123" ? "sym" : "abc")} className="h-[38px] rounded-[5px] px-2 text-[12px]" style={{ backgroundColor: "var(--keyalt)" }}>{keyboardLayer === "abc" ? (isAndroid ? "?123" : "123") : keyboardLayer === "123" ? (isAndroid ? "=\\<" : "#+=") : "ABC"}</button>
            {!isAndroid && <button type="button" onClick={() => openAccessoryPanel("emoji")} aria-label="Emoji" className="h-[38px] rounded-[5px] px-2 text-[16px]" style={{ backgroundColor: "var(--keyalt)" }}>☺</button>}
            {isAndroid && <button type="button" onClick={() => typeKeyboardText(",")} className="h-[38px] rounded-[5px] px-3 text-[16px]" style={{ backgroundColor: "var(--keyalt)" }}>,</button>}
            <button type="button" onClick={() => typeKeyboardText(" ")} aria-label="Space" className="h-[38px] flex-1 rounded-[5px] text-[12px] text-ink2 shadow-sm" style={{ backgroundColor: "var(--key)" }}>{isAndroid ? "English (US)" : "space"}</button>
            {isAndroid && <button type="button" onClick={() => typeKeyboardText(".")} className="h-[38px] rounded-[5px] px-3 text-[16px]" style={{ backgroundColor: "var(--keyalt)" }}>.</button>}
            {!isAndroid && <button type="button" onClick={() => openAccessoryPanel("voice")} aria-label="Dictate" className="h-[38px] rounded-[5px] px-2 text-[16px]" style={{ backgroundColor: "var(--keyalt)" }}>🎙</button>}
            <button type="button" onClick={() => typeKeyboardText("\n")} aria-label="Return" className={`h-[38px] rounded-[5px] px-3 text-[15px] ${isAndroid ? "bg-accent text-white" : "bg-chip text-ink"}`}>{isAndroid ? "↵" : "return"}</button>
          </div>
          <div className="flex justify-center py-[5px] pb-1"><span className={`rounded-full bg-ink ${isAndroid ? "h-[3px] w-[104px] opacity-55" : "h-[5px] w-[124px] opacity-70"}`}/></div>
        </div>}
      </div>

      {settingsOpen && (
        <div className="fixed inset-0 z-[10000] flex items-end justify-center">
          <button type="button" aria-label="Close post settings" onClick={() => setSettingsOpen(false)} className="absolute inset-0 bg-black/40" />
          <section aria-label="Post settings" className="relative max-h-[88dvh] w-full max-w-[480px] overflow-y-auto rounded-t-[22px] border-t border-rule bg-surface pb-[calc(env(safe-area-inset-bottom)+20px)] pt-2 shadow-2xl">
            <div className="mx-auto mb-3 h-1 w-[38px] rounded-full bg-rule" />
            <h2 className="px-[18px] pb-2 font-serif text-[19px] font-semibold tracking-[-0.015em]">Post settings</h2>
            <button type="button" onClick={cycleAudience} className="flex w-full items-center gap-3 border-t border-hair px-[18px] py-3 text-left">
              <Icon name={audience.icon} size={17} className="text-ink2" />
              <span className="min-w-0 flex-1"><span className="block text-[13.5px] font-semibold">Audience</span><span className="text-[11.5px] text-ink2">Who this post reaches</span></span>
              <span className="font-mono text-[10px] uppercase tracking-wide text-accent">{audience.label}</span>
            </button>
            <button type="button" onClick={() => setCanReply((current) => current === "Everyone" ? "People you follow" : "Everyone")} className="flex w-full items-center gap-3 border-t border-hair px-[18px] py-3 text-left">
              <Icon name="chat-teardrop-text" size={17} className="text-ink2" />
              <span className="min-w-0 flex-1"><span className="block text-[13.5px] font-semibold">Who can reply</span><span className="text-[11.5px] text-ink2">Everyone, or people you follow</span></span>
              <span className="font-mono text-[10px] uppercase tracking-wide text-accent">{canReply}</span>
            </button>
            <div className="flex items-center gap-3 border-t border-hair px-[18px] py-3 text-left">
              <Icon name="globe-simple" size={17} className="text-ink2" />
              <span className="min-w-0 flex-1"><span className="block text-[13.5px] font-semibold">Language</span><span className="text-[11.5px] text-ink2">Helps filters and translation</span></span>
              <span className="font-mono text-[10px] uppercase tracking-wide text-accent">English</span>
            </div>
            <div className="flex items-center gap-3 border-t border-hair px-[18px] py-3 text-left">
              <Icon name="house" size={17} className="text-ink2" />
              <span className="min-w-0 flex-1"><span className="block text-[13.5px] font-semibold">Local only</span><span className="text-[11.5px] text-ink2">Stays on your server, never federates</span></span>
              <span className="font-mono text-[10px] uppercase tracking-wide text-accent">Off</span>
            </div>
            <div className="flex items-center gap-3 border-t border-hair px-[18px] py-3 text-left">
              <Icon name="clock-countdown" size={17} className="text-ink2" />
              <span className="min-w-0 flex-1"><span className="block text-[13.5px] font-semibold">Schedule</span><span className="text-[11.5px] text-ink2">Send later instead of now</span></span>
              <span className="font-mono text-[10px] uppercase tracking-wide text-accent">Now</span>
            </div>
            <div className="px-[18px] pb-2 pt-4 font-mono text-[10px] uppercase tracking-[0.06em] text-ink2">Composer</div>
            {[
              { label: "Live preview", detail: "Show how the post lands as you write it", icon: "squares-four", value: livePreview, toggle: () => setLivePreview((value) => !value) },
              { label: "Keep unsent posts", detail: "Offer to save a draft when you leave the composer", icon: "floppy-disk", value: keepUnsent, toggle: () => setKeepUnsent((value) => !value) },
              { label: "Warn me if I post without alt text", detail: "Asks once before an undescribed image goes out", icon: "text-aa", value: altNag, toggle: () => setAltNag((value) => !value) },
              { label: "Hashtag insights", detail: "Suggest tags as you type, with how widely each is used", icon: "hash", value: hashtagInsights, toggle: () => setHashtagInsights((value) => !value) },
            ].map((item) => (
              <button key={item.label} type="button" role="switch" aria-checked={item.value} onClick={item.toggle} className="flex w-full items-center gap-3 border-t border-hair px-[18px] py-3 text-left">
                <Icon name={item.icon} size={17} className="text-ink2" />
                <span className="min-w-0 flex-1"><span className="block text-[13.5px] font-semibold">{item.label}</span><span className="text-[11.5px] text-ink2">{item.detail}</span></span>
                <span className={`relative h-[22px] w-[38px] shrink-0 rounded-full transition-colors ${item.value ? "bg-accent" : "bg-chip"}`}><span className={`absolute top-[3px] h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${item.value ? "translate-x-[19px]" : "translate-x-[3px]"}`} /></span>
              </button>
            ))}
            <div className="flex w-full items-center gap-3 border-t border-hair px-[18px] py-3 text-left">
              <Icon name="list-bullets" size={17} className="text-ink2" />
              <span className="min-w-0 flex-1"><span className="block text-[13.5px] font-semibold">Suggestion style</span><span className="text-[11.5px] text-ink2">Strip keeps the draft visible. List shows more tags at once.</span></span>
              <button type="button" onClick={() => setSuggestionStyle((value) => value === "Strip" ? "List" : "Strip")} aria-label={`Suggestion style: ${suggestionStyle}. Change style`} className="shrink-0 border-0 bg-transparent p-0 font-mono text-[11px] uppercase tracking-[0.036em] text-accent active:opacity-70">{suggestionStyle}</button>
            </div>
          </section>
        </div>
      )}
      {(leavePrompt || altPrompt) && <div className="fixed inset-0 z-[11000] flex items-center justify-center bg-black/45 px-[34px]" role="presentation" onClick={() => { setLeavePrompt(false); setAltPrompt(false); }}><section role="dialog" aria-modal="true" aria-labelledby="composer-dialog-title" onClick={(event) => event.stopPropagation()} className="w-full max-w-[300px] rounded-[24px] border border-rule bg-surface p-3 shadow-2xl"><div className="px-2 py-2 text-center"><h2 id="composer-dialog-title" className="font-serif text-[19px] font-semibold">{leavePrompt ? "Save this as a draft?" : "Missing alt text"}</h2><p className="mt-1 text-[11.5px] leading-relaxed text-ink2">{leavePrompt ? keepUnsent ? "Unsent posts are kept for 30 days. Attachments, warnings and formatting come back with it." : "Auto-save is off in Composer settings, so leaving without saving loses this post." : `${missingAltCount} ${missingAltCount === 1 ? "attachment has" : "attachments have"} no description. Screen readers will skip it.`}</p></div><div className="flex flex-col items-center gap-1.5 rounded-[18px] bg-tint p-2"><button type="button" onClick={leavePrompt ? saveDraft : () => { const missingIndex = media.findIndex((item) => !item.alt.trim()); setAltPrompt(false); if (missingIndex >= 0) { setAltEditingIndex(missingIndex); requestAnimationFrame(() => { firstAltInput.current?.scrollIntoView({ block: "center", behavior: "smooth" }); firstAltInput.current?.focus(); }); } }} className="h-[38px] w-full max-w-[190px] rounded-full bg-accent text-[13px] font-bold text-white">{leavePrompt ? "Save draft" : "Add alt text"}</button><button type="button" onClick={() => { if (leavePrompt) setLeavePrompt(false); else { setAltPrompt(false); showToast("Posting will be available when the backend is connected"); } }} className="h-[38px] w-full max-w-[190px] rounded-full border border-rule bg-surface text-[13px] font-semibold">{leavePrompt ? "Keep writing" : "Post anyway"}</button>{leavePrompt && <button type="button" onClick={() => { setLeavePrompt(false); goBack("/"); }} className="h-[34px] w-full max-w-[190px] rounded-full text-[13px] font-semibold text-[#c8412a]">Discard post</button>}</div></section></div>}
      {toast && <div role="status" className="fixed bottom-[calc(env(safe-area-inset-bottom)+72px)] left-1/2 z-[12000] -translate-x-1/2 rounded-full bg-ink px-4 py-2.5 text-center text-xs text-bg shadow-xl">{toast}</div>}
    </Screen>
  );
}
