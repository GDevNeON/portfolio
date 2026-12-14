import * as THREE from 'three'
import type { RuntimeSnapshot } from './types'
import type { Quality } from './types'
import { LabScene } from '../lab/LabScene'
import { applyMaterialVariant, type MaterialVariant } from '../lab/materialVariants'
import { ResourcePool } from './ResourcePool'

export class RuntimeController {
  private snapshot: RuntimeSnapshot = {
    version: 1, sceneId: 'A02', cameraProgress: 0,
    cameraPose: { position: [3, 2, 5], target: [0, 0, 0] },
    ambientSeconds: 0, quality: 'full', paused: false, reducedMotion: false,
    loadPhase: 'transfer', readingAnchor: null, completedItems: 0, totalItems: 1, error: null,
    specimen: 'lab', labStats: null,
    materialVariant: 'authored-pbr', inspectionTarget: 'all', inspectionDistance: 'far', inspectionLight: 'lit', assetCodec: 'baseline', orbiting: false,
  }
  private listeners = new Set<() => void>()
  private renderer: THREE.WebGLRenderer | null = null
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100)
  private geometry: THREE.BufferGeometry | null = null
  private material: THREE.Material | null = null
  private observer: ResizeObserver | null = null
  private abort: AbortController | null = null
  private generation = 0
  private host: HTMLElement | null = null
  private lab: LabScene | null = null
  private keyLight: THREE.DirectionalLight | null = null
  private orbitFrame = 0
  private orbitTime = 0
  private motionQuery: MediaQueryList | null = null
  private pool = new ResourcePool()
  constructor(specimen: 'tracer' | 'lab' = 'lab') {
    this.snapshot = { ...this.snapshot, specimen }
    if (specimen === 'lab') this.snapshot.cameraPose = { position: [0, 3.4, 12], target: [0, 1, 0] }
  }
  getSnapshot = () => this.snapshot
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener) } }
  private publish(patch: Partial<RuntimeSnapshot>) { this.snapshot = { ...this.snapshot, ...patch }; this.listeners.forEach(fn => fn()) }

  mount(host: HTMLElement) {
    this.dispose()
    this.host = host
    this.motionQuery = matchMedia('(prefers-reduced-motion: reduce)')
    this.motionQuery.addEventListener('change', this.motionChanged)
    this.motionChanged()
    const generation = ++this.generation
    this.abort = new AbortController()
    this.publish({ loadPhase: 'transfer', completedItems: 0, error: null })
    try {
      this.renderer = new THREE.WebGLRenderer({ antialias: true })
      this.renderer.setClearColor('#243b3a')
      this.renderer.outputColorSpace = THREE.SRGBColorSpace
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping
      this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5))
      this.renderer.domElement.setAttribute('aria-label', 'Bản thử hình khối 3D')
      host.append(this.renderer.domElement)
      this.renderer.domElement.addEventListener('webglcontextlost', this.contextLost)
      this.scene = new THREE.Scene()
      this.scene.add(new THREE.HemisphereLight('#fff4d5', '#283d46', 2))
      const light = new THREE.DirectionalLight('#ffdb9c', 3)
      this.keyLight = light
      light.position.set(3, 5, 2); this.scene.add(light)
      this.observer = new ResizeObserver(this.resize)
      this.observer.observe(host)
      void this.load(generation, this.abort.signal)
    } catch { this.publish({ loadPhase: 'error', error: 'Cảnh gặp sự cố khi mở' }) }
  }
  private async load(generation: number, signal: AbortSignal) {
    try {
      if (this.snapshot.specimen === 'lab') {
        const lab = await LabScene.load(this.snapshot.quality, { signal, pool: this.pool }, () => {
          if (generation === this.generation) this.publish({ completedItems: 1, loadPhase: 'preparing' })
        }, this.snapshot.assetCodec)
        if (generation !== this.generation) { lab.dispose(); return }
        const previous = this.lab
        previous?.root.removeFromParent()
        this.lab = lab; this.scene.add(lab.root)
        applyMaterialVariant(lab.root, this.snapshot.materialVariant)
        try { this.resize() } finally { previous?.dispose() }
        if (!this.renderer || this.renderer.getContext().isContextLost()) throw new Error('Context lost')
        this.publish({ loadPhase: 'ready', labStats: lab.getStats() })
        return
      }
      const response = await fetch('/foundation/lab/tracer.geometry.json', { signal })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const data = await response.json() as { positions: number[]; indices: number[] }
      if (generation !== this.generation) return
      this.publish({ completedItems: 1, loadPhase: 'preparing' })
      this.geometry = new THREE.BufferGeometry()
      this.geometry.setAttribute('position', new THREE.Float32BufferAttribute(data.positions, 3))
      this.geometry.setIndex(data.indices); this.geometry.computeVertexNormals()
      this.material = new THREE.MeshStandardMaterial({ color: '#68a69e', roughness: 0.48, metalness: 0.1 })
      this.scene.add(new THREE.Mesh(this.geometry, this.material))
      this.resize()
      if (!this.renderer || this.renderer.getContext().isContextLost()) throw new Error('Context lost')
      this.publish({ loadPhase: 'ready' })
    } catch {
      if (generation === this.generation && !signal.aborted) this.publish({ loadPhase: 'error', error: 'Cảnh gặp sự cố khi mở' })
    }
  }
  setView(progress: number) {
    const p = Math.max(0, Math.min(1, progress))
    const angle = p * Math.PI
    const targets: Record<string, number> = { rock_cluster: -3.4, crystal_cluster: -1.25, carved_fragment: 1.2, organic_segment: 3.4 }
    const x = targets[this.snapshot.inspectionTarget] ?? 0
    const distance = this.snapshot.inspectionTarget === 'all' ? (this.snapshot.inspectionDistance === 'near' ? 8 : 12) : (this.snapshot.inspectionDistance === 'near' ? 3.8 : 6)
    const cameraPose: RuntimeSnapshot['cameraPose'] = this.snapshot.specimen === 'lab'
      ? { position: [x + Math.sin(angle) * distance, 1.3 + distance * .2, Math.cos(angle) * distance], target: [x, 1.3, 0] }
      : { position: [3 - p * 5, 2, 5], target: [0, 0, 0] }
    this.publish({ cameraProgress: p, cameraPose })
    this.draw()
  }
  setSpecimen(specimen: 'tracer' | 'lab') {
    if (specimen === this.snapshot.specimen) return
    const host = this.host
    this.publish({ specimen, labStats: null }); this.setView(0)
    if (host) this.mount(host)
  }
  setQuality(quality: Quality) {
    if (quality === this.snapshot.quality) return
    this.publish({ quality, assetCodec: quality === 'low' ? 'baseline' : this.snapshot.assetCodec })
    if (this.host && this.snapshot.specimen === 'lab') this.reloadLab()
  }
  setMaterial(materialVariant: MaterialVariant) {
    if (this.lab) applyMaterialVariant(this.lab.root, materialVariant)
    this.draw(); this.publish({ materialVariant })
  }
  setInspection(patch: Partial<Pick<RuntimeSnapshot, 'inspectionTarget' | 'inspectionDistance' | 'inspectionLight'>>) {
    this.publish(patch); this.setView(this.snapshot.cameraProgress)
  }
  setCodec(assetCodec: 'baseline' | 'draco') {
    if (assetCodec === this.snapshot.assetCodec || (assetCodec === 'draco' && this.snapshot.quality === 'low')) return
    this.publish({ assetCodec }); if (this.host) this.reloadLab()
  }
  setPaused(paused: boolean) { this.publish({ paused }); if (paused) this.setOrbit(false) }
  setOrbit(orbiting: boolean) {
    cancelAnimationFrame(this.orbitFrame); this.orbitTime = 0
    const enabled = orbiting && !this.snapshot.paused && !this.snapshot.reducedMotion && this.snapshot.loadPhase === 'ready'
    this.publish({ orbiting: enabled })
    if (enabled) this.orbitFrame = requestAnimationFrame(this.orbitTick)
  }
  private orbitTick = (time: number) => {
    if (!this.snapshot.orbiting || this.snapshot.paused || this.snapshot.reducedMotion) return
    const delta = this.orbitTime ? Math.min((time - this.orbitTime) / 1000, .05) : 0
    this.orbitTime = time
    // A half orbit stops at the rear; it never wraps and jumps to the front.
    const next = Math.min(1, this.snapshot.cameraProgress + delta * .025)
    this.setView(next)
    if (next === 1) this.setOrbit(false)
    else this.orbitFrame = requestAnimationFrame(this.orbitTick)
  }
  private motionChanged = () => { this.publish({ reducedMotion: this.motionQuery?.matches ?? false }); if (this.snapshot.reducedMotion) this.setOrbit(false) }
  private reloadLab() {
    this.setOrbit(false); this.abort?.abort(); this.abort = new AbortController()
    this.publish({ loadPhase: 'transfer', completedItems: 0, error: null })
    void this.load(++this.generation, this.abort.signal)
  }
  unloadAsset() {
    ++this.generation; this.abort?.abort(); this.setOrbit(false)
    this.lab?.dispose(); this.lab = null; this.draw()
    this.renderer?.renderLists.dispose()
    this.publish({ labStats: null })
  }
  reloadAsset() { this.reloadLab() }
  diagnostics() { return { ...this.snapshot, asset: this.lab?.metrics, memory: this.renderer ? { ...this.renderer.info.memory } : null, render: this.renderer ? { ...this.renderer.info.render } : null, programs: this.renderer?.info.programs?.length, resources: this.pool.size, owners: this.pool.ownerCount } }
  private draw() {
    if (!this.renderer) return
    this.camera.position.fromArray(this.snapshot.cameraPose.position)
    this.camera.lookAt(...this.snapshot.cameraPose.target)
    if (this.keyLight) this.keyLight.intensity = this.snapshot.inspectionLight === 'lit' ? 3 : .15
    this.renderer.render(this.scene, this.camera)
  }
  private resize = () => {
    if (!this.renderer || !this.host) return
    const width = Math.max(1, this.host.clientWidth), height = Math.max(1, this.host.clientHeight)
    this.renderer.setSize(width, height)
    this.camera.aspect = width / height; this.camera.updateProjectionMatrix(); this.draw()
  }
  private contextLost = (event: Event) => { event.preventDefault(); this.publish({ loadPhase: 'error', error: 'Cảnh gặp sự cố khi mở' }) }
  dispose() {
    cancelAnimationFrame(this.orbitFrame); this.orbitTime = 0
    this.motionQuery?.removeEventListener('change', this.motionChanged); this.motionQuery = null
    this.snapshot = { ...this.snapshot, orbiting: false }
    ++this.generation; this.abort?.abort(); this.abort = null
    this.observer?.disconnect(); this.observer = null
    this.geometry?.dispose(); this.geometry = null
    this.material?.dispose(); this.material = null
    this.lab?.dispose(); this.lab = null
    if (this.renderer) {
      const canvas = this.renderer.domElement
      canvas.removeEventListener('webglcontextlost', this.contextLost)
      this.renderer.dispose(); this.renderer.forceContextLoss(); canvas.remove(); this.renderer = null
    }
    this.host = null
  }
}
