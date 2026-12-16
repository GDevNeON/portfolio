import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { RuntimeController } from './runtime/RuntimeController'
import { ContentSurface } from './ui/ContentSurface'
import { DossierRegistry } from './art/DossierRegistry'
import { ReviewBoard } from './art/ReviewBoard'
import { getArtDossier } from './art/registry'
import { parseReviewFixture } from './art/reviewState'
import { foundationContent } from './config/content'
import { LabControls } from './lab/LabControls'

export function FoundationApp() {
  const [params] = useState(() => new URLSearchParams(location.search))
  const locale = params.get('locale') === 'en' ? 'en' : 'vi'
  const theme = params.get('theme') === 'dark' ? 'dark' : 'light'
  const [runtime] = useState(() => new RuntimeController(params.get('sample') === 'tracer' ? 'tracer' : 'lab'))
  const host = useRef<HTMLDivElement>(null)
  const state = useSyncExternalStore(runtime.subscribe, runtime.getSnapshot)
  const stopOrbitForReading = useCallback(() => {
    if (runtime.getSnapshot().orbiting) runtime.setOrbit(false)
  }, [runtime])
  useEffect(() => {
    const development = window as Window & { __foundation?: RuntimeController }
    if (import.meta.env.DEV) development.__foundation = runtime
    runtime.mount(host.current!)
    return () => { runtime.dispose(); if (development.__foundation === runtime) delete development.__foundation }
  }, [runtime])
  return <main className="foundationRoot" data-theme={theme} data-still={state.paused || state.reducedMotion}>
    <header>
      <p>{foundationContent.name} · <em>NeON</em></p>
      <nav aria-label="Liên kết chính">
        <a href="#projects">Xem dự án</a>
        <a href="#contact">Liên hệ</a>
        <a href="#art-registry" lang={locale}>{locale === 'vi' ? 'Duyệt art' : 'Review art'}</a>
        <a href="#art-review" lang={locale}>{locale === 'vi' ? 'So ảnh A02' : 'Compare A02'}</a>
      </nav>
    </header>
    <h1>{state.specimen === 'lab' ? 'Bản thử vật liệu' : 'Bản thử hình khối'}</h1><p>Khám phá thế giới của NeON.</p>
    <div className="viewControls">
      <label>Mẫu xem <select aria-label="Mẫu xem" value={state.specimen} onChange={e => runtime.setSpecimen(e.target.value as 'lab' | 'tracer')}><option value="lab">Đá, pha lê, kiến trúc, sinh vật</option><option value="tracer">Hình khối chẩn đoán</option></select></label>
      <label>Chi tiết <select aria-label="Chi tiết" value={state.quality} onChange={e => runtime.setQuality(e.target.value as 'full' | 'low')}><option value="full">Đầy đủ</option><option value="low">Nhẹ</option></select></label>
    </div>
    <div className="runtimeHost" ref={host} />
    <LabControls runtime={runtime} state={state} />
    <p role="status" data-phase={state.loadPhase}>{state.loadPhase === 'ready' ? 'Mẫu sẵn sàng' : state.loadPhase === 'preparing' ? 'Sắp sẵn sàng, vui lòng chờ thêm một chút' : state.loadPhase === 'error' ? 'Cảnh gặp sự cố khi mở' : `Đang tải thế giới — ${state.completedItems / state.totalItems * 100}%`}</p>
    {state.loadPhase === 'error' && <button onClick={() => runtime.mount(host.current!)}>Thử lại cảnh</button>}
    <div className="viewControls"><label>Góc nhìn <input aria-label="Góc nhìn" type="range" min="0" max="1" step="0.01" value={state.cameraProgress} onChange={e => runtime.setView(Number(e.target.value))} /></label><button onClick={() => runtime.setView(0)}>Về góc ban đầu</button></div>
    <details><summary>Thông tin bản thử</summary><pre data-testid="runtime-diagnostics">{JSON.stringify(runtime.diagnostics(), null, 2)}</pre></details>
    <ContentSurface />
    <DossierRegistry locale={locale} onRead={stopOrbitForReading} />
    <ReviewBoard dossier={getArtDossier('A02')} locale={locale} onRead={stopOrbitForReading}
      fixture={parseReviewFixture(params.get('reviewFixture'))} paused={state.paused} />
  </main>
}
