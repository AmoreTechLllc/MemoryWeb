import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import Avatar from "../../components/ui/Avatar";
import Icon from "../../components/ui/Icon";
import { ReachOptions } from "../../components/BlockReachChoice";
import type { BlockReach } from "../../lib/blockReach";
import { readListDetail, usePodModerationLists, type ListDetail, type ListUse } from "../../lib/api/moderationLists";
import { accountCount } from "../../lib/i18n/counts";

// Settings > Moderation > Moderation lists when signed in, kept on the account's Pod. Laid out as the Paper design
// has it (design/paper, the "lists" and "listEdit" pages): lists in use with a switch each, then "Your lists" and
// "New list"; the editor has name, description, Mute or Block, and the people on the list.

const LIST_REACH: Record<BlockReach, string> = {
  everywhere: t`Works in other apps too. On Bluesky, anyone can see that you block this list.`,
  private: t`Kept in your Pod and works in Paper only. In other apps, people on it can still see and reply to your public posts.`,
};

type Lists = ReturnType<typeof usePodModerationLists>;

const sectionTitle = "px-5 pb-[9px] font-mono text-[11px] uppercase tracking-[0.054em] text-ink2";
const field = "mt-2 h-11 w-full rounded-xl border border-rule bg-bg px-3 text-[14px] outline-none";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="mt-[18px]">{title && <h2 className={sectionTitle}>{title}</h2>}<div className="border-y border-rule bg-surface">{children}</div></section>;
}

function Switch({ on, label, disabled, onFlip }: { on: boolean; label: string; disabled?: boolean; onFlip: () => void }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={onFlip} className={`flex h-[26px] w-11 shrink-0 items-center rounded-full p-[3px] disabled:opacity-60 ${on ? "justify-end bg-accent" : "justify-start bg-rule"}`}><span className="h-5 w-5 rounded-full bg-white shadow-sm"/></button>;
}

function UseChoice({ value, onChange }: { value: ListUse; onChange: (use: ListUse) => void }) {
  return <div className="mt-2 flex gap-1 rounded-xl bg-chip p-1">{(["mute", "block"] as const).map((use) => <button key={use} type="button" aria-pressed={value === use} onClick={() => onChange(use)} className={`flex-1 rounded-lg px-2 py-2 text-[12px] font-medium ${value === use ? "bg-surface text-ink shadow-sm" : "text-ink2"}`}>{use === "mute" ? t`Mute` : t`Block`}</button>)}</div>;
}

function ErrorLine({ lists }: { lists: Lists }) {
  if (!lists.error && lists.status !== "error") return null;
  return <div role="alert" className="px-5 pt-3 text-[12px] text-ink2">{lists.error ?? t`Your Pod didn't answer, so these lists may be out of date.`}<button type="button" disabled={lists.busy && lists.status !== "error"} onClick={() => { void lists.reload(); }} className="ml-2 font-semibold text-accent disabled:opacity-60"><Trans>Try again</Trans></button></div>;
}

