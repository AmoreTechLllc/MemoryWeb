import { t } from "@lingui/core/macro";
import { Plural, Trans } from "@lingui/react/macro";
import { useEffect, useState } from "react";
import Avatar from "../../components/ui/Avatar";
import Icon from "../../components/ui/Icon";
import Screen from "../../components/Screen";
import { searchPeople, type ExplorePerson } from "../../lib/api/explore";
import {
  addBlueskyMembers,
  answerBlueskyJoinRequest,
  blueskyGroupMembers,
  blueskyJoinPreview,
  blueskyJoinRequests,
  editBlueskyJoinLink,
  joinBlueskyGroup,
  leaveBlueskyConversation,
  makeBlueskyJoinLink,
  removeBlueskyMember,
  renameBlueskyGroup,
  setBlueskyJoinLinkOn,
  type BlueskyConversation,
  type BlueskyJoinPreview,
  type BlueskyJoinRequest,
  type BlueskyMember,
  type JoinRule,
} from "../../lib/api/blueskyChat";
import { MessageHeader } from "./SampleChat";

/**
 * A Bluesky group chat's details: its name, members, invite code and join requests. The owner manages them; anyone
 * can leave. Bluesky group chats aren't end-to-end encrypted, and the screen says so.
 */

const section = "mx-4 mt-4 overflow-hidden rounded-[14px] border border-rule bg-surface";
const rowCls = "flex min-h-[56px] items-center gap-3 border-b border-hair px-3.5 py-2.5 last:border-b-0";
const pill = "rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold disabled:opacity-50";

function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (task: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await task();
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : t`That didn't work. Try again.`);
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run };
}

