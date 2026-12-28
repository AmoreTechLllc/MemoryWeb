import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import Icon from '../../components/ui/Icon'
import Avatar from '../../components/ui/Avatar'
import type { Mate, StoryKind } from '../../lib/api/types'

const kindIcon: Record<StoryKind, string> = {
  text: 'text_fields',
  image: 'image',
  gif: 'gif',
  video: 'play_arrow',
}

type StoryRingsProps = {
  mates: Mate[]
  seen: Set<string>
  onOpen: (index: number) => void
  /** Whose first ring, with a plus, makes a story; its own stories come first in `mates`. Left out, there is none. */
  me?: { name: string; avatar?: string }
  onNew?: () => void
}

/** What was seen: a person's stories up to the newest one, so a newer one is new again. */
export const seenKey = (mate: Mate) => `${mate.id} ${mate.frames.at(-1)?.at ?? ''}`

function OwnRing({ me, when, onOpen, onNew }: { me: { name: string; avatar?: string }; when?: string; onOpen?: () => void; onNew: () => void }) {
  return (
    <div className="relative flex w-[62px] flex-none flex-col items-center">
      <button type="button" onClick={onOpen ?? onNew} aria-label={onOpen ? t`Your story` : t`New story`} className="flex flex-col items-center">
        <span className={`grid h-[62px] w-[62px] place-items-center rounded-full border ${onOpen ? 'border-accent' : 'border-dashed border-rule'}`}>
          <Avatar name={me.name} src={me.avatar} size={54} />
        </span>
        <span className="mt-[7px] whitespace-nowrap text-[10.5px] font-medium text-ink2"><Trans>Your story</Trans></span>
        <span className="mt-0.5 font-mono text-[11px] tracking-[0.027em] text-ink2">{when ?? t`Add`}</span>
      </button>
      <button type="button" onClick={onNew} aria-label={t`New story`} tabIndex={onOpen ? 0 : -1} aria-hidden={!onOpen} className="absolute right-[-3px] top-[42px] grid h-[23px] w-[23px] place-items-center rounded-full border-2 border-surface bg-accent text-white after:absolute after:-inset-2">
        <Icon name="plus" size={13} />
      </button>
    </div>
  )
}

export default function StoryRings({ mates, seen, onOpen, me, onNew }: StoryRingsProps) {
  const own = mates[0]?.own ? mates[0] : undefined
  return (
    <div className="no-scrollbar flex gap-3.5 overflow-x-auto px-5 pb-[15px] pt-3.5">
      {me && onNew && <OwnRing me={me} when={own?.frames.at(-1)?.when} onOpen={own && (() => onOpen(0))} onNew={onNew} />}
      {mates.map((m, i) => {
        if (m.own) return null
        const fresh = m.fresh && !seen.has(seenKey(m))
        const first = m.frames[0]
        return (
          <button
            key={m.id}
            onClick={() => onOpen(i)}
            aria-label={`${m.name}, ${first.when}`}
            className="relative flex w-[62px] flex-none flex-col items-center"
          >
            <div
              className={`relative h-[62px] w-[62px] flex-none rounded-full p-[2.5px] transition-colors ${
                fresh ? 'bg-accent' : 'border border-rule'
              }`}
            >
              <div
                className={`grid h-full w-full place-items-center rounded-full ${
                  fresh ? 'bg-surface' : ''
                }`}
              >
                <Avatar name={m.name} src={m.avatar} size={fresh ? 52 : 56} />
              </div>
              <span className="absolute -bottom-0.5 -right-0.5 grid h-[19px] w-[19px] place-items-center rounded-full border border-rule bg-surface text-ink">
                <Icon name={kindIcon[first.kind]} size={11} filled />
              </span>
            </div>
            <span
              className={`mt-[7px] whitespace-nowrap text-[10.5px] ${
                fresh ? 'font-bold text-ink' : 'font-medium text-ink2'
              }`}
            >
              {m.name.split(' ')[0]}
            </span>
            <span className="mt-0.5 font-mono text-[11px] tracking-[0.027em] text-ink2">
              {first.when}
            </span>
          </button>
        )
      })}
    </div>
  )
}
