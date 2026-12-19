import { useRef, useState, type ComponentProps } from 'react'
import { artDossiers } from './registry'
import { ReviewBoard } from './ReviewBoard'

type Props = Omit<ComponentProps<typeof ReviewBoard>, 'dossier' | 'picker' | 'initialStudy'> & {
  requested: string | null
}

export function ReviewGallery({ requested, ...props }: Props) {
  const [scene, setScene] = useState(() => artDossiers.find(row => row.sceneId === requested) ?? artDossiers[0])
  const dirty = useRef(false)
  const vi = props.locale !== 'en'
  if (props.fixture) return <ReviewBoard dossier={artDossiers[0]} {...props} />
  const picker = <label>{vi ? 'Chọn cảnh' : 'Choose scene'}
    <select name="reviewScene" value={scene.sceneId} onChange={event => {
      const next = artDossiers.find(row => row.sceneId === event.target.value)
      if (!next || next === scene) return
      if (dirty.current && !window.confirm(vi
        ? 'Đổi cảnh sẽ xoá bản nháp hiện tại. Bạn có muốn tiếp tục?'
        : 'Changing scene discards this draft. Continue?')) return
      dirty.current = false
      const url = new URL(location.href)
      url.searchParams.set('scene', next.sceneId)
      url.hash = 'art-review'
      history.replaceState(history.state, '', url)
      setScene(next)
    }}>
      {artDossiers.map(row => <option key={row.sceneId} value={row.sceneId}>{row.sceneId}</option>)}
    </select>
  </label>
  return <div onChangeCapture={event => {
    if ((event.target as HTMLElement).closest('.reviewDraft')) dirty.current = true
  }}>
    <ReviewBoard {...props} dossier={scene} picker={picker}
      initialStudy={scene.sceneId === new URLSearchParams(location.search).get('scene')} />
  </div>
}
