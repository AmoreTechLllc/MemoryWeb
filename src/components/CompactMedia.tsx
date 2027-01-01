import { t } from "@lingui/core/macro";
import { blursAuthor } from "../lib/moderationView";
import { postPage } from "../lib/nav";
import { useSettingEnabled } from "../lib/settings";
import type { PostWarnings } from "../lib/usePostWarnings";
import type { Post, Reply } from "../lib/api/types";
import { picturesOf } from "../lib/shownMedia";
import { playsHere } from "../lib/videoLinks";
import { AltBadge, AltList } from "./AltText";
import LinkEmbed from "./LinkEmbed";
import LinkPlayButton from "./LinkPlayButton";
import { mediaLanguage } from "../lib/translation/mediaLanguage";
import LinkPreviewImage from "./LinkPreviewImage";
import MediaSlides from "./MediaSlides";
import MediaCover, { AudioAttachment, CoverAgain } from "./MediaCover";
import Picture from "./Picture";
import VideoPlayer, { AnimatedImage } from "./VideoPlayer";

/** Who it is from and where it is, for when it goes on in the mini player. */
function sourceOf(item: Post | Reply) {
  const { name, handle, avatar } = "author" in item ? item.author : { name: item.who, handle: item.handle, avatar: item.avatar };
  const post = "author" in item ? item : item.post;
  return { name, handle, avatar: blursAuthor(item) ? undefined : avatar, page: post && postPage(post), author: post?.author.id };
}

/**
 * The media of a reply or a quoted post, smaller than in a post of its own: its cover while something hides it, else
 * the link, audio, video and pictures, each with its description.
 */
export default function CompactMedia({ item, warnings, keyword, onWhy }: { item: Post | Reply; warnings: PostWarnings; keyword?: string; onWhy: () => void }) {
  const lang = mediaLanguage(item);
  const altAlways = useSettingEnabled("alt-always", false);
  if (warnings.coverOn) return <MediaCover item={item} labels={item.labels} warnings={warnings} keyword={keyword} ratio="16 / 10" className="mt-2.5 rounded-xl" onWhy={onWhy} />;
  const { pictures, videoAlone } = picturesOf(item);
  const from = sourceOf(item);
  const again = warnings.canCover ? <CoverAgain onClick={warnings.cover} /> : null;
  return <>
    {item.linkCard && (
      <div className="relative mt-2.5 overflow-hidden rounded-xl border border-rule bg-chip/50">
        <LinkPlayButton link={item.linkCard} by={from.name} page={from.page} author={from.author} className="h-full w-[132px]" />
        <LinkEmbed link={item.linkCard} />
        <a href={item.linkCard.url} target="_blank" rel="noopener noreferrer" className="flex min-h-[64px] items-stretch">
          {/* A video's still is wide enough for its play button. */}
          {item.linkCard.image && <LinkPreviewImage src={item.linkCard.image} className={`shrink-0 object-cover ${playsHere(item.linkCard) ? "min-h-[84px] w-[132px]" : "w-[84px]"}`}/>}
          <span className="flex min-w-0 flex-1 flex-col justify-center gap-0.5 px-3 py-2">
            <span className="truncate font-mono text-[10px] uppercase tracking-wider text-ink2">{item.linkCard.domain}</span>
            <span className="line-clamp-2 font-serif text-[15px] font-semibold leading-[1.25]">{item.linkCard.title}</span>
          </span>
        </a>
      </div>
    )}
    {[...(item.audio ? [item.audio] : []), ...(item.moreAudio ?? [])].map((audio) => <AudioAttachment key={audio.src} audio={audio} from={from} className="mt-2.5" />)}
    {item.slides && <MediaSlides slides={item.slides} lang={lang} from={{ title: t`Video by ${from.name}`, by: from.handle, page: from.page, author: from.author }} className="relative mt-2.5 aspect-[4/3] overflow-hidden rounded-xl bg-chip" contain showAlt={!altAlways} corner={warnings.canCover}>{again}</MediaSlides>}
    {item.video && !item.slides && (
      <div className="relative mt-2.5 aspect-[16/10] overflow-hidden rounded-xl">
        <VideoPlayer key={item.video.src} video={item.video} contain from={{ title: t`Video by ${from.name}`, by: from.handle, page: from.page, author: from.author }} />
        {!altAlways && <AltBadge lang={lang} alt={item.video.alt} badge="left-[11px] top-[10px]" />}
        {videoAlone && again}
      </div>
    )}
    {pictures.length > 0 && (
      <div className={`relative mt-2.5 grid gap-1 overflow-hidden rounded-xl ${pictures.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}>
        {pictures.map((image, index) => {
          // A GIF that waits for a tap may have no still image to give it a height.
          const shape = pictures.length > 1 ? "aspect-square" : image.gif ? "aspect-[4/3]" : "max-h-[320px]";
          // An odd last one fills its row.
          const wide = pictures.length > 1 && pictures.length % 2 === 1 && index === pictures.length - 1;
          return <div key={`${image.src}:${index}`} className={`relative overflow-hidden ${wide ? "col-span-2" : ""}`}>
            {image.gif
              ? <AnimatedImage src={image.src} still={image.still} alt={image.alt ?? ""} className={`w-full object-cover ${wide ? "aspect-[2/1]" : shape}`} />
              : <Picture src={image.src} alt={image.alt ?? ""} loading="lazy" className={`w-full object-cover ${wide ? "aspect-[2/1]" : shape}`} />}
            {!altAlways && <AltBadge lang={lang} alt={image.alt} badge="bottom-[8px] left-[8px]" />}
          </div>;
        })}
        {again}
      </div>
    )}
    {altAlways && <AltList lang={lang} images={pictures} video={item.video} slides={item.slides} />}
  </>;
}
