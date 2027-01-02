import { t } from "@lingui/core/macro";
import { Plural, Trans } from "@lingui/react/macro";
import { useId, useState } from "react";
import Avatar from "../../components/ui/Avatar";
import Icon from "../../components/ui/Icon";
import { MemoryApiRequestError } from "../../lib/api/client";
import { editFeedPath, newFeedPath, newFeedWithPath, ownFeedPosts, updateOwnFeed, useOwnFeeds, type OwnFeed } from "../../lib/api/ownFeeds";
import type { Author, Post } from "../../lib/api/types";
import { entryLabel, SOURCE_ICON, tagsOf, type People } from "../../lib/feedPeople";
import { addEntries, entryKey, isSource, suggestedDescription, typedParts, withMeaning, withoutEntry, WORD_MAX, type FeedEntry, type FeedRules, type WordEntry } from "../../lib/feedRules";
import { closeFeedSheet, openFeedSheet, useFeedSheet } from "../../lib/feedSheet";
import { go } from "../../lib/nav";
import { toast } from "../../lib/toast";
import { isOpen } from "../../lib/trendStory";
import { useKept } from "../../lib/useKept";
import { Note } from "./FeedParts";
import AddToList from "../lists/AddToList";
import MeaningSheet from "./MeaningSheet";
import { OwnFeedPicture, WhoSees } from "./OwnFeedParts";
import Sheet, { SHEET_BUTTON } from "./Sheet";

/** The handle, or null where only an address stands in for one. */
const handleOf = ({ handle }: Pick<Author, "handle">) => { const bare = handle?.replace(/^@/, "") ?? ""; return bare && !/^(did:|https?:)/.test(bare) ? bare : null; };
const accountOf = (person: Pick<Author, "id" | "handle">): FeedEntry | null => {
  const handle = handleOf(person);
  return person.id ? { type: "account", value: person.id, ...(handle ? { handle } : {}) } : null;
};

const rulesOf = ({ include, exclude, together, order }: OwnFeed): FeedRules => ({ include, exclude, together, order });
/** Saves what goes in and stays out. A description that Paper wrote goes on saying what is in the feed. */
function saveRules(feed: OwnFeed, change: Partial<FeedRules>, known: People, author: Pick<Author, "id" | "name">) {
  const people: People = author.id ? new Map([[author.id, { name: author.name, handle: null, avatarUrl: null }], ...known]) : known;
  const describe = (rules: FeedRules, everyone: boolean) => suggestedDescription(rules, (entry) => entryLabel(entry, people), everyone);
  const written = [false, true].some((everyone) => feed.description === describe(rulesOf(feed), everyone));
  return updateOwnFeed(feed.id, { ...change, ...(written ? { description: describe({ ...rulesOf(feed), ...change }, feed.publishedAs !== null) } : {}) });
}
const whyNot = (error: unknown) => (error instanceof MemoryApiRequestError && error.message ? error.message : t`That couldn't be saved. Try again in a moment.`);

/** The post in a line or two, so that it is clear which one is meant; not its words when they come with a cover. */
const Excerpt = ({ post }: { post: Post }) => <span className="line-clamp-2 break-words">{post.text && isOpen(post, "Subscribed feeds") ? `${post.author.name}: “${post.text}”` : post.author.name}</span>;

const ROW = "flex min-h-[52px] w-full items-center gap-3 border-t border-rule py-2 text-left text-[15px] font-semibold";

