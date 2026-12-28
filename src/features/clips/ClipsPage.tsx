import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useRef, useState } from "react";
import type { Router } from "framework7/types";
import Icon from "../../components/ui/Icon";
import RepostButton from "../../components/ui/RepostButton";
import Screen from "../../components/Screen";
import VideoPlayer from "../../components/VideoPlayer";
import type { PostVideo } from "../../lib/api/types";
import { useSignedInUserId } from "../../lib/api/session";
import { asTag } from "../../lib/hashtags";
import { getPlatform } from "../../lib/platform";
import LiveClips from "./LiveClips";
import { compact } from "../../lib/i18n/format";

const clips = [
  { file: "Cat Plays.webm", handle: "@bex@parents.town", name: "Bex Halloran", when: "4m", caption: "Eight seconds of commitment to a bottle cap. He has been at this since Tuesday.", track: "Kitchen Floor", artist: "Ana Roux", likes: 38200, replies: 2400, boosts: 329, shares: "5.2k", seed: "clip-cat-cap", postId: "p6" },
  { file: "Cat discovers it was being spied on.webm", handle: "@hana@anime.moe", name: "Hana Ito", when: "22m", caption: "The exact frame she works out the camera has been on the whole time.", track: "Soft Reveal", artist: "Jules Mbeki", likes: 12800, replies: 904, boosts: 211, shares: "1.9k", seed: "clip-cat-watch", postId: "p9" },
  { file: "We're all out of chicken, go get the cat.webm", handle: "@guspyle.bsky.social", name: "Gus Pyle", when: "1h", caption: "Six seconds, one punchline, no notes. This is the whole format.", track: "Dinner Bell", artist: "Ana Roux", likes: 54100, replies: 3100, boosts: 1200, shares: "8.4k", seed: "clip-cat-chicken", postId: "p6" },
  { file: "Spitting Cat Chases Shadow.webm", handle: "@katfeld.bsky.social", name: "Kat Feld", when: "3h", caption: "Four seconds. Loops forever. I have watched it ninety times.", track: "Shadow Loop", artist: "Nnamdi Eze", likes: 9700, replies: 418, boosts: 187, shares: "1.1k", seed: "clip-cat-shadow", postId: "p1" },
  { file: "Two cats holding each other and hugging.webm", handle: "@leticia.bsky.social", name: "Leticia Gonzales", when: "5h", caption: "Posting this every time the timeline gets unbearable.", track: "Hold Still", artist: "Ines Whitlock", likes: 77400, replies: 2200, boosts: 4800, shares: "14k", seed: "clip-cats-hug", postId: "p6" },
  { file: "Sophy the Cat is Really High On A Ledge.webm", handle: "@mikeoneal.blacksky.app", name: "Michael O’Neal", when: "8h", caption: "She got up there herself and now it is everyone else’s problem.", track: "Ledge", artist: "Jules Mbeki", likes: 21300, replies: 1400, boosts: 602, shares: "3.3k", seed: "clip-cat-ledge", postId: "p6" },
  { file: "The Boxing Cats (Prof. Welton's) (1894) Best Picture Quality Available.webm", handle: "@katfeld.bsky.social", name: "Kat Feld", when: "1d", caption: "Edison shot the first cat video in 1894. Nothing about the internet is new.", track: "Silent Reel", artist: "Public domain", likes: 31600, replies: 2800, boosts: 5400, shares: "9.1k", seed: "clip-boxing-cats", postId: "p1" },
  { file: "Waves of the sea (Video).webm", handle: "@mara.paper", name: "Mara Okonjo", when: "2d", caption: "Eighteen seconds of the tide doing the same thing it always does.", track: "Low Water", artist: "Ana Roux", likes: 8900, replies: 332, boosts: 96, shares: "740", seed: "clip-waves", postId: "p7" },
];
const clipFeeds = [
  { id: "friends", name: "Friends", note: "mutuals only · clips" },
  { id: "foryou", name: "For You", note: "ranked · clips" },
  { id: "quiet", name: "Quiet Posters", note: "custom feed · clips" },
  { id: "harbour", name: "Harbour Watch", note: "custom feed · clips" },
];
const localVideoFiles: Record<string, string> = {
  "Cat Plays.webm": "Cat_Plays.webm",
  "Cat discovers it was being spied on.webm": "Cat_discovers_it_was_being_spied_on.webm",
  "We're all out of chicken, go get the cat.webm": "Cat_Plays.webm",
  "Spitting Cat Chases Shadow.webm": "Spitting_Cat_Chases_Shadow.webm",
  "Two cats holding each other and hugging.webm": "Two_cats_holding_each_other_and_hugging.webm",
  "Sophy the Cat is Really High On A Ledge.webm": "Sophy_the_Cat_is_Really_High_On_A_Ledge.webm",
  "The Boxing Cats (Prof. Welton's) (1894) Best Picture Quality Available.webm": "Cat_Plays.webm",
  "Waves of the sea (Video).webm": "Waves_of_the_sea_Video_.webm",
};
const videos: Record<string, PostVideo> = Object.fromEntries(clips.map(({ file, caption }) => [file, { src: `${import.meta.env.BASE_URL}assets/media/${localVideoFiles[file]}`, alt: caption }]));

