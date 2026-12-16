import { Button } from '../ui/Button'
import { useRef } from 'react'
import type { RuntimeController } from '../runtime/RuntimeController'
import type { RuntimeSnapshot } from '../runtime/types'
import type { MaterialVariant } from './materialVariants'

const labels = {
  vi: {
    discover: 'Khám phá mẫu', specimen: 'Mẫu xem', lab: 'Vật liệu', tracer: 'Hình khối',
    detail: 'Mức chi tiết', change: 'Đổi mức chi tiết', full: 'Đầy đủ', low: 'Nhẹ',
    material: 'Vật liệu', opaque: 'Đục · PBR', glass: 'Truyền sáng',
    target: 'Quan sát', all: 'Toàn bộ', rock: 'Đá', crystal: 'Pha lê', arch: 'Kiến trúc', living: 'Sinh vật',
    distance: 'Khoảng cách', near: 'Gần', far: 'Xa', light: 'Ánh sáng', lit: 'Sáng', shaded: 'Râm',
    codec: 'Tệp mẫu', base: 'Gốc', draco: 'Nén Draco', requiresFull: 'Nén Draco chỉ có ở mức Đầy đủ.',
    orbit: 'Xoay chậm', stop: 'Dừng xoay', resume: 'Tiếp tục chuyển động',
    journey: 'Thử chuyển chặng', trial: 'Khám phá hai chặng bằng năm mốc. Có thể quay lại góc đang xem.',
    trialOn: 'Đang thử hai chặng. Nhấn lại để về góc ban đầu.',
    trialOriginal: 'Chọn Tệp mẫu “Gốc” để thử chuyển chặng.',
    trialWait: 'Hãy chờ mẫu sẵn sàng.', trialPaused: 'Tiếp tục chuyển động để đổi chế độ.',
    trialReturn: 'Trở lại khung 3D để đổi chế độ.',
    note: 'Mẫu nghiên cứu, chưa phải art được duyệt. Vật liệu đục không truyền sáng thật.',
    switchStudy: 'Tiếp tục chuyển động để đổi mẫu.',
    resumeOrbit: 'Tiếp tục chuyển động để xoay mẫu.',
    noOrbit: 'Chế độ giảm chuyển động tắt xoay chậm. Bạn vẫn có thể chọn từng góc.',
    end: 'Đã đến góc cuối. Chọn góc trước để xoay tiếp.',
  },
  en: {
    discover: 'Explore the study', specimen: 'Study', lab: 'Materials', tracer: 'Geometry',
    detail: 'Detail level', change: 'Change detail level', full: 'Full detail', low: 'Low detail',
    material: 'Material', opaque: 'Opaque · PBR', glass: 'Transmission',
    target: 'Subject', all: 'All', rock: 'Rock', crystal: 'Crystal', arch: 'Architecture', living: 'Creature',
    distance: 'Distance', near: 'Near', far: 'Far', light: 'Light', lit: 'Lit', shaded: 'Shaded',
    codec: 'Study file', base: 'Original', draco: 'Draco', requiresFull: 'Draco is available at full detail only.',
    orbit: 'Slow orbit', stop: 'Stop orbit', resume: 'Resume motion',
    journey: 'Try section changes', trial: 'Explore two sections in five stops. Your current view is saved.',
    trialOn: 'Exploring two sections. Press again to return to your original view.',
    trialOriginal: 'Select the Original study file to try section changes.',
    trialWait: 'Wait for the study to be ready.', trialPaused: 'Resume motion to switch modes.',
    trialReturn: 'Return to the 3D view to switch modes.',
    note: 'A material study, not approved artwork. Opaque materials do not transmit light.',
    switchStudy: 'Resume motion to switch studies.',
    resumeOrbit: 'Resume motion to orbit the study.',
    noOrbit: 'Reduced motion turns off slow orbit. You can still choose a fixed view.',
    end: 'Last view. Choose an earlier view to orbit again.',
  },
} as const

type Props = {
  runtime: RuntimeController
  state: RuntimeSnapshot
  locale?: keyof typeof labels
  openSettings: (button: HTMLButtonElement) => void
  toggleJourney: (button: HTMLButtonElement) => void
}

