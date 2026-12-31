import { t } from "@lingui/core/macro";
import { useCallback, useEffect, useState } from "react";
import Avatar from "../../components/ui/Avatar";
import { useKeywordFiltersVersion } from "../../lib/api/keywordFilterSync";
import { useSignedInUserId } from "../../lib/api/session";
import { fetchStoriesOf, markStoriesSeen, STORIES_CHANGED_EVENT, type StoriesOf } from "../../lib/api/stories";
import type { Mate } from "../../lib/api/types";
import { matchedKeywordFilter } from "../../lib/keywordFilters";
import StoryViewer from "../feed/StoryViewer";

type Props = {
  /** Whose stories to look for: their address, their ATProto identity or both. Null shows only the picture. */
  who: { uri: string | null; did: string | null } | null;
  own?: boolean;
  name: string;
  handle: string;
  src?: string;
};

/** A profile's picture. While the person has a story up it has a ring, and a tap plays their stories. What one account may see isn't kept for the next. */
export default function ProfilePicture(props: Props) {
  return <PictureWithStories key={useSignedInUserId()} {...props} />;
}

function PictureWithStories({ who, own = false, name, handle, src }: Props) {
  const uri = who?.uri ?? null;
  const did = who?.did ?? null;
  const key = `${uri ?? ""} ${did ?? ""}`;
  // Kept with whom they were read for, so a late answer never shows on another profile.
  const [found, setFound] = useState<{ key: string; stories: StoriesOf } | null>(null);
  // What was opened, as it was then: a filter that changes meanwhile doesn't move the story on screen.
  const [open, setOpen] = useState<Mate | null>(null);

  useEffect(() => {
    if (!uri && !did) return;
    let left = false;
    const read = () => {
      fetchStoriesOf({ uri, did }, own)
        .then((stories) => { if (!left) setFound({ key, stories }); })
        // Without them the profile just has no ring.
        .catch(() => undefined);
    };
    read();
    window.addEventListener(STORIES_CHANGED_EVENT, read);
    return () => {
      left = true;
      window.removeEventListener(STORIES_CHANGED_EVENT, read);
    };
  }, [key, uri, did, own]);

  useKeywordFiltersVersion();
  const stories = (uri || did) && found?.key === key ? found.stories : null;
  // A story's words are on its picture, so one that a filter matches is left out.
  const frames = (stories?.frames ?? []).filter((frame) => own || !matchedKeywordFilter({ id: frame.story?.id, text: `${frame.text}\n${frame.story?.alt ?? ""}` }, "Profiles"));
  const author = stories?.author ?? null;
  const newest = frames.at(-1)?.at;
  const seen = useCallback(() => {
    if (own || !author || !newest) return;
    setFound((now) => now && { ...now, stories: { ...now.stories, fresh: false } });
    void markStoriesSeen(author, newest).catch(() => undefined);
  }, [own, author, newest]);
  const close = useCallback(() => setOpen(null), []);

  const picture = <Avatar name={name} src={src} size={82} />;
  const ring = own || stories?.fresh ? "var(--accent)" : "var(--rule)";
  return (
    <>
      {frames.length === 0 ? picture : <button type="button" onClick={() => setOpen({ id: author ?? key, own, name, handle, avatar: src, fresh: false, frames })} aria-haspopup="dialog" aria-label={own ? t`Your story` : t`${name}'s story`} className="block rounded-full" style={{ boxShadow: `0 0 0 3px var(--bg), 0 0 0 5.5px ${ring}` }}>
        {picture}
      </button>}
      {open && <StoryViewer mates={[open]} startIndex={0} onSeen={seen} onClose={close} />}
    </>
  );
}