export function BlueskyGroupInfo({ conversation, self, onBack, onLeft }: { conversation: BlueskyConversation; self: string; onBack: () => void; onLeft: () => void }) {
  const group = conversation.group!;
  const id = conversation.id;
  const [members, setMembers] = useState<BlueskyMember[]>(conversation.members);
  const [requests, setRequests] = useState<BlueskyJoinRequest[]>([]);
  const [name, setName] = useState(group.name);
  const [adding, setAdding] = useState(false);
  const [copied, setCopied] = useState(false);
  const { busy, error, run } = useAction();
  const owner = members.some(m => m.did === self && m.owner);
  const link = group.joinLink;

  useEffect(() => {
    let live = true;
    void blueskyGroupMembers(id).then(list => live && list.length && setMembers(list)).catch(() => undefined);
    return () => {
      live = false;
    };
  }, [id, group.memberCount]);

  useEffect(() => {
    if (!owner) return;
    let live = true;
    void blueskyJoinRequests(id).then(list => live && setRequests(list)).catch(() => undefined);
    return () => {
      live = false;
    };
  }, [id, owner, group.joinRequests]);

  if (adding)
    return (
      <AddPeople
        already={new Set(members.map(m => m.did))}
        room={Math.max(0, group.memberLimit - members.length)}
        onCancel={() => setAdding(false)}
        onAdd={dids => run(async () => {
          await addBlueskyMembers(id, dids);
          setMembers(await blueskyGroupMembers(id));
          setAdding(false);
        })}
      />
    );

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <Screen ownHeader>
      <MessageHeader title={t`Group info`} onBack={onBack} />
      <div className="mx-4 mt-3 flex items-start gap-2 rounded-[12px] bg-chip px-3 py-2.5 text-[12.5px] leading-[1.45] text-ink2"><Icon name="lock-key-open" size={14} className="mt-0.5 shrink-0" /><Trans>A Bluesky group chat isn't end-to-end encrypted. Bluesky's chat service can read and keeps its messages.</Trans></div>

      <section className={section}>
        <div className="px-3.5 py-3">
          <label className="block font-mono text-[10.5px] uppercase tracking-[0.06em] text-ink2" htmlFor="bsky-group-name"><Trans>Name</Trans></label>
          {owner ? (
            <form className="mt-1.5 flex items-center gap-2" onSubmit={e => { e.preventDefault(); void run(() => renameBlueskyGroup(id, name)); }}>
              <input id="bsky-group-name" value={name} onChange={e => setName(e.target.value)} maxLength={128} className="h-10 min-w-0 flex-1 rounded-xl bg-chip px-3 text-[16px] outline-none" />
              <button type="submit" disabled={busy || !name.trim() || name.trim() === group.name} className={`${pill} bg-ink text-bg`}><Trans>Save</Trans></button>
            </form>
          ) : (
            <p id="bsky-group-name" className="mt-1 font-serif text-[18px] font-semibold">{group.name}</p>
          )}
          <p className="mt-2 text-[12px] text-ink2"><Trans>{group.memberCount || members.length} of {group.memberLimit} people</Trans>{group.locked ? <> · <Trans>locked</Trans></> : ""}</p>
        </div>
      </section>

      <section className={section}>
        <div className="flex items-center justify-between px-3.5 pt-3"><h2 className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-ink2"><Trans>Members</Trans></h2>{owner && <button type="button" onClick={() => setAdding(true)} className="flex items-center gap-1 text-[12.5px] font-semibold text-accent"><Icon name="user-plus" size={14} /><Trans>Add people</Trans></button>}</div>
        {members.map(m => (
          <div key={m.did} className={rowCls}>
            <Avatar name={m.name} src={m.avatarUrl} size={36} />
            <span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-semibold">{m.name}{m.did === self ? ` ${t`(you)`}` : ""}</span><span className="block truncate font-mono text-[11px] text-ink2">{m.handle}{m.owner ? ` · ${t`owner`}` : ""}</span></span>
            {owner && m.did !== self && <button type="button" disabled={busy} onClick={() => void run(async () => { await removeBlueskyMember(id, m.did); setMembers(cur => cur.filter(x => x.did !== m.did)); })} className={`${pill} border border-rule`}><Trans>Remove</Trans></button>}
          </div>
        ))}
      </section>

      {owner && (
        <section className={section}>
          <h2 className="px-3.5 pt-3 font-mono text-[10.5px] uppercase tracking-[0.06em] text-ink2"><Trans>Invite code</Trans></h2>
          {link ? (
            <div className="px-3.5 pb-3 pt-2">
              <div className="flex items-center gap-2"><code className="min-w-0 flex-1 truncate rounded-lg bg-chip px-3 py-2 font-mono text-[13px]">{link.code}</code><button type="button" disabled={!link.enabled} onClick={() => void copy(link.code)} className={`${pill} bg-chip`}>{copied ? t`Copied` : t`Copy`}</button></div>
              <p className="mt-2 text-[12px] leading-[1.45] text-ink2">{link.enabled ? t`Share it with people you want in the group. In Paper they enter it under Join a group, on Chat's new message screen.` : t`The code is turned off, so nobody can join with it.`}</p>
              <JoinRuleChoice value={link.joinRule} requireApproval={link.requireApproval} disabled={busy} onChange={change => void run(() => editBlueskyJoinLink(id, change))} />
              <button type="button" disabled={busy} onClick={() => void run(() => setBlueskyJoinLinkOn(id, !link.enabled))} className={`${pill} mt-3 border border-rule`}>{link.enabled ? t`Turn off the code` : t`Turn the code back on`}</button>
            </div>
          ) : (
            <div className="px-3.5 pb-3 pt-2">
              <p className="text-[12.5px] leading-[1.45] text-ink2"><Trans>Make a code that lets people join without being added one by one.</Trans></p>
              <button type="button" disabled={busy} onClick={() => void run(() => makeBlueskyJoinLink(id, "followedByOwner", true))} className={`${pill} mt-2.5 bg-ink text-bg`}><Trans>Make an invite code</Trans></button>
              <p className="mt-2 text-[11.5px] text-ink2"><Trans>It starts with only people you follow, and you approve each one. You can change both after.</Trans></p>
            </div>
          )}
        </section>
      )}

      {owner && requests.length > 0 && (
        <section className={section}>
          <h2 className="px-3.5 pt-3 font-mono text-[10.5px] uppercase tracking-[0.06em] text-ink2"><Trans>Asking to join</Trans></h2>
          {requests.map(r => (
            <div key={r.member.did} className={rowCls}>
              <Avatar name={r.member.name} src={r.member.avatarUrl} size={36} />
              <span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-semibold">{r.member.name}</span><span className="block truncate font-mono text-[11px] text-ink2">{r.member.handle}</span></span>
              <button type="button" disabled={busy} onClick={() => void run(async () => { await answerBlueskyJoinRequest(id, r.member.did, true); setRequests(cur => cur.filter(x => x.member.did !== r.member.did)); setMembers(await blueskyGroupMembers(id)); })} className={`${pill} bg-ink text-bg`}><Trans>Approve</Trans></button>
              <button type="button" disabled={busy} onClick={() => void run(async () => { await answerBlueskyJoinRequest(id, r.member.did, false); setRequests(cur => cur.filter(x => x.member.did !== r.member.did)); })} className={`${pill} border border-rule`}><Trans>Decline</Trans></button>
            </div>
          ))}
        </section>
      )}

      {error && <p role="alert" className="mx-4 mt-3 text-[12.5px] text-danger">{error}</p>}
      <div className="mx-4 mb-10 mt-6"><button type="button" disabled={busy} onClick={() => void run(async () => { await leaveBlueskyConversation(id); onLeft(); })} className="min-h-[42px] w-full rounded-full border border-rule text-[13.5px] font-semibold text-danger disabled:opacity-50"><Trans>Leave group</Trans></button></div>
    </Screen>
  );
}

