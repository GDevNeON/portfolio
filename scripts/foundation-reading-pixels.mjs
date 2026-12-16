import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { writeFile } from 'node:fs/promises'
import path from 'node:path'

// Render the actual scene with its existing camera, depth buffer and lights.
// All diagnostic passes are synchronous, before the next animation frame. No
// copy of the meshes, CSS-box estimate, shader replacement or image overlay.
async function isolate() {
  const { renderer, scene, camera, lab } = window.__foundation
  const group = scene.getObjectByName('lab-reading-study')
  const word = group?.getObjectByName('lab-word-NeON')
  const divider = group?.getObjectByName('lab-wind-divider')
  if (!word?.isMesh || !divider?.isMesh || !lab?.root) throw Error('Missing scene meshes')
  if (renderer.getRenderTarget() || !lab.root.visible) throw Error('Expected the live laboratory')
  const gl = renderer.getContext()
  const width = gl.drawingBufferWidth, height = gl.drawingBufferHeight
  const pixels = width * height
  const read = () => {
    renderer.render(scene, camera)
    const rgba = new Uint8Array(pixels * 4)
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, rgba)
    if (gl.isContextLost() || gl.getError() !== gl.NO_ERROR) throw Error('WebGL readback failed')
    return rgba
  }
  const snapshot = () => ({
    eye: camera.matrixWorld.toArray(), lens: camera.projectionMatrix.toArray(),
    light: scene.children.filter(n => n.isLight).map(n => [n.type, n.intensity, n.color.getHex()]),
    word: word.matrixWorld.toArray(), divider: divider.matrixWorld.toArray(),
    lab: lab.root.matrixWorld.toArray(), ambient: lab.ambientMesh.matrixWorld.toArray(),
    enabled: [lab.root, group, word, divider].map(n => n.visible),
  })
  const before = snapshot()
  let actual, unlettered, unobstructed, background, undivided, empty, restored
  try {
    actual = read()
    word.visible = false
    unlettered = read()
    lab.root.visible = false
    background = read()
    word.visible = before.enabled[2]
    unobstructed = read()
    divider.visible = false
    word.visible = false
    empty = read()
    lab.root.visible = true
    word.visible = before.enabled[2]
    undivided = read()
  } finally {
    lab.root.visible = before.enabled[0]
    word.visible = before.enabled[2]
    divider.visible = before.enabled[3]
    restored = read()
  }
  const after = snapshot()
  const delta = (a, b, i) => Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i+1] - b[i+1]), Math.abs(a[i+2] - b[i+2]))
  const counts = { word: 0, visible: 0, blocked: 0, ambiguous: 0, divider: 0, exposedDivider: 0,
    objects: 0, opaque: 0, restoreMismatch: 0, outside: 0 }
  const mask = new Uint8Array(pixels * 4)
  let sum = 0, cx = 0, cy = 0
  for (let i = 0; i < actual.length; i += 4) {
    const x = (i / 4) % width, y = height - 1 - Math.floor(i / 4 / width)
    if (actual[i + 3] === 255) counts.opaque++
    if (delta(actual, restored, i) || actual[i+3] !== restored[i+3]) counts.restoreMismatch++
    if (delta(unlettered, background, i) >= 8) counts.objects++
    if (delta(actual, undivided, i) >= 8) counts.divider++
    if (delta(background, empty, i) >= 8) counts.exposedDivider++
    sum += .2126 * actual[i] + .7152 * actual[i + 1] + .0722 * actual[i + 2]
    const reported = delta(actual, unlettered, i)
    mask[i+3] = 255
    if (delta(unobstructed, background, i) < 8) {
      if (reported >= 8) counts.outside++
      continue
    }
    counts.word++
    cx += x; cy += y
    if (reported >= 8) {
      counts.visible++
      mask[i+1] = 255
    } else if (reported <= 1 && delta(unlettered, background, i) >= 8 && delta(unlettered, unobstructed, i) >= 8) {
      // A genuinely occupied ray, not a low-contrast or antialiased fringe.
      counts.blocked++
      mask[i] = 255
    } else {
      counts.ambiguous++
      mask[i+2] = 255
    }
  }
  const cv = document.createElement('canvas')
  cv.width = width; cv.height = height
  const ctx = cv.getContext('2d'), flipped = ctx.createImageData(width, height)
  const png = bytes => {
    const stride = width * 4
    for (let y = 0; y < height; y++) flipped.data.set(bytes.subarray(y * stride, (y+1) * stride), (height-y-1) * stride)
    ctx.putImageData(flipped, 0, 0)
    return cv.toDataURL('image/png').split(',')[1]
  }
  const layers = { actual, unlettered, unobstructed, background, undivided, empty, mask, restored }
  const samples = Object.values(layers)
  const sha256 = await Promise.all(samples.map(async bytes =>
    [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(b => b.toString(16).padStart(2, '0')).join('')))
  const material = mesh => {
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    const geometry = mesh.geometry
    return { name: mesh.name, geometry: geometry.type, vertices: geometry.attributes.position.count,
      triangles: (geometry.index?.count ?? geometry.attributes.position.count) / 3,
      layers: materials.map(m => ({ type: m.type, depthTest: m.depthTest, depthWrite: m.depthWrite,
        transparent: m.transparent, opacity: m.opacity, map: !!m.map, alphaMap: !!m.alphaMap })) }
  }
  const shapes = word.geometry.parameters?.shapes
  const curve = divider.geometry.parameters?.path
  const pathPoints = curve ? Array.from({ length: 25 }, (_, i) => divider.localToWorld(curve.getPoint(i/24))) : []
  let length = 0, departure = 0
  if (pathPoints.length) {
    const start = pathPoints[0], direction = pathPoints.at(-1).clone().sub(start).normalize()
    for (let i = 1; i < pathPoints.length; i++) {
      const point = pathPoints[i]
      length += point.distanceTo(pathPoints[i-1])
      departure = Math.max(departure, point.clone().sub(start).cross(direction).length())
    }
  }
  const fraction = n => counts.word > 0 ? n / counts.word : 0
  return {
    width, height, pixels, before, after, counts, sha256, luma: sum / pixels,
    raw: Object.fromEntries(Object.keys(layers).map((id, i) => [id, {
      sha256: sha256[i], opaque: samples[i].every((v, j) => j % 4 !== 3 || v === 255),
    }])),
    visible: fraction(counts.visible), blocked: fraction(counts.blocked),
    centroid: counts.word ? [cx / counts.word, cy / counts.word] : null,
    word: { ...material(word), holes: (Array.isArray(shapes) ? shapes : shapes ? [shapes] : []).map(shape => shape.holes.length) },
    divider: { ...material(divider), path: pathPoints.map(p => p.toArray()), length, departure },
    images: { actual: png(actual), unlettered: png(unlettered), unobstructed: png(unobstructed),
      background: png(background), undivided: png(undivided), empty: png(empty), mask: png(mask) },
  }
}

