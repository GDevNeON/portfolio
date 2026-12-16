import { LoaderMark } from '../motion/LoaderMark'
import type { RuntimeSnapshot } from '../runtime/types'

const copy = {
  vi: {
    hello: 'Khám phá thế giới của NeON.',
    loading: 'Đang tải thế giới',
    bytes: 'Theo số byte đã nhận.', items: 'Theo số mục đã tải.',
    preparing: 'Sắp sẵn sàng, vui lòng chờ thêm một chút',
    slow: 'Việc tải đang chậm hơn dự kiến.',
    queue: 'Đang xếp lượt tải', transfer: 'Đang nhận dữ liệu cảnh', verify: 'Đang kiểm tra tệp',
    decode: 'Đang giải mã mô hình', compile: 'Đang chuẩn bị vật liệu', draw: 'Đang vẽ khung hình đầu tiên',
  },
  en: {
    hello: 'Explore NeON’s world.',
    loading: 'Loading the world',
    bytes: 'Based on bytes received.', items: 'Based on items loaded.',
    preparing: 'Almost ready. Please wait a little longer.',
    slow: 'Loading is taking longer than expected.',
    queue: 'Waiting for the transfer', transfer: 'Receiving scene data', verify: 'Checking the file',
    decode: 'Decoding the model', compile: 'Preparing materials', draw: 'Drawing the first frame',
  },
} as const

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