/** Clips: the videos of the account's own feeds, or of a hashtag it opened them from; signed out, Paper's samples. */
export default function ClipsPage({ f7route }: { f7route?: Router.Route }) {
  const accountId = useSignedInUserId();
  const name = (f7route?.query?.tag ?? "").trim().replace(/^[#＃]/, "");
  const tag = asTag(name);
  const words = (f7route?.query?.words ?? "").trim().slice(0, 100);
  return accountId === null ? <SampleClips/> : (
    <Screen ownHeader edgeToEdge contentClassName="p-0"><LiveClips key={`${accountId} ${tag ?? ""}`} accountId={accountId} lookedUp={tag ? { name, tag, words: words || name } : undefined}/></Screen>
  );
}

function SampleClips() {
  const ios = getPlatform() === "ios";
  const [index, setIndex] = useState(0);
  const [feed, setFeed] = useState("friends");
  const [feedOpen, setFeedOpen] = useState(false);
  const [muted, setMuted] = useState(true);
  const [liked, setLiked] = useState<string[]>([]);
  const [saved, setSaved] = useState<string[]>([]);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraReview, setCameraReview] = useState(false);
  const [clipLength, setClipLength] = useState("15s");
  const [notice, setNotice] = useState("");
  const touchStart = useRef<number | null>(null);
  const clip = clips[index];
  const isLiked = liked.includes(clip.seed);
  const isSaved = saved.includes(clip.seed);
  const changeClip = (amount: number) => setIndex((current) => Math.max(0, Math.min(clips.length - 1, current + amount)));
  const toast = (message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 1600);
  };

  return (
    <Screen ownHeader edgeToEdge contentClassName="p-0">
      <div className="app-fullscreen-media fixed inset-y-0 left-1/2 z-[5000] isolate w-full max-w-[480px] -translate-x-1/2 overflow-hidden bg-[#0b0b0a] text-white" onTouchStart={(event) => { touchStart.current = event.touches[0]?.clientY ?? null; }} onTouchEnd={(event) => { if (touchStart.current === null) return; const diff = touchStart.current - (event.changedTouches[0]?.clientY ?? touchStart.current); if (Math.abs(diff) > 40) changeClip(diff > 0 ? 1 : -1); touchStart.current = null; }} onWheel={(event) => { if (Math.abs(event.deltaY) > 20) changeClip(event.deltaY > 0 ? 1 : -1); }}>
        <div className="absolute inset-0"><VideoPlayer key={clip.file} video={videos[clip.file]!} clip={{ muted, onMuted: setMuted }} from={{ title: t`Clip by ${clip.name}`, by: clip.handle, page: `/post/${clip.postId}/` }}/></div>
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/50 via-transparent via-[26%] to-black/80" />

        <div className={`absolute left-[14px] right-[14px] z-[2] flex items-start justify-center`} style={{ top: ios ? 56 : 40 }}>
          <button type="button" onClick={() => { setCameraOpen(true); setCameraReview(false); }} aria-label={t`Record a clip`} className="absolute left-0 grid h-[34px] w-[34px] place-items-center rounded-full border border-white/15 bg-black/40 backdrop-blur-md"><Icon name="video-camera" size={17} filled/></button>
          <div className="flex flex-col items-center">
            <div className="flex items-center gap-[3px] rounded-full border border-white/15 bg-black/40 p-1 backdrop-blur-md">
              {[{ id: "friends", label: t`Friends`, icon: "users-three" }, { id: "foryou", label: t`For You`, icon: "sparkle" }].map((item) => <button type="button" key={item.id} onClick={() => setFeed(item.id)} className={`flex items-center gap-[7px] rounded-full px-[15px] py-2 text-[14px] font-bold ${feed === item.id ? "bg-[#26241f] text-white" : "text-white/75"}`}><Icon name={item.icon} size={15} filled={feed === item.id}/>{item.label}</button>)}
            </div>
            <button type="button" onClick={() => setFeedOpen((open) => !open)} aria-label={t`Choose clips feed`} className="-mt-px flex h-[22px] w-[46px] items-center justify-center rounded-b-[13px] border border-t-0 border-white/15 bg-black/40 text-white/80 backdrop-blur-md"><Icon name="caret-down" size={14}/></button>
          </div>
          <button type="button" onClick={() => setMuted((value) => !value)} aria-label={muted ? t`Unmute` : t`Mute`} className="absolute right-0 grid h-[34px] w-[34px] place-items-center rounded-full border border-white/15 bg-black/40 backdrop-blur-md"><Icon name={muted ? "speaker-slash" : "speaker-high"} size={16}/></button>
        </div>

        <div className="pointer-events-none absolute right-[6px] top-1/2 z-[1] flex -translate-y-1/2 flex-col gap-1">{clips.map((item, dot) => <span key={item.seed} className={`w-[3px] rounded-sm transition-all ${dot === index ? "h-4 bg-white" : "h-1.5 bg-white/40"}`}/>)}</div>

        <div className="absolute z-[2] flex flex-col items-center gap-[15px] text-white" style={{ right: 11, bottom: ios ? 98 : 96 }}>
          <button type="button" aria-label={t`Like clip`} aria-pressed={isLiked} onClick={() => setLiked((current) => isLiked ? current.filter((id) => id !== clip.seed) : [...current, clip.seed])} className="flex flex-col items-center gap-[3px] text-[11px] font-bold"><Icon name="hand-heart" size={26} filled={isLiked} className={isLiked ? "text-[#e2503f]" : "drop-shadow"}/><span>{compact.format(clip.likes + (isLiked ? 1 : 0))}</span></button>
          <div className="flex flex-col items-center gap-[3px] text-[11px] font-bold"><RepostButton size={26} className="text-white drop-shadow"/><span>{compact.format(clip.boosts)}</span></div>
          <button type="button" aria-label={t`Reply`} className="flex flex-col items-center gap-[3px] text-[11px] font-bold"><Icon name="chat-teardrop-text" size={26}/><span>{compact.format(clip.replies)}</span></button>
          <button type="button" aria-label={t`Share`} onClick={() => toast(t`Clip link copied`)} className="flex flex-col items-center gap-[3px] text-[11px] font-bold"><Icon name="paper-plane-right" size={26}/><span>{clip.shares}</span></button>
          <button type="button" aria-label={isSaved ? t`Remove saved clip` : t`Save clip`} aria-pressed={isSaved} onClick={() => setSaved((current) => isSaved ? current.filter((id) => id !== clip.seed) : [...current, clip.seed])} className="flex flex-col items-center gap-[3px] text-[11px] font-bold"><Icon name="bookmark-simple" size={26} filled={isSaved}/></button>
          <button type="button" aria-label={t`Clip source and license`} onClick={() => toast(t`Local design asset · ${clip.file}`)} className="flex flex-col items-center gap-[3px] text-[11px] font-bold"><Icon name="dots-three" size={26} filled/></button>
        </div>

        <div className="absolute z-[2] flex flex-col gap-[7px] text-white" style={{ left: 16, right: 68, bottom: ios ? 84 : 82 }}>
          <div className="flex items-center gap-[9px]"><span className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-full border-2 border-white/90 bg-white/15 font-mono text-[10px]">{clip.name.split(" ").map((part) => part[0]).slice(0,2).join("")}</span><div className="flex min-w-0 items-center gap-[5px]"><span className="truncate text-[15px] font-bold tracking-tight drop-shadow">{clip.handle}</span>{index === 1 && <Icon name="seal-check" size={15} filled/>}<span className="shrink-0 text-[13px] font-medium text-white/70">{clip.when}</span></div></div>
          <p className="line-clamp-2 text-[13.5px] leading-[1.45] text-white/95 drop-shadow">{clip.caption}</p>
          <button type="button" onClick={() => toast(t`Audio: ` + clip.track)} className="flex min-w-0 items-center gap-2 text-left"><Icon name="music-note" size={14} className="shrink-0 text-white/85"/><span className="shrink-0 text-[13px] font-bold drop-shadow">{clip.track}</span><span className="truncate text-[13px] text-white/65">{clip.artist}</span></button>
        </div>

        {feedOpen && <><button type="button" aria-label={t`Close feed picker`} onClick={() => setFeedOpen(false)} className="absolute inset-0 z-[5] bg-black/55"/><section className="absolute left-[14px] right-[14px] z-[6] flex flex-col rounded-[20px] border border-white/15 bg-[rgba(24,23,20,.94)] px-[14px] pb-2 pt-[13px] shadow-xl backdrop-blur-xl" style={{ top: ios ? 106 : 90 }}><div className="flex items-baseline justify-between px-1 pb-2"><span className="font-mono text-[9px] uppercase tracking-[0.11em] text-white/55"><Trans>Clips feed</Trans></span><span className="font-mono text-[9px] tracking-wider text-white/55"><Trans>video only</Trans></span></div>{clipFeeds.map((item) => <button key={item.id} type="button" onClick={() => { setFeed(item.id); setFeedOpen(false); }} className="flex items-center gap-3 border-b border-white/10 py-3 text-left last:border-0"><Icon name={item.id === "friends" ? "users-three" : item.id === "foryou" ? "sparkle" : "squares-four"} size={17} className="text-white/80"/><span className="min-w-0 flex-1"><span className="block text-[13.5px] font-bold text-white">{item.name}</span><span className="mt-0.5 block font-mono text-[8.5px] tracking-wider text-white/50">{item.note}</span></span>{feed === item.id && <Icon name="check" size={16}/>}</button>)}</section></>}

        {cameraOpen && <div className="absolute inset-0 z-[8] overflow-hidden bg-[#0d0c0a]"><div className="absolute inset-0 bg-[repeating-linear-gradient(22deg,#232019_0_22px,#1a1813_22px_44px)]"/><div className="absolute inset-0 bg-gradient-to-b from-black/55 via-transparent to-black/80"/><span className="absolute left-0 right-0 top-[47%] text-center font-mono text-[9.5px] uppercase tracking-[0.1em] text-white/35"><Trans>camera preview</Trans></span><header className="absolute left-[14px] right-[14px] top-[calc(env(safe-area-inset-top)+8px)] flex items-center justify-between"><button type="button" onClick={() => { setCameraOpen(false); setCameraReview(false); }} aria-label={t`Close camera`} className="grid h-[34px] w-[34px] place-items-center rounded-full bg-black/45"><Icon name="x" size={17}/></button><button type="button" onClick={() => setMuted((value) => !value)} className="rounded-full bg-black/45 px-4 py-2 text-xs"><Icon name="music-note" size={14}/> {muted ? t`Sound off` : t`Sound on`}</button><span className="w-[34px]"/></header><div className="absolute bottom-[calc(env(safe-area-inset-bottom)+28px)] left-0 right-0 flex flex-col items-center gap-5"><div className="flex justify-center gap-1.5">{[t`6s loop`, "15s", "60s"].map((length) => <button key={length} type="button" onClick={() => setClipLength(length)} className={`rounded-full px-3 py-1.5 text-xs font-bold ${clipLength === length ? "bg-white text-ink" : "bg-black/45 text-white/85"}`}>{length}</button>)}</div><div className="flex w-full items-center justify-between px-7"><button type="button" onClick={() => toast(t`Camera roll is not connected yet`)} className="flex flex-col items-center gap-1 text-xs"><Icon name="image" size={21}/><Trans>Upload</Trans></button><button type="button" aria-label={t`Record clip`} onClick={() => setCameraReview(true)} className="grid h-[70px] w-[70px] place-items-center rounded-full border-[4px] border-white"><span className="h-[54px] w-[54px] rounded-full bg-white"/></button><button type="button" onClick={() => setCameraReview(true)} className="flex flex-col items-center gap-1 text-xs"><Icon name="arrow-right" size={21}/><Trans>Next</Trans></button></div><p className="font-mono text-[9px] uppercase tracking-wider text-white/55"><Trans>Hold to record · tap for photo</Trans></p></div>{cameraReview && <div className="absolute inset-0 z-[2] flex flex-col bg-bg text-ink"><header className="flex items-center gap-3 border-b border-rule px-4 pb-3 pt-[calc(env(safe-area-inset-top)+8px)]"><button type="button" onClick={() => setCameraReview(false)} aria-label={t`Back to camera`}><Icon name="arrow-left" size={18}/></button><span className="flex-1 font-serif text-xl font-semibold"><Trans>New clip</Trans></span><span className="font-mono text-[9px] uppercase text-ink2">{clipLength}</span></header><div className="flex flex-1 flex-col items-center justify-center px-6 text-center"><span className="grid h-20 w-20 place-items-center rounded-2xl bg-chip"><Icon name="play" size={28}/></span><p className="mt-4 font-semibold"><Trans>Your take</Trans></p><p className="mt-2 text-sm text-ink2"><Trans>Clip recording is a preview in this design. Connect the camera endpoint to publish a video.</Trans></p></div><footer className="flex gap-3 border-t border-rule p-4"><button type="button" onClick={() => { setCameraReview(false); toast(t`Draft saved`); }} className="flex-1 rounded-full border border-rule py-3 text-sm font-semibold"><Trans>Save draft</Trans></button><button type="button" onClick={() => { setCameraOpen(false); setCameraReview(false); toast(t`Clip ready to post`); }} className="flex-1 rounded-full bg-ink py-3 text-sm font-semibold text-bg"><Trans>Post clip</Trans></button></footer></div>}</div>}
        {notice && <div role="status" className="absolute left-1/2 top-1/2 z-[6] -translate-x-1/2 rounded-full bg-black/75 px-4 py-2 text-xs text-white">{notice}</div>}
      </div>
    </Screen>
  );
}
