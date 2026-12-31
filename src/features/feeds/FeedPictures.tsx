import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import Icon from "../../components/ui/Icon";
import type { FeedPerson } from "../../lib/api/ownFeeds";
import { PICTURE_TYPES, pictureFile } from "../../lib/pictureFile";
import { FeedMosaic } from "./OwnFeedParts";

export type PictureKind = "avatar" | "banner";
/** A picture chosen but not saved yet. `sent` is its address on the Pod, once it is there. */
export type ChosenPicture = { file: File; url: string; sent?: string };

const LOOK = { avatar: { most: 1024, square: true }, banner: { most: 2000 } } as const;
const PILL = "relative flex min-h-11 items-center justify-center rounded-full border border-rule bg-surface px-3.5 text-[14px] font-semibold text-ink outline-offset-2 focus-within:outline-2 focus-within:outline-accent";

/** A feed's banner and avatar while it is named: what it has, and buttons to choose others or take them away. */
export default function FeedPictures({ avatar, banner, people, opening, onOpening, onChoose, onRemove, onProblem }: {
  avatar: string | null;
  banner: string | null;
  people: readonly FeedPerson[];
  /** The one being made ready: saving waits for it. */
  opening: PictureKind | null;
  onOpening: (kind: PictureKind | null) => void;
  onChoose: (kind: PictureKind, picture: ChosenPicture) => void;
  onRemove: (kind: PictureKind) => void;
  onProblem: (problem: string) => void;
}) {
  const choose = async (kind: PictureKind, chosen: File | undefined) => {
    if (!chosen || opening) return;
    onProblem("");
    onOpening(kind);
    const file = PICTURE_TYPES.split(",").includes(chosen.type) ? await pictureFile(chosen, LOOK[kind]) : null;
    if (file) onChoose(kind, { file, url: URL.createObjectURL(file) });
    else onProblem(t`That picture couldn’t be opened. Use a JPEG, PNG or WebP picture.`);
    onOpening(null);
  };
  const input = (kind: PictureKind, label: string) => (
    <input type="file" accept={PICTURE_TYPES} disabled={opening !== null} aria-label={label} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" onChange={(event) => { void choose(kind, event.target.files?.[0]); event.target.value = ""; }}/>
  );
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3"><h2 className="text-[15px] font-semibold"><Trans>Banner and avatar</Trans></h2><span className="font-mono text-[12px] text-ink2"><Trans>Banner is optional</Trans></span></div>
      <div className="relative pb-[30px]">
        {banner ? <img src={banner} alt="" className="block h-[124px] w-full rounded-[18px] bg-chip object-cover"/>
          : <label className="relative flex h-[124px] w-full items-center justify-center gap-[9px] rounded-[18px] border-[1.5px] border-dashed border-ink2 text-[15px] font-semibold outline-offset-2 focus-within:outline-2 focus-within:outline-accent"><Icon name="image" size={20}/><Trans>Add a banner</Trans>{input("banner", t`Add a banner`)}</label>}
        <div className="absolute bottom-0 left-3.5 rounded-[17px] shadow-[0_0_0_4px_var(--bg)]">
          {avatar ? <img src={avatar} alt="" className="block h-17 w-17 rounded-[17px] bg-chip object-cover"/> : <FeedMosaic people={people} className="h-17 w-17 rounded-[17px]" iconSize={26}/>}
        </div>
      </div>
      <div aria-busy={opening !== null} className="flex flex-wrap gap-2">
        <label className={PILL}>{avatar ? <Trans>Change avatar</Trans> : <Trans>Choose an avatar</Trans>}{input("avatar", avatar ? t`Change avatar` : t`Choose an avatar`)}</label>
        {avatar && <button type="button" onClick={() => onRemove("avatar")} className={PILL}><Trans>Remove avatar</Trans></button>}
        {banner && <label className={PILL}><Trans>Change banner</Trans>{input("banner", t`Change banner`)}</label>}
        {banner && <button type="button" onClick={() => onRemove("banner")} className={PILL}><Trans>Remove banner</Trans></button>}
      </div>
      {!avatar && <p className="text-[13px] leading-[1.45] text-ink2"><Trans>The avatar is made from the people in the feed until you choose one.</Trans></p>}
    </section>
  );
}
