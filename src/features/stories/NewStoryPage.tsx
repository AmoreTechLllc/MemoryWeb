import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useEffect, useRef, useState, type ReactNode } from "react";
import Screen from "../../components/Screen";
import Icon from "../../components/ui/Icon";
import { MemoryApiRequestError } from "../../lib/api/client";
import { uploadMedia } from "../../lib/api/publish";
import { readApiSession, useSignedInUserId } from "../../lib/api/session";
import { postStory, warningName, type StoryWarning } from "../../lib/api/stories";
import { go, goBackToOpener } from "../../lib/nav";
import { toast } from "../../lib/toast";
import { attachmentKind, attachmentProblem } from "../composer/attachments";
import { BACKGROUNDS, drawStory, fillsWell, loadStoryFont, storyFile, type WordsPlace } from "./storyPicture";

const WORDS_LIMIT = 280;
const ALT_LIMIT = 1000;
const VIDEO_SECONDS = 60;
const WARNINGS: StoryWarning[] = ["nudity", "sexual", "graphic-media"];
const PLACES: { value: WordsPlace; label: () => string }[] = [
  { value: "top", label: () => t`Top` },
  { value: "middle", label: () => t`Middle` },
  { value: "bottom", label: () => t`Bottom` },
];

type Photo = { kind: "photo"; bitmap: ImageBitmap };
type Video = { kind: "video"; file: File; url: string; seconds: number; width: number; height: number };

/** A video's length and size; it is refused when this device can't read it. */
const readVideo = (file: File) => new Promise<Video>((resolve, reject) => {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.preload = "metadata";
  // Some devices never answer for a file they can't read.
  const late = window.setTimeout(() => video.onerror?.(""), 20_000);
  video.onloadedmetadata = () => {
    window.clearTimeout(late);
    if (Number.isFinite(video.duration) && video.videoWidth > 0) resolve({ kind: "video", file, url, seconds: video.duration, width: video.videoWidth, height: video.videoHeight });
    else video.onerror?.("");
  };
  video.onerror = () => {
    window.clearTimeout(late);
    URL.revokeObjectURL(url);
    reject(new Error("unreadable video"));
  };
  video.src = url;
});