function JoinRuleChoice({ value, requireApproval, disabled, onChange }: { value: JoinRule; requireApproval: boolean; disabled: boolean; onChange: (change: { joinRule?: JoinRule; requireApproval?: boolean }) => void }) {
  const opt = (rule: JoinRule, label: string) => (
    <button type="button" disabled={disabled} aria-pressed={value === rule} onClick={() => value !== rule && onChange({ joinRule: rule })} className={`${pill} ${value === rule ? "bg-ink text-bg" : "bg-chip text-ink"}`}>{label}</button>
  );
  return (
    <div className="mt-3">
      <p className="text-[12px] font-semibold"><Trans>Who can join with it</Trans></p>
      <div className="mt-1.5 flex flex-wrap gap-2">{opt("followedByOwner", t`People you follow`)}{opt("anyone", t`Anyone`)}</div>
      <label className="mt-3 flex items-center justify-between gap-3 text-[13px]"><span><Trans>Approve each person first</Trans></span><input type="checkbox" disabled={disabled} checked={requireApproval} onChange={e => onChange({ requireApproval: e.target.checked })} className="h-5 w-5 accent-[var(--accent)]" /></label>
    </div>
  );
}

const bskyOnly = (p: ExplorePerson) => !p.actorUri && !!p.did;

function AddPeople({ already, room, onCancel, onAdd }: { already: Set<string>; room: number; onCancel: () => void; onAdd: (dids: string[]) => void }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<ExplorePerson[]>([]);
  const [picked, setPicked] = useState<ExplorePerson[]>([]);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return;
    const controller = new AbortController();
    const t = setTimeout(() => {
      searchPeople(term, controller.signal)
        .then(r => setResults(r.people.filter(p => bskyOnly(p) && !already.has(p.did!))))
        .catch(() => undefined);
    }, 250);
    return () => {
      clearTimeout(t);
      controller.abort();
    };
  }, [q, already]);

  const toggle = (p: ExplorePerson) => setPicked(cur => (cur.some(x => x.id === p.id) ? cur.filter(x => x.id !== p.id) : cur.length < room ? [...cur, p] : cur));

  return (
    <Screen ownHeader>
      <MessageHeader title={t`Add people`} onBack={onCancel} />
      <p className="px-5 pt-3 text-[12.5px] leading-[1.45] text-ink2"><Trans>Only people on Bluesky can be in a Bluesky group. People on the fediverse get encrypted Chat instead.</Trans> <Plural value={room} one="# place is left." other="# places are left."/></p>
      <div className="px-4 pb-3 pt-3"><label className="flex h-10 items-center gap-2 rounded-xl bg-chip px-2.5 text-ink2"><Icon name="magnifying-glass" size={17} /><input value={q} onChange={e => setQ(e.target.value)} placeholder={t`Search people on Bluesky`} className="min-w-0 flex-1 bg-transparent text-[16px] text-ink outline-none placeholder:text-ink2" /></label></div>
      {picked.length > 0 && <div className="flex items-center gap-2 px-4 pb-3"><span className="text-[12.5px] text-ink2"><Trans>{picked.length} picked</Trans></span><button type="button" onClick={() => onAdd(picked.map(p => p.did!))} className="ml-auto rounded-full bg-accent px-4 py-2 text-[12.5px] font-semibold text-white"><Trans>Add to group</Trans></button></div>}
      <div className="bg-surface">
        {q.trim().length >= 2 && results.map(p => {
          const on = picked.some(x => x.id === p.id);
          return (
            <button type="button" key={p.id} aria-pressed={on} onClick={() => toggle(p)} className="flex w-full items-center gap-3 border-b border-hair px-5 py-3 text-left">
              <Avatar name={p.name ?? p.handle ?? ""} src={p.avatarUrl ?? undefined} size={42} />
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{p.name ?? p.handle}</span>{p.handle && <span className="block truncate font-mono text-[11px] text-ink2">{p.handle}</span>}</span>
              <Icon name={on ? "check-circle" : "circle"} filled={on} size={18} className={on ? "text-accent" : "text-ink2"} />
            </button>
          );
        })}
        {q.trim().length >= 2 && !results.length && <p className="px-5 py-8 text-center text-sm text-ink2"><Trans>No people on Bluesky found.</Trans></p>}
      </div>
    </Screen>
  );
}

