import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useEffect, useState } from "react";
import { ThreadLook } from "../features/feed/ThreadPage";
import ProfileLook from "../features/profile/ProfileLook";
import { loadPreview, wasRefused } from "../lib/api/linkPreview";
import { linkHost } from "../lib/api/profileLinks";
import type { LinkCard } from "../lib/api/types";
import { matchedKeywordFilter } from "../lib/keywordFilters";
import { go } from "../lib/nav";
import { followPresses } from "../lib/profileAhead";
import { closeLook, followHolds, lookPath, useLook, type Look } from "../lib/quickLook";
import Contained from "./Contained";
import LinkReaderSheet from "./LinkReaderSheet";
import QuickSheet from "./QuickSheet";
import Icon from "./ui/Icon";

/** Shows what is held down or Shift-clicked anywhere in Paper. */
export default function QuickLook() {
  const look = useLook();
  useEffect(() => {
    const stop = followHolds();
    const stopPresses = followPresses();
    return () => { stop(); stopPresses(); closeLook(); };
  }, []);
  if (!look) return null;
  const key = JSON.stringify(look);
  if (look.kind === "link") return <LinkLook key={key} url={look.url} card={look.card} />;
  const person = look.kind === "person";
  return (
    <QuickSheet key={key} label={person ? t`Profile` : t({ message: "Post", context: "A post, as a heading" })} onClose={closeLook} open={<OpenWhole look={look} label={person ? t`Open profile` : t`Open post`} />}>
      <Contained fallback={<p role="status" className="px-5 py-10 text-center text-[14px] text-ink2"><Trans>This couldn’t be shown.</Trans></p>}>
        {person ? <ProfileLook id={look.id} /> : <ThreadLook {...(look.kind === "post" ? { uri: look.uri } : { sampleId: look.id })} onClose={closeLook} />}
      </Contained>
    </QuickSheet>
  );
}

function OpenWhole({ look, label }: { look: Exclude<Look, { kind: "link" }>; label: string }) {
  return (
    <button type="button" onClick={() => { closeLook(); go(lookPath(look)); }} className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full bg-ink text-[13px] font-semibold text-bg">
      {label} <Icon name="arrow-right" size={14} />
    </button>
  );
}

/**
 * A link in a post's words has no card with it: what Memory reads of the page is shown once it is there. As in a
 * thread, a preview with words the reader filters is left out, and the address stands alone.
 */
function LinkLook({ url, card }: { url: string; card?: LinkCard }) {
  const [read, setRead] = useState<{ card: LinkCard | null; refused: boolean } | null>(null);
  useEffect(() => {
    if (card) return;
    let left = false;
    void loadPreview(url).then((found) => { if (!left) setRead({ card: found, refused: wasRefused(url) }); });
    return () => { left = true; };
  }, [url, card]);
  const domain = linkHost(url);
  const found = read?.card && !matchedKeywordFilter({ text: "", linkCard: read.card }, "Replies and threads") ? read.card : null;
  return <LinkReaderSheet link={card ?? found ?? { url, domain, title: domain }} refused={read?.refused} onClose={closeLook} />;
}
