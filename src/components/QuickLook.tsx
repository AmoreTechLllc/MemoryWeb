import { useEffect, useState } from "react";
import { ThreadLook } from "../features/feed/ThreadPage";
import ProfileLook from "../features/profile/ProfileLook";
import { loadPreview } from "../lib/api/linkPreview";
import { linkHost } from "../lib/api/profileLinks";
import type { LinkCard } from "../lib/api/types";
import { go } from "../lib/nav";
import { closeLook, followHolds, lookPath, useLook, type Look } from "../lib/quickLook";
import LinkReaderSheet from "./LinkReaderSheet";
import QuickSheet from "./QuickSheet";
import Icon from "./ui/Icon";

/** Shows what is held down or Shift-clicked anywhere in Paper. */
export default function QuickLook() {
  const look = useLook();
  useEffect(() => {
    const stop = followHolds();
    return () => { stop(); closeLook(); };
  }, []);
  if (!look) return null;
  const key = JSON.stringify(look);
  if (look.kind === "link") return <LinkLook key={key} url={look.url} card={look.card} />;
  const person = look.kind === "person";
  return (
    <QuickSheet key={key} label={person ? "Profile" : "Post"} onClose={closeLook} open={<OpenWhole look={look} label={person ? "Open profile" : "Open post"} />}>
      {person ? <ProfileLook id={look.id} /> : <ThreadLook {...(look.kind === "post" ? { uri: look.uri } : { sampleId: look.id })} onClose={closeLook} />}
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

/** A link in a post's words has no card with it: what Memory reads of the page is shown once it is there. */
function LinkLook({ url, card }: { url: string; card?: LinkCard }) {
  const [read, setRead] = useState<LinkCard | null>(null);
  useEffect(() => {
    if (card) return;
    let left = false;
    void loadPreview(url).then((found) => { if (!left) setRead(found); });
    return () => { left = true; };
  }, [url, card]);
  const domain = linkHost(url);
  return <LinkReaderSheet link={card ?? read ?? { url, domain, title: domain }} onClose={closeLook} />;
}