export function LabControls({ runtime, state, locale = 'vi', openSettings, toggleJourney }: Props) {
  const summary = useRef<HTMLElement>(null)
  const t = labels[locale]
  const lab = state.specimen === 'lab'
  const loading = state.loadPhase !== 'ready'
  const locked = loading || state.paused || state.hold || state.mode !== 'explore'
  const { journey } = state
  const reason = state.assetCodec !== 'baseline' ? t.trialOriginal :
    loading || state.hold || state.hidden || state.pendingQuality || journey?.busy ? t.trialWait :
      state.paused ? t.trialPaused : state.mode !== 'explore' ? t.trialReturn : null
  // Reuse the adjacent explanation when it applies. Geometry has no
  // journey switch, and a Draco-only message cannot explain a paused view.
  const lockNote = loading || state.hold ? t.trialWait :
    state.paused ? (lab ? t.trialPaused : t.switchStudy) : t.trialReturn
  const lockId = !locked ? undefined : lab && reason === lockNote ? 'journey-hint' : 'study-choice-hint'
  const codecNote = [loading && lockId, state.quality === 'low' && 'draco-reason'].filter(Boolean).join(' ')
  const atEnd = state.cameraProgress === 1
  const orbitHint = state.paused ? t.resumeOrbit : loading || state.hold ? t.trialWait :
    locked ? t.trialReturn : state.reducedMotion ? t.noOrbit : atEnd ? t.end : null

  return <details className="labControls">
    <summary ref={summary}>{t.discover}</summary>
    {lab && <p>{t.note}</p>}
    {lab && <div className="journeyTrial">
      <Button data-action="toggle-journey" aria-pressed={!!journey} aria-disabled={!!reason}
        aria-describedby="journey-hint"
        onKeyDown={event => {
          if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault()
        }}
        onClick={event => { if (!reason) toggleJourney(event.currentTarget) }}>{t.journey}</Button>
      <p id="journey-hint" className="studyNote">{reason ?? (journey ? t.trialOn : t.trial)}</p>
    </div>}
    {!journey && lockId === 'study-choice-hint' && <p className="studyNote" id={lockId}>{lockNote}</p>}
    <div className="viewControls">
      {!journey && <label>{t.specimen}
        <select aria-label={t.specimen} value={state.specimen} disabled={locked} aria-describedby={lockId}
          onChange={event => runtime.setSpecimen(event.target.value as RuntimeSnapshot['specimen'])}>
          <option value="lab">{t.lab}</option><option value="tracer">{t.tracer}</option>
        </select>
      </label>}
      <div className="labQuality">
        <span>{t.detail}</span>
        <Button icon="settings" aria-haspopup="dialog" aria-controls="study-settings" data-action="open-detail-settings"
          aria-label={t.change + ': ' + t[state.quality]} onClick={event => openSettings(event.currentTarget)}>
          {t[state.quality]}
        </Button>
      </div>
      {lab && !journey && <>
        <label>{t.target}
          <select aria-label={t.target} value={state.inspectionTarget} disabled={locked} aria-describedby={lockId}
            onChange={event => runtime.setInspection({ inspectionTarget: event.target.value })}>
            <option value="all">{t.all}</option>
            <option value="rock_cluster">{t.rock}</option><option value="crystal_cluster">{t.crystal}</option>
            <option value="carved_fragment">{t.arch}</option><option value="organic_segment">{t.living}</option>
          </select>
        </label>
        <label>{t.distance}
          <select aria-label={t.distance} value={state.inspectionDistance} disabled={locked} aria-describedby={lockId}
            onChange={event => runtime.setInspection({ inspectionDistance: event.target.value as 'near' | 'far' })}>
            <option value="far">{t.far}</option><option value="near">{t.near}</option>
          </select>
        </label>
        <label>{t.light}
          <select aria-label={t.light} value={state.inspectionLight} disabled={loading}
            aria-describedby={loading ? lockId : undefined}
            onChange={event => runtime.setInspection({ inspectionLight: event.target.value as 'lit' | 'shaded' })}>
            <option value="lit">{t.lit}</option><option value="shaded">{t.shaded}</option>
          </select>
        </label>
        <label>{t.material}
          <select aria-label={t.material} value={state.materialVariant} disabled={loading}
            aria-describedby={loading ? lockId : undefined}
            onChange={event => runtime.setMaterial(event.target.value as MaterialVariant)}>
            <option value="authored-pbr">{t.opaque}</option>
            <option value="authored-transmission">{t.glass}</option>
          </select>
        </label>
        <label>{t.codec}
          <select aria-label={t.codec} value={state.assetCodec} disabled={loading}
            aria-describedby={codecNote || undefined}
            onChange={event => runtime.setCodec(event.target.value as 'baseline' | 'draco')}>
            <option value="baseline">{t.base}</option>
            <option value="draco" disabled={state.quality === 'low'}>{t.draco}</option>
          </select>
        </label>
        <Button aria-pressed={state.orbiting}
          aria-describedby={orbitHint ? 'orbit-reason' : 'study-status'}
          onClick={() => runtime.setOrbit(!state.orbiting)} disabled={locked || state.reducedMotion || atEnd}>
          {state.orbiting ? t.stop : t.orbit}
        </Button>
      </>}
    </div>
    {state.paused && <Button icon="play" className="labResume" onClick={() => {
      summary.current?.focus()
      runtime.setPaused(false)
    }}>
      {t.resume}
    </Button>}
    {lab && !journey && state.quality === 'low' && <p className="studyNote" id="draco-reason">{t.requiresFull}</p>}
    {lab && !journey && orbitHint && <p className="studyNote" id="orbit-reason">{orbitHint}</p>}
  </details>
}
