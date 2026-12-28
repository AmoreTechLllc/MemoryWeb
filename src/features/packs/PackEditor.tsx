import { plural, t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Screen from "../../components/Screen";
import Avatar from "../../components/ui/Avatar";
import Icon from "../../components/ui/Icon";
import { MemoryApiRequestError } from "../../lib/api/client";
import { searchPeople, type ExplorePerson } from "../../lib/api/explore";
import { searchFeeds, type CustomFeed } from "../../lib/api/feeds";
import {
  deleteStarterPack,
  draftOf,
  EMPTY_PACK,
  feedLabel,
  PACK_DESCRIPTION_MAX,
  PACK_FEEDS_MAX,
  PACK_MEMBERS_MAX,
  PACK_NAME_MAX,
  packPeople,
  saveStarterPack,
  uploadPackPicture,
  type OwnStarterPack,
  type PackDraft,
  type PackPerson,
} from "../../lib/api/starterPacks";
import { postLanguages } from "../../lib/i18n/postLanguage";
import { useLoaded } from "../../lib/useKept";
import { PackFeed } from "../feeds/FeedParts";

const PICTURE_TYPES = "image/jpeg,image/png,image/webp";
const MAX_PICTURE_BYTES = 10 * 1024 * 1024;
const SEARCH_AFTER_MS = 350;
const HEADING = "mb-2 mt-6 font-mono text-[11px] uppercase tracking-[0.054em] text-ink2";
const FIELD = "mt-1.5 w-full rounded-xl border border-rule bg-surface px-3 text-[14px] text-ink outline-none";

type Shown = { name: string; handle: string | null; avatarUrl: string | null };

/** One hashtag, as the Pod takes it. */
const isTopic = (text: string) => !text || (/^[\p{L}\p{M}\p{N}_]+$/u.test(text) && /\p{L}/u.test(text));
const length = (text: string) => [...new Intl.Segmenter().segment(text)].length;
const shownOf = (person: PackPerson): Shown => ({ name: person.displayName || person.handle || person.id, handle: person.handle, avatarUrl: person.avatarUrl });
const withAt = (handle: string | null) => (!handle || handle.startsWith("@") ? handle : `@${handle}`);

function refusal(reason: string | undefined): string {
  switch (reason) {
    case "declined": return t`left this pack or said no to it`;
    case "blocked": return t`can’t be added because of a block`;
    case "limit": return t`there is no room left`;
    case "not_discoverable": return t`asked not to be found`;
    case "unknown_account": return t`has no account there`;
    default: return t`couldn’t be checked just now`;
  }
}

/** What someone typed, once they have paused. */
function useTyped(text: string): string {
  const [settled, setSettled] = useState("");
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(text.trim()), SEARCH_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [text]);
  return settled;
}

function Switch({ title, hint, on, onChange }: { title: string; hint: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <div className="flex items-center gap-3 border-b border-hair px-4 py-3 last:border-0">
      <span className="min-w-0 flex-1"><span className="block text-[14px] font-medium">{title}</span><span className="mt-0.5 block text-[12px] leading-[1.45] text-ink2">{hint}</span></span>
      <button type="button" role="switch" aria-checked={on} aria-label={title} onClick={() => onChange(!on)} className={`flex h-[26px] w-11 shrink-0 items-center rounded-full p-[3px] transition-colors ${on ? "justify-end bg-accent" : "justify-start bg-rule"}`}><span className="h-5 w-5 rounded-full bg-white shadow-sm" /></button>
    </div>
  );
}

function SearchField({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
  return (
    <label className="flex h-11 items-center gap-2 rounded-full bg-chip px-3.5 text-ink2">
      <Icon name="magnifying-glass" size={15} />
      <input type="search" value={value} onChange={(event) => onChange(event.target.value)} placeholder={label} aria-label={label} autoCapitalize="none" autoCorrect="off" className="min-w-0 flex-1 bg-transparent text-[14px] text-ink outline-none placeholder:text-ink2" />
    </label>
  );
}

function PersonLine({ person, detail, children }: { person: Shown; detail?: string | null; children: ReactNode }) {
  return (
    <div className="flex min-h-[58px] items-center gap-3 border-b border-hair px-3.5 py-2 last:border-0">
      <Avatar name={person.name} src={person.avatarUrl ?? undefined} size={38} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] font-semibold">{person.name}</span>
        <span className="block truncate text-[12px] text-ink2">{[withAt(person.handle), detail].filter(Boolean).join(" · ")}</span>
      </span>
      {children}
    </div>
  );
}

