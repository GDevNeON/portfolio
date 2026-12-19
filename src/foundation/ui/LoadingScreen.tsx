import { LoaderMark } from '../motion/LoaderMark'
import type { RuntimeSnapshot } from '../runtime/types'

import { loadingCopy as copy } from './statusCopy'

type Props = {
  state: Pick<RuntimeSnapshot, 'loading' | 'loadPhase'>
  locale: keyof typeof copy
}

function describe({ state, locale }: Props) {
  const t = copy[locale]
  const load = state.loading
  const preparing = state.loadPhase === 'preparing' || load?.phase === 'decoding' ||
    load?.phase === 'preparing' || load?.percent === 100
  const step = t[load?.step ?? (preparing ? 'draw' : 'queue')] + '.'
  return { t, load, preparing, step, slow: load?.slow ? t.slow + ' ' + step : null }
}

// Only named milestones enter the permanent live region, never progress ticks.
export function LoadingAnnouncement(props: Props & { followedByNotice?: boolean }) {
  const { t, preparing, slow } = describe(props)
  const text = slow ?? (preparing ? t.preparing : t.loading)
  return <span className="loadingAccessible">{text}{props.followedByNotice && !text.endsWith('.') && '.'}</span>
}

// Keep short Vietnamese compounds together without changing the copied text.
function phrase(text: string) {
  return text.split(/(thế giới|dữ liệu|vật liệu)/).map((part, index) =>
    index % 2 ? <span className="loadingPhrase" key={part}>{part}</span> : part)
}

type LoadingProps = Props & { initial: boolean; state: Pick<RuntimeSnapshot, 'paused' | 'reducedMotion' | 'hidden'> }

export function LoadingScreen({ state, locale, initial }: LoadingProps) {
  const { t, load, preparing, step, slow } = describe({ state, locale })
  return <div className="loadingScreen" data-testid="loading-screen" data-phase={load?.phase === 'ready' ? 'preparing' : load?.phase ?? 'queued'}
    data-step={load?.step ?? 'queue'} data-slow={load?.slow ?? undefined} data-basis={load?.basis}
    data-generation={load?.generation}>
    <div className="loadingCopy">
      {initial && <h2>{phrase(t.hello)}</h2>}
      <p className="loadingMeasure" aria-hidden="true">
        {phrase(t.loading)}{load && <span> — <strong data-testid="loading-percent">{load.percent}%</strong></span>}
      </p>
      {load && <>
        <progress id="loading-progress" max={100} value={load.percent}
          aria-label={t.loading} aria-describedby="loading-basis" />
        <span id="loading-basis" className="loadingAccessible">{t[load.basis]}</span>
      </>}
      <div className="loadingNotes">
        {preparing && <p className="loadingPreparation">{t.preparing}</p>}
        <p className="loadingDetail" id={slow ? 'loading-slow' : undefined}>
          {slow && t.slow + ' '}<span id="loading-step">{phrase(step)}</span>
        </p>
      </div>
    </div>
    <LoaderMark state={state} />
  </div>
}