/** Joining a Bluesky group with an invite code: what the group is, then Join or Ask to join. */
export function JoinWithCode({ onCancel, onJoined }: { onCancel: () => void; onJoined: (convoId: string | null) => void }) {
  const [code, setCode] = useState("");
  const [preview, setPreview] = useState<BlueskyJoinPreview | null>(null);
  const [asked, setAsked] = useState(false);
  const { busy, error, run } = useAction();
  const clean = code.trim().replace(/^.*\//, "");

  return (
    <Screen ownHeader>
      <MessageHeader title={t`Join a group`} onBack={onCancel} />
      <form className="flex items-center gap-2 px-4 pt-4" onSubmit={e => { e.preventDefault(); void run(async () => setPreview(await blueskyJoinPreview(clean))); }}>
        <input value={code} onChange={e => { setCode(e.target.value); setPreview(null); setAsked(false); }} placeholder={t`Invite code`} maxLength={200} autoCapitalize="off" autoCorrect="off" spellCheck={false} className="h-10 min-w-0 flex-1 rounded-xl bg-chip px-3 font-mono text-[15px] outline-none" />
        <button type="submit" disabled={busy || clean.length < 3} className={`${pill} bg-ink text-bg`}><Trans>Look up</Trans></button>
      </form>
      {preview && preview.status !== "ok" && <p className="mx-4 mt-4 text-[13px] text-ink2">{preview.status === "off" ? t`This invite code is turned off.` : t`This invite code doesn't work.`}</p>}
      {preview?.status === "ok" && (
        <section className={section}>
          <div className="px-3.5 py-3.5">
            <p className="font-serif text-[19px] font-semibold">{preview.name}</p>
            <p className="mt-1 text-[12.5px] text-ink2"><Trans>{preview.memberCount} of {preview.memberLimit} people</Trans>{preview.owner ? t` · started by ${preview.owner.name}` : ""}</p>
            <p className="mt-2 text-[12px] leading-[1.45] text-ink2"><Trans>A Bluesky group chat isn't end-to-end encrypted.</Trans>{preview.requireApproval ? t` Its owner approves each person who asks to join.` : ""}{preview.joinRule === "followedByOwner" ? t` It only takes people its owner follows.` : ""}</p>
            {preview.member ? (
              <button type="button" onClick={() => onJoined(preview.convoId || null)} className={`${pill} mt-3 bg-ink text-bg`}><Trans>Open the group</Trans></button>
            ) : preview.requested || asked ? (
              <p className="mt-3 text-[13px] font-semibold"><Trans>You've asked to join. The owner will decide.</Trans></p>
            ) : (
              <button type="button" disabled={busy} onClick={() => void run(async () => { const r = await joinBlueskyGroup(preview.code); if (r.joined) onJoined(r.convoId); else setAsked(true); })} className={`${pill} mt-3 bg-ink text-bg`}>{preview.requireApproval ? t`Ask to join` : t`Join`}</button>
            )}
          </div>
        </section>
      )}
      {error && <p role="alert" className="mx-4 mt-3 text-[12.5px] text-danger">{error}</p>}
    </Screen>
  );
}