export function PodModerationListsOverview({ lists, onOpen }: { lists: Lists; onOpen: (id: string) => void }) {
  const [link, setLink] = useState("");
  const [linkUse, setLinkUse] = useState<ListUse>("mute");
  const [linkReach, setLinkReach] = useState<BlockReach>("everywhere");
  if (lists.status === "loading" && lists.mine.length === 0 && lists.subscriptions.length === 0) return <p className="px-5 py-4 text-[12.5px] text-ink2"><Trans>Reading your Pod…</Trans></p>;
  const addLink = async () => {
    if (!link.trim()) return;
    if (await lists.addByLink(link, linkUse, linkReach === "private")) {
      setLink("");
      setLinkReach("everywhere");
    }
  };
  return <>
    <div className="px-5 pb-3 pt-[15px] text-[12.5px] leading-[1.5] text-ink2"><Trans>Lists are kept by other people or by you. Subscribing applies the list’s mute or block to every account on it.</Trans></div>
    {lists.subscriptions.length > 0 && <div className="border-y border-rule bg-surface">{lists.subscriptions.map((row) => <div key={`${row.as}:${row.list}`} className="flex items-center gap-4 border-t border-hair px-5 py-3.5 first:border-t-0">
      <div className="min-w-0 flex-1"><div className="truncate text-[14.5px] font-medium">{row.name}</div><div className="mt-0.75 truncate font-mono text-[11px] text-ink2">{row.as === "block" ? (row.private ? t`Private block list` : t`Block list`) : t`Mute list`} · {row.protocol === "atproto-list" ? "Bluesky" : t`Fediverse`}</div></div>
      <Switch on={row.on} label={row.name} disabled={lists.busy} onFlip={() => { void lists.toggle(row); }}/>
    </div>)}</div>}
    <Section title={t`Use someone's list`}>
      <div className="px-5 py-3.5">
        <label className="block text-[13px] font-semibold"><Trans>List link</Trans><input value={link} onChange={(event) => setLink(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") void addLink(); }} placeholder={t`A Bluesky list link or a fediverse list address`} className={field}/></label>
        <UseChoice value={linkUse} onChange={setLinkUse}/>
        {linkUse === "block" && <ReachOptions value={linkReach} onChange={setLinkReach} texts={LIST_REACH} disabled={lists.busy}/>}
        <button type="button" disabled={lists.busy || !link.trim()} onClick={() => { void addLink(); }} className="mt-3 w-full rounded-full border border-accent bg-accent px-4 py-2.5 text-[13px] font-semibold text-white disabled:opacity-50">{linkUse === "block" ? t`Block this list` : t`Mute this list`}</button>
      </div>
    </Section>
    <Section title={t`Your lists`}>
      {lists.mine.map((list) => {
        const use = lists.useOf(list.uri);
        return <button key={list.id} type="button" disabled={lists.busy} onClick={() => onOpen(list.id)} className="flex w-full items-center gap-3 border-t border-hair px-5 py-3.5 text-left first:border-t-0 disabled:opacity-60">
          <span className="min-w-0 flex-1"><span className="block truncate text-[14.5px] font-medium">{list.name}</span><span className="mt-0.75 block truncate font-mono text-[11px] text-ink2">{accountCount(list.memberCount)} · {use === "block" ? (lists.isPrivate(list.uri) ? t`Blocked privately` : t`Blocked`) : use === "mute" ? t`Muted` : t`Not applied`}</span></span>
          <Icon name="caret-right" size={16}/>
        </button>;
      })}
      <button type="button" disabled={lists.busy} onClick={() => onOpen("new")} className="flex min-h-[52px] w-full items-center gap-3 border-t border-hair px-5 py-2.5 text-left text-[15px] font-semibold text-accent first:border-t-0 disabled:opacity-60"><Trans>New list</Trans></button>
    </Section>
    <ErrorLine lists={lists}/>
  </>;
}

export function PodModerationListEditor({ lists, id, onDone }: { lists: Lists; id: string; onDone: () => void }) {
  const isNew = id === "new";
  const [existing, setExisting] = useState<ListDetail | null>(null);
  const [loading, setLoading] = useState(!isNew);
  const [loadFailed, setLoadFailed] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [use, setUse] = useState<ListUse>("mute");
  const [reach, setReach] = useState<BlockReach>("everywhere");
  const [members, setMembers] = useState<string[]>([]);
  const [add, setAdd] = useState("");

  useEffect(() => {
    if (isNew) return;
    let live = true;
    void readListDetail(id).then(
      (detail) => {
        if (!live) return;
        setLoading(false);
        if (!detail) { setLoadFailed(true); return; }
        setExisting(detail);
        setName(detail.name);
        setDescription(detail.description);
        setMembers(detail.members.map((member) => member.id));
        setUse(lists.useOf(detail.uri) ?? "mute");
        setReach(lists.isPrivate(detail.uri) ? "private" : "everywhere");
      },
      () => { if (live) { setLoading(false); setLoadFailed(true); } },
    );
    return () => { live = false; };
    // The list is read once when the editor opens; how it's used is taken from that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, isNew]);

  if (loading) return <p className="px-5 py-4 text-[12.5px] text-ink2"><Trans>Reading the list from your Pod…</Trans></p>;
  if (loadFailed) return <div className="px-5 py-4 text-[12.5px] text-ink2"><Trans>Your Pod didn't send this list.</Trans><button type="button" onClick={onDone} className="ml-2 font-semibold text-accent"><Trans>Back to lists</Trans></button></div>;

  const shownMember = (value: string) => existing?.members.find((member) => member.id === value) ?? null;
  const addMember = () => {
    const value = add.trim();
    if (!value) return;
    const normal = value.startsWith("did:") || value.startsWith("https://") || value.startsWith("@") ? value : `@${value}`;
    if (!members.some((item) => item.toLowerCase() === normal.toLowerCase())) setMembers([...members, normal]);
    setAdd("");
  };
  const saveList = async () => {
    if (!name.trim()) return;
    // A list made here before a later step failed becomes the list being edited, so Save finishes it.
    let made: ListDetail | null = existing;
    if (await lists.save({ name, description, use, members, private: use === "block" && reach === "private" }, existing, (list) => { made = list; setExisting(list); })) {
      onDone();
      return;
    }
    // Part of the save may have gone through: what the Pod has now is what the next Save compares against.
    const saved: ListDetail | null = made;
    if (saved) {
      const fresh = await readListDetail(saved.id).catch(() => null);
      if (fresh) setExisting(fresh);
    }
  };
  const deleteList = async () => {
    if (!existing) return;
    if (await lists.remove(existing)) onDone();
  };

  return <>
    <p className="px-5 pb-3 pt-[15px] text-[12.5px] leading-[1.5] text-ink2"><Trans>Lists you make are public records. Anyone can subscribe to apply the same mute or block.</Trans></p>
    <Section title={t`List`}>
      <div className="px-5 py-3.5">
        <label className="block text-[13px] font-semibold"><Trans>Name</Trans><input value={name} maxLength={64} onChange={(event) => setName(event.target.value)} placeholder={t`Harbour spam`} className={field}/></label>
        <label className="mt-3 block text-[13px] font-semibold"><Trans>Description</Trans><input value={description} maxLength={300} onChange={(event) => setDescription(event.target.value)} placeholder={t`What this list is for`} className={field}/></label>
        <div className="mt-4 text-[13px] font-semibold"><Trans>Applies</Trans></div>
        <p className="mt-0.5 text-[11.5px] text-ink2">{use === "block" ? reach === "private" ? t`People on the list can’t see or reply to your posts in Paper.` : t`People on the list can’t see or reply to your posts.` : t`Their posts and replies are hidden from you. They aren’t told.`}</p>
        <UseChoice value={use} onChange={setUse}/>
        {use === "block" && <><ReachOptions value={reach} onChange={setReach} texts={LIST_REACH} disabled={lists.busy}/><p className="mt-2 text-[11.5px] leading-[1.45] text-ink2"><Trans>The list itself stays public either way.</Trans></p></>}
      </div>
    </Section>
    <Section title={t`People · ${members.length}`}>
      {members.map((value) => {
        const member = shownMember(value);
        return <div key={value} className="flex items-center gap-3 border-t border-hair px-5 py-3 first:border-t-0">
          <Avatar name={member?.name ?? value} src={member?.avatar} size={34}/>
          <span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-medium">{member?.name ?? value}</span><span className="block truncate font-mono text-[11px] text-ink2">{member?.handle ?? value}</span></span>
          <button type="button" onClick={() => setMembers(members.filter((item) => item !== value))} className="h-8 shrink-0 rounded-full border border-rule px-3.5 text-[11.5px] font-semibold text-ink2"><Trans>Remove</Trans></button>
        </div>;
      })}
      <div className="flex items-center gap-2 border-t border-hair px-5 py-3 first:border-t-0">
        <input value={add} aria-label={t`Add someone`} onChange={(event) => setAdd(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") addMember(); }} placeholder="@handle" className="h-10 min-w-0 flex-1 rounded-xl border border-rule bg-bg px-3 text-[14px] outline-none"/>
        <button type="button" onClick={addMember} disabled={!add.trim()} className="h-10 shrink-0 rounded-full border border-accent bg-accent px-4 text-[12px] font-semibold text-white disabled:opacity-50"><Trans>Add</Trans></button>
      </div>
    </Section>
    <Section title="">
      <div className="px-5 py-3.5">
        <button type="button" disabled={lists.busy || !name.trim()} onClick={() => { void saveList(); }} className="w-full rounded-full border border-accent bg-accent px-4 py-2.5 text-[13px] font-semibold text-white disabled:opacity-50">{lists.busy ? t`Saving…` : existing ? t`Save changes` : t`Create this list`}</button>
        {existing && <><button type="button" disabled={lists.busy} onClick={() => { void deleteList(); }} className="mt-3 w-full rounded-full border border-rule px-4 py-2.5 text-[13px] font-semibold text-ink2 disabled:opacity-50"><Trans>Delete list</Trans></button><p className="mt-1.5 text-center text-[11px] text-ink2"><Trans>Subscribers stop getting it straight away.</Trans></p></>}
      </div>
    </Section>
    <ErrorLine lists={lists}/>
  </>;
}
