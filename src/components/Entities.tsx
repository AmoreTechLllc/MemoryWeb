import { t } from "@lingui/core/macro";
import { Plural, Trans } from "@lingui/react/macro";
import { entityLoads, entityPath, shownNames, type EntityKind, type EntityName, type EntityOverview, type EntityStory } from "../lib/api/entities";
import { linkPath } from "../lib/api/linkConversation";
import { prefetchKept } from "../lib/api/kept";
import { siteOf } from "../lib/coverage";
import { compact } from "../lib/i18n/format";
import { go } from "../lib/nav";
import { useKept } from "../lib/useKept";
import Coverage from "./Coverage";
import LinkPreviewImage from "./LinkPreviewImage";
import Icon from "./ui/Icon";

const KIND_ICONS: Record<EntityKind, string> = { person: "user", place: "map-pin", organization: "users-three", work: "book-open-text", event: "calendar-blank" };
const open = (id: string) => go(entityPath(id));
const ahead = (id: string) => prefetchKept([entityLoads.entity(id)]);

/** Who and what a headline names, each opening its page. */
export function EntityChips({ names, inset }: { names: EntityName[]; inset: string }) {
  const shown = shownNames(names);
  if (shown.length === 0) return null;
  return (
    <ul aria-label={t`In this story`} className={`no-scrollbar flex gap-1.5 overflow-x-auto pt-2.5 ${inset}`}>
      {shown.map(({ id, name, kind }) => (
        <li key={id} className="flex-none">
          <button type="button" onPointerDown={() => ahead(id)} onClick={() => open(id)} className="flex min-h-[36px] max-w-[220px] items-center gap-1.5 rounded-full border border-rule bg-surface pl-2.5 pr-3 text-[13px] font-semibold">
            <Icon name={KIND_ICONS[kind]} size={13} className="flex-none text-accent-ico"/><span className="truncate">{name}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** People, places and others with a line about each. */
export function EntityRows({ names, tiles = false }: { names: EntityName[]; tiles?: boolean }) {
  return names.map(({ id, name, description, kind, picture }) => (
    <button key={id} type="button" onPointerDown={() => ahead(id)} onClick={() => open(id)} className={`flex min-h-[64px] w-full items-center gap-3 text-left ${tiles ? "rounded-[18px] bg-surface p-2.5 pr-3.5" : "border-t border-hair px-3.5 py-2.5 first:border-0"}`}>
      <span className={`relative grid h-11 w-11 flex-none place-items-center overflow-hidden bg-chip text-ink2 ${kind === "person" ? "rounded-full" : "rounded-[12px]"}`}>
        <Icon name={KIND_ICONS[kind]} size={18}/>
        {picture && <LinkPreviewImage src={picture} className="absolute inset-0 h-full w-full bg-white object-cover object-top"/>}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-bold">{name}</span>
        {description && <span className="line-clamp-2 text-[13px] leading-[1.35] text-ink2">{description}</span>}
      </span>
      <Icon name="caret-right" size={12} className="flex-none text-ink2"/>
    </button>
  ));
}

/** What is known about someone or something: who they are in a line, and where to read more. */
export function EntityFacts({ about, heading }: { about: EntityOverview; heading: 1 | 2 }) {
  return (
    <>
      <span role="heading" aria-level={heading} className="block break-words font-serif text-[28px] font-semibold leading-[1.1] tracking-[-0.02em] text-pretty">{about.name}</span>
      {about.description && <p className={`mt-2 leading-[1.45] ${about.intro ? "text-[14px] text-ink2" : "text-[16px]"}`}>{about.description}</p>}
      {about.intro && <p lang={about.wikipedia?.slice("https://".length).split(".")[0]} className="mt-2.5 text-[16px] leading-[1.45] text-pretty">{about.intro}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
        {about.wikipedia && <a href={about.wikipedia} target="_blank" rel="noopener noreferrer" className="flex min-h-[38px] items-center gap-1.5 rounded-full border border-rule bg-surface px-3.5 text-[13.5px] font-semibold text-ink"><Trans>More on Wikipedia</Trans><Icon name="arrow-up-right" size={12}/></a>}
        {about.intro && <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="license noopener noreferrer" className="flex min-h-[38px] items-center text-[12px] text-ink2 underline underline-offset-2"><Trans>Text from Wikipedia, CC BY-SA</Trans></a>}
        {about.photo && <a href={about.photo.page} target="_blank" rel="noopener noreferrer" className="flex min-h-[38px] items-center text-[12px] text-ink2 underline underline-offset-2"><Trans>Photo credit</Trans></a>}
      </div>
    </>
  );
}

/** On the profile of someone Paper knows from the news or Wikipedia: opens their page. Nothing for everyone else. */
export function KnownAsRow({ account }: { account: string }) {
  const { value } = useKept(entityLoads.knownAs(account));
  const [about] = shownNames(value ? [value.about] : []);
  if (!value || !about) return null;
  const { stories } = value;
  return (
    <button type="button" onPointerDown={() => ahead(about.id)} onClick={() => open(about.id)} className="mt-3.5 flex min-h-[56px] w-full items-center gap-3 rounded-[16px] border border-rule bg-surface px-3.5 py-2.5 text-left">
      <Icon name={stories ? "newspaper" : KIND_ICONS[about.kind]} size={20} className="flex-none text-accent-ico"/>
      <span className="min-w-0 flex-1">
        <span className="block text-[14.5px] font-bold">{stories ? <Trans>In the news</Trans> : <Trans>About {about.name}</Trans>}</span>
        <span className="line-clamp-2 text-[13px] leading-[1.35] text-ink2">{stories ? <Plural value={stories} one="# recent story" other="# recent stories"/> : about.description ?? t`Read more on Wikipedia`}</span>
      </span>
      <Icon name="caret-right" size={12} className="flex-none text-ink2"/>
    </button>
  );
}

/** Pages in the news, one for each event: a tap opens the page, the button under it who is talking about it. */
export function StoryRows({ stories, tiles = false }: { stories: EntityStory[]; tiles?: boolean }) {
  return stories.map((story) => (
    <article key={story.url} className={tiles ? "overflow-hidden rounded-[18px] bg-surface" : "border-t border-rule first:border-0"}>
      <a href={story.url} target="_blank" rel="noopener noreferrer" className={`flex gap-3 text-ink ${tiles ? "items-center p-2.5 pb-0" : "items-start px-3.5 pt-3"}`}>
        {tiles && story.image && <LinkPreviewImage src={story.image} className="h-[52px] w-[52px] flex-none rounded-[12px] object-cover"/>}
        <span className={`flex min-w-0 flex-1 ${tiles ? "flex-col-reverse px-1" : "flex-col"}`}>
          <span className="block truncate font-mono text-[11px] tracking-[0.014em] text-ink2">{siteOf(story.url)}</span>
          <span className={`mt-0.5 line-clamp-3 text-pretty ${tiles ? "text-[14.5px] font-bold leading-[1.3]" : "font-serif text-[16.5px] font-semibold leading-[1.28]"}`}>{story.title}</span>
        </span>
        {!tiles && story.image && <LinkPreviewImage src={story.image} className="h-[60px] w-[60px] flex-none rounded-[12px] object-cover"/>}
      </a>
      <button type="button" onClick={() => go(linkPath(story.url))} className="flex min-h-[40px] items-center gap-1.5 px-3.5 pb-1 text-[12.5px] font-semibold text-ink2">
        <Plural value={story.people} one={`Shared by ${compact.format(story.people)} person`} other={`Shared by ${compact.format(story.people)} people`}/><Icon name="caret-right" size={11}/>
      </button>
      <Coverage pages={story.coverage}/>
    </article>
  ));
}
