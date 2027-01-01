import { personPath } from "../lib/api/accounts";
import { go, openTag } from "../lib/nav";
import { openPackLink, pressed, type InputEvent } from "../lib/postLinks";
import { textRuns, type TextLink } from "../lib/textLinks";

/** Plain post text with its hashtags, addresses and mentions as links. */
export default function PostText({ text, links }: { text: string; links?: TextLink[] }) {
  return textRuns(text, links).map((run, index) => {
    if (!run.link) return run.text;
    const { type, value } = run.link;
    if (type === "link") return <a key={index} href={value} target="_blank" rel="noopener noreferrer nofollow ugc" onClick={(event) => { if (!openPackLink(event, value)) event.stopPropagation(); }} className="post-link">{run.text}</a>;
    const open = (event: InputEvent) => {
      if (!pressed(event)) return;
      event.stopPropagation();
      if (type === "tag") openTag(value);
      else go(personPath(value));
    };
    return <span key={index} role="link" tabIndex={0} data-mention={type === "mention" ? value : undefined} onClick={open} onKeyDown={open} className="post-link">{run.text}</span>;
  });
}
