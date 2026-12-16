import * as THREE from 'three'
import { AnchorProjector, crystalPoint } from '../runtime/anchors'
import type { ResourcePool } from '../runtime/ResourcePool'

// Four original contours, not DOM text or a texture. The small wedge-shaped
// terminals repeat the carved arch. Keep the two counters open through the depth.
function capitalN(x: number) {
  const p = new THREE.Shape()
  p.moveTo(x, 0)
  p.lineTo(x, .055)
  p.bezierCurveTo(x + .185, .074, x + .207, .106, x + .207, .31)
  p.lineTo(x + .207, 1.657)
  p.bezierCurveTo(x + .139, 1.75, x + .08, 1.828, x - .014, 1.846)
  p.lineTo(x - .014, 1.9)
  p.lineTo(x + .429, 1.9)
  p.lineTo(x + 1.509, .48)
  p.lineTo(x + 1.509, 1.57)
  p.bezierCurveTo(x + 1.509, 1.792, x + 1.466, 1.818, x + 1.265, 1.843)
  p.lineTo(x + 1.265, 1.9)
  p.lineTo(x + 1.86, 1.9)
  p.lineTo(x + 1.86, 1.842)
  p.bezierCurveTo(x + 1.674, 1.812, x + 1.649, 1.787, x + 1.649, 1.57)
  p.lineTo(x + 1.649, -.032)
  p.lineTo(x + 1.558, -.032)
  p.lineTo(x + .347, 1.526)
  p.lineTo(x + .347, .309)
  p.bezierCurveTo(x + .347, .1, x + .397, .072, x + .605, .055)
  p.lineTo(x + .605, 0)
  p.closePath()
  return p
}

function smallE(x: number) {
  const p = new THREE.Shape()
  p.moveTo(x + 1.219, .307)
  p.bezierCurveTo(x + 1.095, .098, x + .883, -.036, x + .612, -.036)
  p.bezierCurveTo(x + .221, -.036, x, .249, x, .635)
  p.bezierCurveTo(x, 1.04, x + .276, 1.35, x + .674, 1.35)
  p.bezierCurveTo(x + 1.036, 1.35, x + 1.24, 1.086, x + 1.212, .711)
  p.lineTo(x + .266, .675)
  p.bezierCurveTo(x + .268, .364, x + .43, .154, x + .716, .154)
  p.quadraticCurveTo(x + .963, .154, x + 1.166, .35)
  p.closePath()
  const counter = new THREE.Path()
  counter.moveTo(x + .274, .777)
  counter.lineTo(x + .932, .806)
  counter.bezierCurveTo(x + .958, 1.058, x + .856, 1.25, x + .654, 1.25)
  counter.bezierCurveTo(x + .456, 1.25, x + .299, 1.078, x + .274, .777)
  counter.closePath()
  p.holes.push(counter)
  return p
}

function capitalO(x: number) {
  const p = new THREE.Shape()
  p.moveTo(x, .904)
  p.bezierCurveTo(x, 1.51, x + .423, 1.94, x + 1.018, 1.94)
  p.bezierCurveTo(x + 1.593, 1.94, x + 1.974, 1.527, x + 1.974, 1.003)
  p.bezierCurveTo(x + 1.974, .398, x + 1.554, -.038, x + .96, -.038)
  p.bezierCurveTo(x + .382, -.038, x, .38, x, .904)
  p.closePath()
  const counter = new THREE.Path()
  counter.moveTo(x + .298, 1.024)
  counter.bezierCurveTo(x + .298, .513, x + .56, .069, x + 1.025, .069)
  counter.bezierCurveTo(x + 1.427, .069, x + 1.679, .365, x + 1.679, .875)
  counter.bezierCurveTo(x + 1.679, 1.382, x + 1.412, 1.835, x + .95, 1.835)
  counter.bezierCurveTo(x + .547, 1.835, x + .298, 1.531, x + .298, 1.024)
  counter.closePath()
  p.holes.push(counter)
  return p
}

function lettering() {
  const geometry = new THREE.ExtrudeGeometry(
    [capitalN(0), smallE(1.996), capitalO(3.397), capitalN(5.535)],
    { depth: .075, bevelEnabled: true, bevelThickness: .012, bevelSize: .009, bevelSegments: 2, curveSegments: 14 },
  )
  // The recess and the tool edge stay legible under both inspection lights.
  const normal = geometry.getAttribute('normal')
  const colors = new THREE.BufferAttribute(new Float32Array(normal.count * 3), 3)
  const face = new THREE.Color('#ccb37f')
  const edge = new THREE.Color('#efd6a0')
  const side = new THREE.Color('#916a3d')
  for (let i = 0; i < normal.count; i++) {
    const color = normal.getZ(i) > .99 ? face : normal.getY(i) > .25 ? edge : side
    colors.setXYZ(i, color.r, color.g, color.b)
  }
  geometry.setAttribute('color', colors)
  return geometry
}

function wind() {
  const path = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0), new THREE.Vector3(-.38, .074, .138),
    new THREE.Vector3(-.945, .028, .19), new THREE.Vector3(-1.59, .165, .247),
    new THREE.Vector3(-2.02, .118, .273),
  ])
  return new THREE.TubeGeometry(path, 48, .016, 8, false)
}

const frontThreshold = .15

/** One optional owner beside, never inside, the measured material sample. */
export class TypeInWorld {
  readonly root = new THREE.Group()
  readonly projector = new AnchorProjector()
  readonly word: THREE.Mesh
  readonly divider: THREE.Mesh
  private readonly pool: ResourcePool
  private readonly view = new THREE.Vector3()
  private readonly centre = new THREE.Vector3(.22, 1.96, -2.05)
  private facing = 0

  constructor(scene: THREE.Scene, pool: ResourcePool) {
    this.pool = pool
    this.root.name = 'lab-reading-study'
    const glyphs = lettering()
    const curve = wind()
    const ink = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
    const thread = new THREE.MeshBasicMaterial({ color: '#ffe3a3', toneMapped: false })
    for (const resource of [glyphs, curve, ink, thread]) pool.retain(this, resource)
    this.word = new THREE.Mesh(glyphs, ink)
    this.word.name = 'lab-word-NeON'
    this.word.position.set(-3.475, 1.01, this.centre.z)
    this.divider = new THREE.Mesh(curve, thread)
    this.divider.name = 'lab-wind-divider'
    this.root.add(this.word, this.divider)
    scene.add(this.root)
  }

  place(surface: THREE.Mesh, camera: THREE.PerspectiveCamera) {
    crystalPoint(surface, this.divider.position)
    // Actual depth testing handles partial occlusion. Suppress only the
    // unreadable edge/back of the word; the anchored divider is independent.
    this.facing = this.view.setFromMatrixPosition(camera.matrixWorld).sub(this.centre).normalize().z
    this.word.visible = this.facing > frontThreshold
  }

  diagnostics() {
    return { text: 'NeON', visible: this.word.visible, facing: this.facing, threshold: frontThreshold }
  }

  dispose() {
    this.root.removeFromParent()
    this.pool.disposeOwner(this)
  }
}