/** Puts a person, or a hashtag of theirs, into feeds the account made, or takes it out again. */
function AddToFeed({ person, tags, onClose }: { person: Pick<Author, "id" | "handle" | "name">; tags: WordEntry[]; onClose: () => void }) {
  const { feeds, people, problem, reload } = useOwnFeeds();
  const account = accountOf(person);
  const things = [...(account ? [account] : []), ...tags];
  const [picked, setPicked] = useState(0);
  const [saving, setSaving] = useState<string | null>(null);
  const [failed, setFailed] = useState("");
  const thing = things[picked];
  const nameOf = (entry: FeedEntry) => (entry.type === "account" ? person.name : `#${entry.type === "word" ? entry.value : ""}`);
  if (!thing) return null;
  const has = (feed: OwnFeed, side: "include" | "exclude") => feed[side].some((entry) => entryKey(entry) === entryKey(thing));

  const change = async (feed: OwnFeed) => {
    if (saving) return;
    setFailed("");
    const rules = rulesOf(feed);
    const inIt = has(feed, "include");
    if (inIt && feed.include.length === 1) return setFailed(t`${nameOf(thing)} is all that is in ${feed.name}. Add something else to it first.`);
    const added = inIt ? null : addEntries(rules, "include", [thing]);
    if (added?.noRoom.length) return setFailed(t`${feed.name} is full. Take something out first.`);
    setSaving(feed.id);
    try {
      const { include, exclude } = added ? added.rules : withoutEntry(rules, "include", thing);
      await saveRules(feed, { include, exclude }, people, person);
    } catch (error) {
      setFailed(whyNot(error));
    } finally {
      setSaving(null);
    }
  };
  const make = () => {
    onClose();
    go(thing.type === "word" ? newFeedPath(thing.value) : newFeedWithPath({ id: thing.value, name: person.name, handle: handleOf(person) }));
  };

  return (
    <Sheet title={t`Add to a feed`} busy={saving !== null} onClose={onClose} foot={<button type="button" disabled={saving !== null} onClick={onClose} className={SHEET_BUTTON}><Trans>Done</Trans></button>}>
      {things.length > 1 && <div role="group" aria-label={t`What to add`} className="flex flex-wrap gap-2 pb-3.5">
        {things.map((entry, index) => (
          <button key={entryKey(entry)} type="button" aria-pressed={index === picked} disabled={saving !== null} onClick={() => { setPicked(index); setFailed(""); }} className={`flex min-h-11 max-w-full items-center gap-2 rounded-full border px-4 text-[15px] font-semibold ${index === picked ? "border-ink bg-ink text-bg" : "border-rule bg-surface"}`}>
            <span className="truncate">{nameOf(entry)}</span>
          </button>
        ))}
      </div>}
      {things.length === 1 && <p className="pb-3 text-[14px] leading-[1.45] text-ink2">{t`Everything ${person.name} posts goes into the feeds you choose.`}</p>}
      {problem ? <Note onRetry={reload}>{problem}</Note> : !feeds ? <p role="status" className="py-3 text-[15px] text-ink2"><Trans>Loading…</Trans></p> : feeds.map((feed) => {
        const on = has(feed, "include");
        return (
          <button key={feed.id} type="button" aria-pressed={on} disabled={saving !== null} onClick={() => void change(feed)} className={`${ROW} min-h-[64px] disabled:opacity-60`}>
            <OwnFeedPicture feed={feed} people={people} live={false} className="h-11 w-11 shrink-0 rounded-xl" iconSize={18}/>
            <span className="min-w-0 flex-1">
              <span className="block truncate">{feed.name}</span>
              <span className="block text-[13px] font-normal text-ink2">{saving === feed.id ? t`Saving…` : has(feed, "exclude") ? t`You keep this out. Tap to let it in.` : <WhoSees everyone={feed.publishedAs !== null}/>}</span>
            </span>
            <span aria-hidden="true" className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${on ? "bg-ink text-bg" : "border border-rule text-ink2"}`}><Icon name={on ? "check" : "plus"} size={15}/></span>
          </button>
        );
      })}
      <button type="button" disabled={saving !== null} onClick={make} className={`${ROW} min-h-[64px] disabled:opacity-60`}>
        <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-chip"><Icon name="plus" size={18}/></span>
        <Trans>New feed</Trans>
      </button>
      <p role="status" className="text-[14px] leading-[1.45] text-danger empty:hidden">{failed}</p>
    </Sheet>
  );
}

/** What a post is in a feed for, in a sentence. */
function reason(entry: FeedEntry): string {
  if (entry.type === "word") return entry.about ? t`The post has the word in it, and is about ${entry.about.name}.` : t`The post has the word or hashtag in it.`;
  if (entry.type === "account") return t`You put this person in the feed.`;
  if (entry.type === "community") return t`It was posted to this community, which is in the feed.`;
  return entry.type === "list" ? t`They are on this list, which is in the feed.` : t`They are in this starter pack, which is in the feed.`;
}

/** Says what put a post in a feed the account made. */
function WhyHere({ post, feed, onWrong, onClose }: { post: Post; feed: OwnFeed; onWrong: () => void; onClose: () => void }) {
  const { people } = useOwnFeeds();
  const entry = post.hereFor!;
  const label = entry.type === "account" ? post.author.name : entryLabel(entry, people);
  return (
    <Sheet title={t`Why am I seeing this?`} detail={<Excerpt post={post}/>} onClose={onClose} foot={<button type="button" onClick={onClose} className={SHEET_BUTTON}><Trans>Done</Trans></button>}>
      <div className="flex items-center gap-3 pb-3">
        <OwnFeedPicture feed={feed} people={people} live={false} className="h-11 w-11 shrink-0 rounded-xl" iconSize={18}/>
        <span className="min-w-0"><span className="block truncate text-[16px] font-semibold">{feed.name}</span><span className="block text-[14px] text-ink2">{feed.onHome ? t`Your feed, on Home` : t`Your feed`}</span></span>
      </div>
      <div className="flex items-start gap-3 border-t border-rule py-3">
        <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center text-follow">{entry.type === "account" ? <Avatar name={label} src={post.author.avatar} size={36}/> : <Icon name={isSource(entry) ? SOURCE_ICON[entry.type] : "hash"} size={22}/>}</span>
        <span className="min-w-0"><span className="block break-words text-[16px] font-semibold">{label}</span><span className="block text-[14px] leading-[1.45] text-ink2">{reason(entry)}</span></span>
      </div>
      <button type="button" onClick={() => { onClose(); go(editFeedPath(feed.id)); }} className={ROW}><Icon name="pencil-simple-line" size={18}/><Trans>Edit what’s in the feed</Trans></button>
      <button type="button" onClick={onWrong} className={ROW}><Icon name="prohibit" size={18}/><Trans>Doesn’t belong here</Trans></button>
    </Sheet>
  );
}

/** Tells a feed the account made what to keep out, starting from a post that shouldn't be there. */
function KeepOut({ post, feed: opened, onClose }: { post: Post; feed: OwnFeed; onClose: () => void }) {
  const id = useId();
  const { feeds, people } = useOwnFeeds();
  // As it is now, also when it was changed elsewhere since the post was shown.
  const feed = feeds?.find((one) => one.id === opened.id) ?? opened;
  const recent = useKept(ownFeedPosts(feed)).value?.posts ?? [];
  const account = accountOf(post.author);
  const looksFor = (entry: FeedEntry) => feed.include.some((other) => entryKey(other) === entryKey(entry));
  const tags = tagsOf(post).filter((tag) => !looksFor(tag));
  const options: { key: string; label: string; entry: FeedEntry; count: number }[] = [
    ...(account ? [{ key: "account", label: t`Everything from ${post.author.name}`, entry: account, count: recent.filter(({ author }) => author.id === account.value).length }] : []),
    ...tags.map((tag) => ({ key: entryKey(tag), label: `#${tag.value}`, entry: tag, count: recent.filter((one) => tagsOf(one).some((its) => entryKey(its) === entryKey(tag))).length })),
  ];
  const [picked, setPicked] = useState(options[0]?.key ?? "typed");
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [choosing, setChoosing] = useState(false);
  const meant = post.hereFor?.type === "word" ? feed.include.find((entry): entry is WordEntry => entry.type === "word" && entryKey(entry) === entryKey(post.hereFor!)) : undefined;

  const save = async (change: Partial<FeedRules>, done: string) => {
    setBusy(true);
    setProblem("");
    try {
      await saveRules(feed, change, people, post.author);
      onClose();
      toast(done);
    } catch (error) {
      setProblem(whyNot(error));
      setBusy(false);
    }
  };
  const keepOut = () => {
    const word = typedParts(typed).words[0];
    const entry: FeedEntry | undefined = picked === "typed" ? word ? { type: "word", value: word } : undefined : options.find(({ key }) => key === picked)?.entry;
    if (!entry) return setProblem(t`Type what to keep out first.`);
    const label = entry.type === "account" ? post.author.name : entry.value;
    if (entry.type === "word" && looksFor(entry)) return setProblem(t`“${label}” is what this feed looks for.`);
    const { rules, noRoom } = addEntries(rulesOf(feed), "exclude", [entry]);
    if (noRoom.length) return setProblem(t`${feed.name} is full. Take something out first.`);
    if (!rules.include.length) return setProblem(t`${label} is all that is in ${feed.name}. Add something else to it first.`);
    void save({ include: rules.include, exclude: rules.exclude }, t`${label} stays out of ${feed.name}`);
  };

  if (choosing && meant) return <MeaningSheet entry={meant} rules={feed} onClose={() => setChoosing(false)} onChoose={(about) => {
    setChoosing(false);
    void save({ include: withMeaning(rulesOf(feed), meant, about).include }, t`Saved`);
  }}/>;
  const option = (key: string, label: string, count: number | null) => (
    <label key={key} className="flex min-h-[58px] cursor-pointer items-center gap-3 border-t border-rule py-2">
      <input type="radio" name={id} checked={picked === key} disabled={busy} onChange={() => { setPicked(key); setProblem(""); }} className="h-5 w-5 shrink-0 appearance-none rounded-full border-[1.5px] border-ink2 bg-surface outline-offset-2 checked:border-[6px] checked:border-ink focus-visible:outline-2 focus-visible:outline-accent"/>
      <span className="min-w-0 flex-1 break-words text-[15px] font-semibold">{label}</span>
      {count !== null && count > 0 && <span className="shrink-0 text-right text-[13px] text-ink2"><Plural value={count} one="# recent post" other="# recent posts"/></span>}
    </label>
  );
  return (
    <Sheet title={t`What doesn’t belong?`} detail={<Excerpt post={post}/>} busy={busy} onClose={onClose} foot={<button type="button" disabled={busy} onClick={keepOut} className={SHEET_BUTTON}>{busy ? t`Saving…` : t`Keep it out`}</button>}>
      <fieldset>
        <legend className="sr-only"><Trans>What to keep out</Trans></legend>
        {options.map(({ key, label, count }) => option(key, label, count))}
        {option("typed", t`A word or phrase`, null)}
      </fieldset>
      {picked === "typed" && <input type="text" value={typed} maxLength={WORD_MAX} disabled={busy} aria-label={t`Word or phrase to keep out`} placeholder={t`giveaway`} autoCapitalize="none" enterKeyHint="done" onChange={(event) => { setTyped(event.target.value); setProblem(""); }} onKeyDown={(event) => { if (event.key === "Enter" && !event.nativeEvent.isComposing) keepOut(); }} className="mb-2 min-h-12 w-full rounded-[14px] border border-rule bg-bg px-3.5 text-[16px] outline-offset-[-2px] focus:outline-2 focus:outline-accent"/>}
      {meant && <button type="button" disabled={busy} onClick={() => setChoosing(true)} className={ROW}><Icon name="hash" size={18}/><span className="min-w-0 flex-1 break-words">{t`It’s about another ${meant.value}`}</span><Icon name="caret-right" size={15}/></button>}
      <p className="border-t border-rule pt-3 text-[14px] leading-[1.45] text-ink2"><Trans>It stays out, even if someone else in the feed shares it.</Trans></p>
      <p role="alert" className="pt-2 text-[14px] leading-[1.45] text-danger empty:hidden">{problem}</p>
    </Sheet>
  );
}

/** The sheet a post's or profile's menu opened, over whatever page is there. */
export default function PostFeedSheets() {
  const sheet = useFeedSheet();
  if (!sheet) return null;
  if (sheet.kind === "list") return <AddToList person={sheet.person} onClose={closeFeedSheet}/>;
  if (sheet.kind === "add") return <AddToFeed person={sheet.person} tags={sheet.tags} onClose={closeFeedSheet}/>;
  if (sheet.kind === "why") return <WhyHere post={sheet.post} feed={sheet.feed} onWrong={() => openFeedSheet({ ...sheet, kind: "out" })} onClose={closeFeedSheet}/>;
  return <KeepOut post={sheet.post} feed={sheet.feed} onClose={closeFeedSheet}/>;
}
