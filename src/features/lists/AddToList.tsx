import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useState } from "react";
import Icon from "../../components/ui/Icon";
import { changeListPeople, listsWith, type OwnList } from "../../lib/api/lists";
import type { Author } from "../../lib/api/types";
import { memberCount } from "../../lib/i18n/counts";
import { toast } from "../../lib/toast";
import { useLoaded } from "../../lib/useKept";
import { Note } from "../feeds/FeedParts";
import Sheet, { SHEET_BUTTON } from "../feeds/Sheet";
import { ListPicture, ListSheet } from "./ListParts";
import { whyNot } from "./listHelpers";

const ROW = "flex min-h-[64px] w-full items-center gap-3 border-t border-rule py-2 text-left text-[15px] font-semibold disabled:opacity-60";

/** Puts a person on lists the account made, or takes them off. */
export default function AddToList({ person, onClose }: { person: Pick<Author, "id" | "handle" | "name">; onClose: () => void }) {
  const id = person.id ?? "";
  const { value, error, retry } = useLoaded(id ? `lists with ${id}` : null, (signal) => listsWith(id, signal));
  /** Lists as they are after a change made here, and whether the person is on them. */
  const [changed, setChanged] = useState<ReadonlyMap<string, OwnList>>(new Map());
  const [saving, setSaving] = useState<string | null>(null);
  const [failed, setFailed] = useState("");
  const [making, setMaking] = useState(false);
  const lists = value?.map((list) => changed.get(list.id) ?? list);
  const handle = person.handle?.replace(/^@/, "") ?? "";
  const member = { id, handle: handle && !/^(did:|https?:)/.test(handle) ? handle : null };

  const put = async (list: OwnList, on: boolean) => {
    if (saving) return;
    setFailed("");
    setSaving(list.id);
    try {
      const after = await changeListPeople(list.id, on ? { add: [member] } : { remove: [member] });
      setChanged((before) => new Map(before).set(list.id, { ...after, hasMember: on }));
    } catch (problem) {
      setFailed(whyNot(problem));
    } finally {
      setSaving(null);
    }
  };
  if (!id) return null;
  if (making) return <ListSheet list={null} onClose={() => setMaking(false)} onDone={async (list) => {
    try {
      await changeListPeople(list.id, { add: [member] });
      toast(t`${person.name} is on ${list.name}`);
    } catch {
      toast(t`${list.name} is made, but ${person.name} couldn’t be added. Try again from the menu.`);
    }
    onClose();
  }}/>;
  return (
    <Sheet title={t`Add to a list`} detail={person.name} busy={saving !== null} onClose={onClose} foot={<button type="button" disabled={saving !== null} onClick={onClose} className={SHEET_BUTTON}><Trans>Done</Trans></button>}>
      {error ? <Note onRetry={retry}>{error}</Note> : !lists ? <p role="status" className="py-3 text-[15px] text-ink2"><Trans>Loading…</Trans></p> : lists.map((list) => (
        <button key={list.id} type="button" aria-pressed={list.hasMember} disabled={saving !== null} onClick={() => void put(list, !list.hasMember)} className={ROW}>
          <ListPicture people={list.people} className="h-11 w-11 shrink-0 rounded-xl" iconSize={18}/>
          <span className="min-w-0 flex-1">
            <span className="block truncate">{list.name}</span>
            <span className="flex flex-wrap items-center gap-x-2.5 whitespace-nowrap text-[13px] font-normal text-ink2">{saving === list.id ? t`Saving…` : <><span className="inline-flex items-center gap-1"><Icon name={list.isPublic ? "globe-simple" : "lock-key"} size={13}/>{list.isPublic ? t`Everyone` : t`Only you`}</span><span>{memberCount(list.memberCount)}</span></>}</span>
          </span>
          <span aria-hidden="true" className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${list.hasMember ? "bg-ink text-bg" : "border border-rule text-ink2"}`}><Icon name={list.hasMember ? "check" : "plus"} size={15}/></span>
        </button>
      ))}
      {lists && <button type="button" disabled={saving !== null} onClick={() => setMaking(true)} className={ROW}>
        <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-chip"><Icon name="plus" size={18}/></span>
        <Trans>New list</Trans>
      </button>}
      <p role="alert" className="text-[14px] leading-[1.45] text-danger empty:hidden">{failed}</p>
    </Sheet>
  );
}
