import type { RuntimeController } from '../runtime/RuntimeController'
import type { RuntimeSnapshot } from '../runtime/types'
import type { MaterialVariant } from './materialVariants'

export function LabControls({ runtime, state }: { runtime: RuntimeController; state: RuntimeSnapshot }) {
  if (state.specimen !== 'lab') return null
  return <details className="labControls"><summary>Khám phá mẫu</summary>
    <p>Mẫu nghiên cứu, chưa phải art được duyệt. Vật liệu đục không có khả năng truyền sáng thật.</p>
    <div className="viewControls">
      <label>Vật liệu <select aria-label="Vật liệu" value={state.materialVariant} onChange={e => runtime.setMaterial(e.target.value as MaterialVariant)}><option value="authored-pbr">Đục · PBR</option><option value="authored-transmission">Truyền sáng</option></select></label>
      <label>Quan sát <select aria-label="Quan sát" value={state.inspectionTarget} onChange={e => runtime.setInspection({ inspectionTarget: e.target.value })}><option value="all">Toàn bộ</option><option value="rock_cluster">Đá</option><option value="crystal_cluster">Pha lê</option><option value="carved_fragment">Kiến trúc</option><option value="organic_segment">Sinh vật</option></select></label>
      <label>Khoảng cách <select aria-label="Khoảng cách" value={state.inspectionDistance} onChange={e => runtime.setInspection({ inspectionDistance: e.target.value as 'near' | 'far' })}><option value="far">Xa</option><option value="near">Gần</option></select></label>
      <label>Ánh sáng <select aria-label="Ánh sáng" value={state.inspectionLight} onChange={e => runtime.setInspection({ inspectionLight: e.target.value as 'lit' | 'shaded' })}><option value="lit">Sáng</option><option value="shaded">Râm</option></select></label>
      <label>Tệp mẫu <select aria-label="Tệp mẫu" value={state.assetCodec} onChange={e => runtime.setCodec(e.target.value as 'baseline' | 'draco')}><option value="baseline">Gốc</option><option value="draco" disabled={state.quality === 'low'}>Thử nén Draco · đầy đủ</option></select></label>
      <button onClick={() => runtime.setOrbit(!state.orbiting)} disabled={state.reducedMotion || state.paused}>{state.orbiting ? 'Dừng xoay' : 'Xoay chậm'}</button>
      <button aria-pressed={state.paused} onClick={() => runtime.setPaused(!state.paused)}>{state.paused ? 'Tiếp tục' : 'Tạm dừng'}</button>
    </div>
    {state.reducedMotion && <p>Đang giảm chuyển động theo thiết bị. Góc nhìn vẫn điều chỉnh được bằng tay.</p>}
  </details>
}