const BOX = "overflow-hidden rounded-2xl border border-rule bg-surface";
const ADD = "shrink-0 rounded-full bg-accent px-3.5 py-1.5 text-[13px] font-semibold text-white disabled:bg-chip disabled:text-ink2";
const REMOVE = "grid h-9 w-9 shrink-0 place-items-center rounded-full text-ink2";

/** Makes a starter pack, or changes one of the account's own: its details, feeds and people. */
export default function PackEditor({ pack, onClose, onSaved, onDeleted }: {
  /** Null for a new one. */
  pack: OwnStarterPack | null;
  onClose: () => void;
  onSaved: (pack: OwnStarterPack) => void;
  onDeleted: () => void;
}) {
  // The pack as the Pod has it: a save that got only part of the way goes on from there.
  const [saved, setSaved] = useState(pack);
  const [draft, setDraft] = useState<PackDraft>(() => (pack ? draftOf(pack) : EMPTY_PACK));
  const [pictures, setPictures] = useState<Partial<Record<"avatar" | "banner", { file: File; url: string }>>>({});
  const [people, setPeople] = useState<Map<string, Shown>>(new Map());
  const [who, setWho] = useState("");
  const [feedQuery, setFeedQuery] = useState("");
  const [feedNames, setFeedNames] = useState<Map<string, string>>(new Map());
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [refused, setRefused] = useState<string[] | null>(null);
  const [asking, setAsking] = useState<"delete" | "leave" | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const set = (change: Partial<PackDraft>) => setDraft((now) => ({ ...now, ...change }));

  const before = useMemo(() => (saved ? draftOf(saved) : EMPTY_PACK), [saved]);
  const changed = JSON.stringify(before) !== JSON.stringify(draft) || Boolean(pictures.avatar || pictures.banner);
  const states = useMemo(() => new Map((saved?.members ?? []).map((member) => [member.actorUri, member.state])), [saved]);
  const saidNo = (saved?.members ?? []).filter(({ state }) => state === "rejected" || state === "revoked").length;

  const [firstMembers] = useState(draft.members);
  useEffect(() => {
    if (!firstMembers.length) return;
    let live = true;
    void packPeople(firstMembers).then((shown) => {
      if (live) setPeople((now) => new Map([...shown.people.map((person) => [person.id, shownOf(person)] as const), ...now]));
    });
    return () => { live = false; };
  }, [firstMembers]);

  const urls = useRef<string[]>([]);
  useEffect(() => () => { for (const url of urls.current) URL.revokeObjectURL(url); }, []);
  const choose = (kind: "avatar" | "banner", file: File | undefined) => {
    if (!file) return;
    if (!PICTURE_TYPES.split(",").includes(file.type)) return setProblem(t`Use a JPEG, PNG or WebP picture.`);
    if (file.size > MAX_PICTURE_BYTES) return setProblem(t`Pictures can be up to 10 MB.`);
    const url = URL.createObjectURL(file);
    urls.current.push(url);
    setProblem("");
    setPictures((now) => ({ ...now, [kind]: { file, url } }));
  };
  const dropPicture = (kind: "avatar" | "banner") => setPictures((now) => ({ ...now, [kind]: undefined }));
  const clear = (kind: "avatar" | "banner") => {
    dropPicture(kind);
    set({ [kind]: null });
  };

  const typedWho = useTyped(who);
  const found = useLoaded(typedWho.length >= 2 ? typedWho : null, (signal) => searchPeople(typedWho, signal));
  const typedFeed = useTyped(feedQuery);
  const foundFeeds = useLoaded(typedFeed.length >= 2 ? typedFeed : null, (signal) => searchFeeds(typedFeed, null, signal));
  // Whoever makes the pack is in it.
  const full = draft.members.length >= PACK_MEMBERS_MAX - 1;

  const addPerson = (person: ExplorePerson) => {
    setPeople((now) => new Map(now).set(person.id, { name: person.name || person.handle || person.id, handle: person.handle, avatarUrl: person.avatarUrl }));
    setDraft((now) => (now.members.includes(person.id) ? now : { ...now, members: [...now.members, person.id] }));
  };
  const addFeed = (feed: CustomFeed) => {
    setFeedNames((now) => new Map(now).set(feed.uri, feed.name));
    setDraft((now) => (now.feeds.includes(feed.uri) || now.feeds.length >= PACK_FEEDS_MAX ? now : { ...now, feeds: [...now.feeds, feed.uri] }));
  };

  const nameLength = length(draft.name.trim());
  const descriptionLength = length(draft.description.trim());
  const ready = nameLength > 0 && nameLength <= PACK_NAME_MAX && descriptionLength <= PACK_DESCRIPTION_MAX;

  const fail = (text: string) => {
    setProblem(text);
    top.current?.scrollIntoView({ block: "center" });
  };
  const save = async () => {
    if (busy || !ready) return;
    if (!isTopic(draft.topic)) return fail(t`Write the topic as one hashtag: letters, digits and _ only.`);
    setBusy(true);
    setProblem("");
    try {
      let next = draft;
      for (const kind of ["avatar", "banner"] as const) {
        const picture = pictures[kind];
        if (!picture) continue;
        next = { ...next, [kind]: await uploadPackPicture(picture.file) };
        // In the Pod now: a second try doesn't upload it again.
        setDraft(next);
        dropPicture(kind);
      }
      const result = await saveStarterPack(saved, next);
      setSaved(result.pack);
      if (result.incomplete) return fail(t`The pack is saved, but not everyone could be added or taken out. Save again to finish.`);
      if (!result.refused.length) return onSaved(result.pack);
      setDraft(draftOf(result.pack));
      setRefused(result.refused.map(({ actorUri, reason }) => `${people.get(actorUri)?.name ?? actorUri}: ${refusal(reason)}`));
      top.current?.scrollIntoView({ block: "center" });
    } catch (error) {
      fail(error instanceof MemoryApiRequestError || error instanceof Error ? error.message : t`Something went wrong.`);
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!saved?.id) return;
    setBusy(true);
    try {
      await deleteStarterPack(saved.id);
      onDeleted();
    } catch (error) {
      setAsking(null);
      setBusy(false);
      fail(error instanceof Error ? error.message : t`Something went wrong.`);
    }
  };
  // What was saved here, if only in part, is what the pack's screen goes on with.
  const exit = () => (saved && saved !== pack ? onSaved(saved) : onClose());
  const leave = () => {
    if (changed) setAsking("leave");
    else exit();
  };

  const banner = pictures.banner?.url ?? draft.banner;
  const avatar = pictures.avatar?.url ?? draft.avatar;
  return (
    <Screen>
      <div ref={top} className="flex items-center gap-2 pb-3">
        <button type="button" onClick={leave} disabled={busy} className="min-h-11 text-[15px] text-accent disabled:opacity-50">{refused && !changed ? t`Done` : t`Cancel`}</button>
        <h1 className="min-w-0 flex-1 text-center font-serif text-[20px] font-semibold">{saved ? t`Edit starter pack` : t`New starter pack`}</h1>
        <button type="button" onClick={() => void save()} disabled={busy || !ready || !changed} className="min-h-11 text-[15px] font-semibold text-accent disabled:opacity-50">{busy ? t`Saving…` : saved ? t`Save` : t`Create`}</button>
      </div>
      {problem && <p role="alert" className="mb-3 rounded-xl border border-rule bg-surface px-3.5 py-3 text-[13px] text-danger">{problem}</p>}
      {refused && refused.length > 0 && (
        <div role="alert" className="mb-3 rounded-xl border border-rule bg-surface px-3.5 py-3 text-[13px]">
          <p className="font-semibold">{plural(refused.length, { one: "Saved, but # person wasn’t added", other: "Saved, but # people weren’t added" })}</p>
          <ul className="mt-1 text-ink2">{refused.map((line) => <li key={line}>{line}</li>)}</ul>
        </div>
      )}
      {asking && (
        <div role="alertdialog" aria-label={asking === "delete" ? t`Delete this pack?` : t`Leave without saving?`} className="mb-3 rounded-xl border border-rule bg-surface px-3.5 py-3">
          <p className="text-[14px] font-semibold">{asking === "delete" ? t`Delete this pack?` : t`Leave without saving?`}</p>
          {asking === "delete" && <p className="mt-1 text-[13px] text-ink2"><Trans>It goes away here, on the fediverse and on Bluesky. This can’t be undone.</Trans></p>}
          <div className="mt-3 flex gap-2">
            <button type="button" disabled={busy} onClick={() => setAsking(null)} className="min-h-10 flex-1 rounded-full border border-rule text-[13px] font-semibold">{asking === "delete" ? t`Keep it` : t`Keep editing`}</button>
            <button type="button" disabled={busy} onClick={() => (asking === "delete" ? void remove() : exit())} className="min-h-10 flex-1 rounded-full bg-danger text-[13px] font-semibold text-white disabled:opacity-60">{asking === "delete" ? (busy ? t`Deleting…` : t`Delete`) : t`Leave`}</button>
          </div>
        </div>
      )}

      {/* Nothing changes while a save is on its way: what is typed meanwhile would be lost. */}
      <fieldset disabled={busy} className="contents">
      <div className="relative mb-10">
        <label className="relative block aspect-[3/1] w-full cursor-pointer overflow-hidden rounded-[14px] border border-rule bg-chip">
          {banner && <img src={banner} alt="" className="absolute inset-0 h-full w-full object-cover" />}
          <span className="absolute right-2.5 top-2.5 grid h-8 w-8 place-items-center rounded-full bg-black/55 text-white"><Icon name="camera" size={16} /></span>
          <input type="file" accept={PICTURE_TYPES} disabled={busy} aria-label={t`Choose a banner`} className="absolute inset-0 cursor-pointer opacity-0" onChange={(event) => { choose("banner", event.target.files?.[0]); event.target.value = ""; }} />
        </label>
        <label className="absolute -bottom-7 left-3 grid h-[72px] w-[72px] cursor-pointer place-items-center overflow-hidden rounded-[18px] border-[3px] border-bg bg-chip text-ink2">
          {avatar ? <img src={avatar} alt="" className="absolute inset-0 h-full w-full object-cover" /> : <Icon name="users-three" size={26} />}
          <span className="absolute inset-0 grid place-items-center bg-black/35 text-white"><Icon name="camera" size={18} /></span>
          <input type="file" accept={PICTURE_TYPES} disabled={busy} aria-label={t`Choose a picture`} className="absolute inset-0 cursor-pointer opacity-0" onChange={(event) => { choose("avatar", event.target.files?.[0]); event.target.value = ""; }} />
        </label>
        <div className="absolute -bottom-8 right-0 flex gap-3 text-[12px] font-semibold text-accent">
          {avatar && <button type="button" disabled={busy} onClick={() => clear("avatar")}><Trans>Remove picture</Trans></button>}
          {banner && <button type="button" disabled={busy} onClick={() => clear("banner")}><Trans>Remove banner</Trans></button>}
        </div>
      </div>

      <label className="block text-[12px] font-semibold"><Trans>Name</Trans><span className={`float-right font-normal ${nameLength > PACK_NAME_MAX ? "text-danger" : "text-ink2"}`}>{nameLength}/{PACK_NAME_MAX}</span>
        <input value={draft.name} onChange={(event) => set({ name: event.target.value })} className={`${FIELD} h-11`} />
      </label>
      <label className="mt-3 block text-[12px] font-semibold"><Trans>Description</Trans><span className={`float-right font-normal ${descriptionLength > PACK_DESCRIPTION_MAX ? "text-danger" : "text-ink2"}`}>{descriptionLength}/{PACK_DESCRIPTION_MAX}</span>
        <textarea value={draft.description} onChange={(event) => set({ description: event.target.value })} rows={3} className={`${FIELD} resize-none py-2.5 leading-relaxed`} />
      </label>

      <h2 className={HEADING}><Trans>People</Trans> · {draft.members.length}</h2>
      <SearchField value={who} onChange={setWho} label={t`Add people by name or handle`} />
      {typedWho.length >= 2 && (
        <div className={`mt-2 ${BOX}`}>
          {found.error ? <p role="status" className="px-3.5 py-4 text-[13px] text-ink2">{found.error}</p>
            : !found.value ? <p role="status" className="px-3.5 py-4 text-[13px] text-ink2"><Trans>Finding people…</Trans></p>
            : !found.value.people.length ? <p role="status" className="px-3.5 py-4 text-[13px] text-ink2"><Trans>Nobody by that name was found.</Trans></p>
            : found.value.people.slice(0, 8).map((person) => {
              const added = draft.members.includes(person.id);
              return <PersonLine key={person.id} person={{ name: person.name || person.handle || person.id, handle: person.handle, avatarUrl: person.avatarUrl }}><button type="button" disabled={added || full || busy} onClick={() => addPerson(person)} className={ADD}>{added ? t`Added` : t`Add`}</button></PersonLine>;
            })}
        </div>
      )}
      {full && <p className="mt-2 text-[12.5px] text-ink2"><Trans>A pack holds up to {PACK_MEMBERS_MAX} people, you included.</Trans></p>}
      {draft.members.length > 0 && (
        <div className={`mt-3 ${BOX}`}>
          {draft.members.map((id) => {
            const person = people.get(id) ?? { name: id, handle: null, avatarUrl: null };
            return (
              <PersonLine key={id} person={person} detail={states.get(id) === "pending" ? t`Asked, no answer yet` : null}>
                <button type="button" disabled={busy} aria-label={t`Remove ${person.name}`} onClick={() => set({ members: draft.members.filter((member) => member !== id) })} className={REMOVE}><Icon name="x" size={16} /></button>
              </PersonLine>
            );
          })}
        </div>
      )}
      <p className="mt-2 text-[12.5px] leading-[1.45] text-ink2">
        <Trans>People on the fediverse can be asked first. On Bluesky, only people with a Bluesky account show in the pack; on the fediverse, only people with a fediverse account.</Trans>
        {saidNo > 0 && ` ${plural(saidNo, { one: "# person left this pack or said no to it.", other: "# people left this pack or said no to it." })}`}
      </p>

      <h2 className={HEADING}><Trans>Feeds</Trans> · {draft.feeds.length}/{PACK_FEEDS_MAX}</h2>
      {draft.feeds.length < PACK_FEEDS_MAX && <SearchField value={feedQuery} onChange={setFeedQuery} label={t`Add a feed`} />}
      {typedFeed.length >= 2 && draft.feeds.length < PACK_FEEDS_MAX && (
        <div className={`mt-2 ${BOX}`}>
          {foundFeeds.error ? <p role="status" className="px-3.5 py-4 text-[13px] text-ink2">{foundFeeds.error}</p>
            : !foundFeeds.value ? <p role="status" className="px-3.5 py-4 text-[13px] text-ink2"><Trans>Finding feeds…</Trans></p>
            : !foundFeeds.value.feeds.length ? <p role="status" className="px-3.5 py-4 text-[13px] text-ink2"><Trans>No feed by that name was found.</Trans></p>
            : foundFeeds.value.feeds.slice(0, 6).map((feed) => {
              const added = draft.feeds.includes(feed.uri);
              return <PersonLine key={feed.uri} person={{ name: feed.name, handle: feed.creator.handle, avatarUrl: feed.avatarUrl }}><button type="button" disabled={added || busy} onClick={() => addFeed(feed)} className={ADD}>{added ? t`Added` : t`Add`}</button></PersonLine>;
            })}
        </div>
      )}
      {draft.feeds.length > 0 && (
        <div className={`mt-3 ${BOX}`}>
          {draft.feeds.map((uri) => (
            <div key={uri} className="flex min-h-[58px] items-center gap-3 border-b border-hair px-3.5 py-2 last:border-0">
              <PackFeed uri={uri} fallback={feedNames.get(uri) ?? feedLabel(uri)} />
              <button type="button" disabled={busy} aria-label={t`Remove ${feedNames.get(uri) ?? feedLabel(uri)}`} onClick={() => set({ feeds: draft.feeds.filter((feed) => feed !== uri) })} className={REMOVE}><Icon name="x" size={16} /></button>
            </div>
          ))}
        </div>
      )}
      <p className="mt-2 text-[12.5px] text-ink2"><Trans>Feeds show in Paper and on Bluesky. Mastodon has no place for them.</Trans></p>

      <h2 className={HEADING}><Trans>About the pack</Trans></h2>
      <label className="block text-[12px] font-semibold"><Trans>Topic, as a hashtag</Trans><input value={draft.topic} maxLength={100} onChange={(event) => set({ topic: event.target.value.trim().replace(/^#/, "") })} placeholder="photography" autoCapitalize="none" className={`${FIELD} h-11`} /></label>
      <label className="mb-4 mt-3 block text-[12px] font-semibold"><Trans>Language</Trans>
        <select value={draft.language} onChange={(event) => set({ language: event.target.value })} className={`${FIELD} h-11`}>
          <option value="">{t`Not set`}</option>
          {postLanguages(draft.language || null).map(({ tag, name }) => <option key={tag} value={tag}>{name}</option>)}
        </select>
      </label>
      <div className={BOX}>
        <Switch title={t`Public`} hint={t`Anyone can find it on the fediverse and on Bluesky. Off, it stays in Paper and is taken down from both.`} on={draft.discoverable} onChange={(discoverable) => set({ discoverable })} />
        <Switch title={t`Sensitive`} hint={t`The people in it often post things some don’t want to see.`} on={draft.sensitive} onChange={(sensitive) => set({ sensitive })} />
      </div>
      {saved?.id && <button type="button" disabled={busy} onClick={() => { setAsking("delete"); top.current?.scrollIntoView({ block: "center" }); }} className="mt-6 min-h-11 w-full rounded-full border border-rule text-[14px] font-semibold text-danger disabled:opacity-60"><Trans>Delete starter pack</Trans></button>}
      </fieldset>
    </Screen>
  );
}