function Choice({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return <button type="button" aria-pressed={on} onClick={onClick} className={`rounded-full border px-3.5 py-1.5 text-[12.5px] font-semibold ${on ? "border-accent bg-accent text-white" : "border-rule bg-surface text-ink"}`}>{children}</button>;
}

const Label = ({ children }: { children: ReactNode }) => <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-ink2">{children}</span>;

/** Makes a story: a photo with words on it, words on a colour, or a short video. What one account began never waits for the next one to sign in. */
export default function NewStoryPage() {
  return <NewStory key={useSignedInUserId()} />;
}

function NewStory() {
  const [media, setMedia] = useState<Photo | Video | null>(null);
  const [fill, setFill] = useState(true);
  const [background, setBackground] = useState(0);
  const [words, setWords] = useState("");
  const [place, setPlace] = useState<WordsPlace>("bottom");
  const [alt, setAlt] = useState("");
  const [warning, setWarning] = useState<StoryWarning | null>(null);
  // Its file goes first and can be stopped; "sending" is the story itself, which can't.
  // While a photo or video is being read, what is on screen isn't yet what was chosen.
  const [choosing, setChoosing] = useState(false);
  const picks = useRef(0);
  const [posting, setPosting] = useState<"file" | "sending" | null>(null);
  const [problem, setProblem] = useState("");
  const [fits, setFits] = useState(true);
  const [leaving, setLeaving] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const altInput = useRef<HTMLTextAreaElement>(null);
  const wordsInput = useRef<HTMLTextAreaElement>(null);
  /** What was sent already, so that trying again after a failure doesn't send the file twice. */
  const sent = useRef<{ content: string; id: string } | null>(null);
  const discarded = useRef(false);
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => { here.current = false; };
  }, []);

  const video = media?.kind === "video" ? media : null;
  const photo = media?.kind === "photo" ? media : null;
  const [fontReady, setFontReady] = useState(false);
  useEffect(() => { void loadStoryFont().then(() => setFontReady(true)); }, []);
  useEffect(() => {
    if (video || !canvas.current) return;
    setFits(drawStory(canvas.current, { photo: photo?.bitmap ?? null, fill, background, words, place }).fits);
  }, [video, photo, fill, background, words, place, fontReady]);
  useEffect(() => () => {
    if (media?.kind === "video") URL.revokeObjectURL(media.url);
    if (media?.kind === "photo") media.bitmap.close();
  }, [media]);

  const choose = async (file: File | undefined) => {
    if (!file) return;
    const kind = attachmentKind(file);
    const refused = kind === "audio" || !kind ? t`A story is a photo or a video` : attachmentProblem(file);
    if (refused) return setProblem(refused);
    setProblem("");
    sent.current = null;
    const pick = ++picks.current;
    const latest = () => pick === picks.current && here.current;
    setChoosing(true);
    try {
      if (kind === "video") {
        const next = await readVideo(file);
        if (next.seconds > VIDEO_SECONDS) {
          URL.revokeObjectURL(next.url);
          if (latest()) setProblem(t`A story’s video can be up to ${VIDEO_SECONDS} seconds`);
          return;
        }
        if (!latest()) return URL.revokeObjectURL(next.url);
        setMedia(next);
      } else {
        const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
        if (!latest()) return bitmap.close();
        setMedia({ kind: "photo", bitmap });
        setFill(fillsWell(bitmap.width, bitmap.height));
      }
      // It described the last one.
      setAlt("");
    } catch {
      if (latest()) setProblem(kind === "video" ? t`This device can’t read that video. Try another one` : t`This device can’t read that photo. Try a JPEG or PNG`);
    } finally {
      if (latest()) setChoosing(false);
    }
  };

  const post = async () => {
    if (posting || choosing) return;
    if (!media && !words.trim()) {
      setProblem(t`Add a photo, a video or some words first`);
      wordsInput.current?.focus();
      return;
    }
    if (media && !alt.trim()) {
      setProblem(t`Describe what it shows first, for people who can’t see it`);
      altInput.current?.focus();
      return;
    }
    if (!video && !fits) {
      setProblem(t`These words don’t fit. Shorten them a little`);
      wordsInput.current?.focus();
      return;
    }
    setProblem("");
    setPosting("file");
    // Words on a colour describe themselves.
    const described = media ? alt.trim() : words.trim();
    // Each request goes out as whoever is signed in by then, which another tab can change: this story is only for the account that made it.
    const account = readApiSession()?.user.id;
    const stopped = () => discarded.current || readApiSession()?.user.id !== account;
    try {
      const file = video ? video.file : await storyFile(canvas.current!);
      const content = video ? video.url : JSON.stringify([fill, background, words, place, file.size]);
      if (stopped()) return;
      if (sent.current?.content !== content) sent.current = { content, id: await uploadMedia(file, described) };
      if (stopped()) return;
      setLeaving(false);
      setPosting("sending");
      await postStory({
        mediaAttachmentId: sent.current.id,
        alt: described,
        ...(!video && words.trim() ? { text: words.trim() } : {}),
        ...(warning ? { warning } : {}),
        ...(video ? { seconds: Math.min(VIDEO_SECONDS, video.seconds), width: video.width, height: video.height } : {}),
      });
      if (stopped()) return;
      toast(t`Your story is up for 24 hours`);
      // Someone who went on meanwhile stays where they are.
      if (here.current) goBackToOpener();
    } catch (error) {
      if (error instanceof MemoryApiRequestError && error.status === 404) sent.current = null;
      const why = error instanceof MemoryApiRequestError && error.message ? error.message : t`Your story didn’t go out. Try again.`;
      if (stopped()) return;
      if (!here.current) return toast(why);
      setProblem(why);
      setPosting(null);
    }
  };

  const close = () => (media || words.trim() ? setLeaving(true) : goBackToOpener());
  const picker = (label: string, icon: string, camera = false) => (
    <label className="flex cursor-pointer items-center gap-1.5 rounded-full border border-rule bg-surface px-3.5 py-2 text-[12.5px] font-semibold">
      <Icon name={icon} size={15} />{label}
      <input
        type="file"
        accept={camera ? "image/*" : "image/*,video/*"}
        capture={camera ? "environment" : undefined}
        className="sr-only"
        onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; void choose(file); }}
      />
    </label>
  );

  return (
    <Screen ownHeader contentClassName="px-3 pb-32 pt-[calc(env(safe-area-inset-top)+12px)]">
      <header className="sticky top-0 z-10 flex items-center gap-3 bg-bg/90 px-1 pb-3 pt-1 backdrop-blur">
        <button type="button" onClick={close} disabled={posting === "sending"} aria-label={t`Back`} className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-chip">
          <Icon name="caret-left" size={17} />
        </button>
        <h1 className="flex-1 text-center font-serif text-[25px] font-semibold leading-none tracking-[-0.022em]"><Trans>new story.</Trans></h1>
        <button type="button" onClick={() => void post()} disabled={posting !== null || choosing} aria-busy={posting !== null} aria-label={posting ? t`Posting` : t`Post story`} className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accent text-white disabled:opacity-60">
          {posting ? <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> : <Icon name="paper-plane-right" size={17} filled />}
        </button>
      </header>
      {problem && <p role="alert" className="mx-1 mb-3 rounded-xl border border-rule bg-chip px-3.5 py-2.5 text-[12.5px] leading-[1.4]">{problem}</p>}

      {/* What is being sent stays as it was. */}
      <div inert={posting !== null}>
      <div className="mx-auto aspect-[9/16] w-full max-w-[min(260px,42dvh)] overflow-hidden rounded-[22px] bg-black">
        {video
          ? <video src={video.url} controls playsInline aria-label={t`Your video`} className="h-full w-full object-contain" />
          : <canvas ref={canvas} role="img" aria-label={t`How your story looks`} className="h-full w-full" />}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
        {picker(t`Photo or video`, "image")}
        {picker(t`Camera`, "camera", true)}
        {media && <button type="button" onClick={() => { picks.current += 1; setChoosing(false); setMedia(null); }} className="px-2 py-2 text-[12.5px] font-semibold text-ink2"><Trans>Remove</Trans></button>}
      </div>
      {photo && (
        <div className="mt-3 flex justify-center gap-2">
          <Choice on={fill} onClick={() => setFill(true)}><Trans>Fill the screen</Trans></Choice>
          <Choice on={!fill} onClick={() => setFill(false)}><Trans>Show all of it</Trans></Choice>
        </div>
      )}
      {!media && (
        <div role="group" aria-label={t`Color`} className="mt-3 flex justify-center gap-2.5">
          {BACKGROUNDS.map(([from, to], index) => (
            <button key={from} type="button" aria-label={t`Color ${index + 1}`} aria-pressed={background === index} onClick={() => setBackground(index)} className={`h-8 w-8 rounded-full border-2 ${background === index ? "border-accent" : "border-rule"}`} style={{ background: `linear-gradient(135deg, ${from}, ${to})` }} />
          ))}
        </div>
      )}

      <div className="mt-5 flex flex-col gap-4 px-1">
        {!video && (
          <label className="flex flex-col gap-1.5">
            <Label><Trans>Words on it</Trans></Label>
            <textarea ref={wordsInput} value={words} maxLength={WORDS_LIMIT} rows={3} onChange={(event) => setWords(event.target.value)} placeholder={t`Hashtags and links in it can be tapped`} className="w-full resize-none rounded-xl border border-rule bg-surface px-3.5 py-2.5 text-[16px] leading-[1.4]" />
          </label>
        )}
        {photo && words.trim() && (
          <div role="group" aria-label={t`Where the words go`} className="flex gap-2">
            {PLACES.map(({ value, label }) => <Choice key={value} on={place === value} onClick={() => setPlace(value)}>{label()}</Choice>)}
          </div>
        )}
        {media && (
          <label className="flex flex-col gap-1.5">
            <Label><Trans>Alt text</Trans></Label>
            <textarea ref={altInput} value={alt} maxLength={ALT_LIMIT} rows={2} onChange={(event) => setAlt(event.target.value)} placeholder={t`What it shows, for people who can’t see it`} className="w-full resize-none rounded-xl border border-rule bg-surface px-3.5 py-2.5 text-[16px] leading-[1.4]" />
          </label>
        )}
        <div role="group" aria-label={t`Warning`} className="flex flex-col gap-2">
          <Label><Trans>Warning</Trans></Label>
          <div className="flex flex-wrap gap-2">
            <Choice on={!warning} onClick={() => setWarning(null)}><Trans>None</Trans></Choice>
            {WARNINGS.map((value) => <Choice key={value} on={warning === value} onClick={() => setWarning(value)}>{warningName(value)}</Choice>)}
          </div>
        </div>
        <section className="rounded-2xl border border-rule bg-surface px-4 py-3.5 text-[12.5px] leading-[1.5] text-ink2">
          <h2 className="font-semibold text-ink"><Trans>Who can see it</Trans></h2>
          <p className="mt-1">
            <Trans>Stories are public for 24 hours. Yours is on your profile, and on Home for people close to you.</Trans>{" "}
            {warning ? t`With a warning, it also goes to Spark only.`
              : video ? t`It also goes to Spark, and to followers on Pixelfed servers with Stories on.`
              : t`It also goes to Spark and Flashes, and to followers on Pixelfed servers with Stories on.`}
          </p>
          <p className="mt-1"><Trans>Mastodon and the Bluesky app don’t show stories.</Trans>{" "}
            <button type="button" onClick={() => go("/compose/")} className="font-semibold text-accent"><Trans>Write a post for them</Trans></button>
          </p>
          <p className="mt-1"><Trans>After that, only you can see it, in your past stories. You aren’t told who watched.</Trans>{" "}
            <button type="button" onClick={() => go("/stories/past/")} className="font-semibold text-accent"><Trans>Past stories</Trans></button>
          </p>
        </section>
      </div>
      </div>

      {leaving && (
        <div className="fixed inset-0 z-[11000] flex items-center justify-center bg-black/45 px-[34px]" role="presentation" onClick={() => setLeaving(false)}>
          <section role="dialog" aria-modal="true" aria-label={t`Discard this story?`} onClick={(event) => event.stopPropagation()} className="w-full max-w-[300px] rounded-[24px] border border-rule bg-surface p-3 shadow-2xl">
            <h2 className="px-2 py-3 text-center font-serif text-[19px] font-semibold"><Trans>Discard this story?</Trans></h2>
            <div className="flex flex-col items-center gap-1.5 rounded-[18px] bg-tint p-2">
              <button type="button" onClick={() => setLeaving(false)} className="h-[38px] w-full max-w-[190px] rounded-full border border-rule bg-surface text-[13px] font-semibold"><Trans>Keep editing</Trans></button>
              <button type="button" onClick={() => { discarded.current = true; goBackToOpener(); }} className="h-[34px] w-full max-w-[190px] rounded-full text-[13px] font-semibold text-[#c8412a]"><Trans>Discard story</Trans></button>
            </div>
          </section>
        </div>
      )}
    </Screen>
  );
}
