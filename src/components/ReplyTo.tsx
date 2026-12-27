import { personPath } from "../lib/api/accounts";
import { go } from "../lib/nav";
import { lookData } from "../lib/quickLook";
import Icon from "./ui/Icon";

/** Whom a reply answers, as the design has it; a tap opens their profile. Without a name, `missing` says why. */
export default function ReplyTo({ name, id, missing = "a post that isn’t shown here", tone = "text-ink2", className = "" }: { name?: string; id?: string; missing?: string; tone?: string; className?: string }) {
  return (
    <div className={`flex min-w-0 items-center gap-[5px] text-[11.5px] font-semibold ${tone} ${className}`}>
      <Icon name="chat-teardrop-text" size={12} className="shrink-0" />
      <span className="truncate">Reply to {!name ? missing : id ? <button type="button" className="inline" data-look={lookData({ kind: "person", id })} onClick={(event) => { event.stopPropagation(); go(personPath(id)); }}>{name}</button> : name}</span>
    </div>
  );
}