export async function worldPass(c, name, back = false) {
  const { page, evidence, proof, record } = c
  const { images, ...result } = await page.evaluate(isolate)
  const row = { name, ...result, files: [] }
  proof.passes.push(row)
  for (const [layer, data] of Object.entries(images)) {
    const bytes = Buffer.from(data, 'base64')
    assert.equal(bytes.readUInt32BE(16), row.width)
    assert.equal(bytes.readUInt32BE(20), row.height)
    const file = 'reading-' + proof.id + '-' + name + '-' + layer + '.png'
    await writeFile(path.join(evidence, file), bytes, { flag: 'wx' })
    row.files.push({ layer, file, sha256: createHash('sha256').update(bytes).digest('hex') })
    proof.screens.push(file)
  }
  const { counts, word, divider } = row
  assert.deepEqual(row.before, row.after, 'Isolated the same pose, materials and lighting')
  assert.equal(row.sha256.at(-1), row.sha256[0], 'Original RGBA restored')
  assert.equal(counts.restoreMismatch, 0)
  assert.equal(counts.opaque, row.pixels)
  assert.ok(Object.values(row.raw).every(layer => layer.opaque))
  assert.equal(counts.visible + counts.blocked + counts.ambiguous, counts.word)
  assert.ok(counts.objects >= 100, 'The laboratory actually occludes screen pixels')
  for (const mesh of [word, divider]) {
    record(mesh.triangles > 8 && mesh.layers.every(layer =>
      layer.depthTest && layer.depthWrite && !layer.map && !layer.alphaMap && !layer.transparent && layer.opacity === 1),
    name + ': opaque depth-tested geometry, not textured cards: ' + mesh.name)
  }
  record(word.geometry === 'ExtrudeGeometry' && word.holes.length >= 4 &&
    word.holes.reduce((a,b) => a+b, 0) >= 2, name + ': missing extruded contours or counters')
  record(divider.geometry === 'TubeGeometry' && divider.length > 0 && divider.departure > .001,
    name + ': divider centerline is not a curve in world space')
  if (back) record(counts.visible === 0 && counts.outside === 0, name + ': mirrored ink behind the object')
  row.partial = counts.visible >= 24 && counts.blocked >= 24 && row.visible >= .05 && row.blocked >= .05
  return row
}

export function verifyWorld({ proof, record }) {
  assert.equal(proof.passes.length, 8)
  const front = proof.passes.slice(0, 6)
  for (const light of ['lit', 'shaded']) {
    const passes = front.filter(row => row.name.startsWith(light + '-'))
    assert.equal(passes.length, 3)
    record(passes.some(row => row.partial && row.counts.divider >= 24),
      light + ': require ≥24 px AND ≥5% of the isolated silhouette both visible and occluded, plus ≥24 divider pixels')
    record(passes.every(row => row.counts.visible >= 24 && row.centroid),
      light + ': no foreground word in a front view')
    record(new Set(passes.map(row => JSON.stringify(row.before.eye))).size === 3, light + ': distinct camera poses')
    record(new Set(passes.map(row => JSON.stringify(row.centroid))).size === 3, light + ': world type must move on screen')
  }
  for (let i = 0; i < 3; i++) {
    const lit = front[i], shaded = front[i+3]
    assert.deepEqual(lit.before.eye, shaded.before.eye)
    assert.deepEqual(lit.before.lens, shaded.before.lens)
    assert.notDeepEqual(lit.before.light, shaded.before.light)
    record(lit.luma > shaded.luma, lit.name + ': actual frame does not get darker')
    assert.deepEqual(lit.divider.path, shaded.divider.path)
  }
}
