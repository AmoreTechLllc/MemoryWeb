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
}

export default function StoryRings({ mates, seen, onOpen }: StoryRingsProps) {
  return (
    <div className="no-scrollbar flex gap-3.5 overflow-x-auto px-5 pb-[15px] pt-3.5">
      {mates.map((m, i) => {
        const fresh = m.fresh && !seen.has(m.id)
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
