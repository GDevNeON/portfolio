import assert from 'node:assert/strict'
import { action, focused, settleLayout } from './foundation-settings-proof.mjs'
import { finishPaint } from './foundation-controls-visual.mjs'
import { verifyWorld, worldPass } from './foundation-reading-pixels.mjs'

export const identity = 'lab-vixie-crystal'
export const runtime = page => page.evaluate(() => {
  const d = window.__foundation.diagnostics()
  return Object.fromEntries([
    'anchorStudy','anchor','worldType','contextListeners','lastFailureReason','quality','mode','readingAnchor','cameraProgress','cameraTargetProgress',
    'cameraPose','cameraMatrix','projectionMatrix','cameraSeconds','worldLights','exposure','paused',
    'reducedMotion','ambientSeconds','ambientIntensity','lifecycle','generation','recoveryAttempts',
    'frameCount','resources','owners','activeRenderers','activeListeners','activeCallbacks','activeLoads',
    'memory','viewport','pendingQuality','qualityInFlight','inspectionTarget','inspectionDistance','inspectionLight',
  ].map(key => [key,d[key]]))
})

export async function tap(c, target) {
  if (c.options.touch) await target.tap()
  else await target.press('Enter')
}

// Independent projection, not projectAnchor() and not Vector3.project().
// The rigid world matrix columns give the camera axes; use their transpose
// to recover camera coordinates. LOS is a ray/triangle test over live vertices,
// including skinning. No reuse of the app's occlusion code or Three.Raycaster.
function project() {
  const r = window.__foundation, d = r.diagnostics(), a = d.anchor
  const { camera, lab } = r
  const world = a.world
  const axes = camera.matrixWorld.elements, lens = camera.projectionMatrix.elements
  const eye = axes.slice(12,15), direction = world.map((v,i) => v - eye[i])
  const view = [0,4,8].map(j => direction.reduce((sum,v,i) => sum + v * axes[j+i], 0))
  const clip = [0,1,2,3].map(j => lens[j+12] + view.reduce((sum,v,i) => sum + v * lens[j + 4*i], 0))
  const [nx,ny,nz] = clip.map(v => v / clip[3])
  const host = document.querySelector('.runtimeHost'), rect = host.getBoundingClientRect()
  const canvas = host.querySelector('canvas').getBoundingClientRect()
  const marker = document.querySelector('[data-testid=scene-anchor]')
  const dot = marker.getBoundingClientRect()
  const crystal = lab.root.getObjectByName('crystal_cluster')
  const local = crystal.worldToLocal(camera.position.clone().fromArray(world)).toArray()
  // Surveyed attachment point, including 12 mm of clearance over the facet.
  const sampled = crystal.getObjectByName('crystal_0').localToWorld(camera.position.clone()
    .set(.2069190611, 1.8120595676, .1918759792)).toArray()
  const error = Math.hypot(...sampled.map((v,i) => v-world[i]))
  const distance = Math.hypot(...direction), [dx,dy,dz] = direction.map(v => v/distance)
  let blocker = null, triangles = 0
  lab.root.traverseVisible(object => {
    if (!object.isMesh || !object.layers.test(camera.layers)) return
    const materials = Array.isArray(object.material) ? object.material : [object.material]
    const groups = object.geometry.groups
    const { attributes, index } = object.geometry
    const vertices = new Float64Array(attributes.position.count * 3)
    const tmp = camera.position.clone()
    for (let i = 0; i < attributes.position.count; i++) {
      object.getVertexPosition(i, tmp).applyMatrix4(object.matrixWorld).toArray(vertices, 3*i)
    }
    const point = i => 3 * (index ? index.getX(i) : i)
    const n = index?.count ?? attributes.position.count
    for (let i = 0; i + 2 < n; i += 3) {
      triangles++
      const a = point(i), b = point(i+1), c = point(i+2)
      const ex = vertices[b]-vertices[a], ey = vertices[b+1]-vertices[a+1], ez = vertices[b+2]-vertices[a+2]
      const fx = vertices[c]-vertices[a], fy = vertices[c+1]-vertices[a+1], fz = vertices[c+2]-vertices[a+2]
      const px = dy*fz-dz*fy, py = dz*fx-dx*fz, pz = dx*fy-dy*fx
      const det = ex*px+ey*py+ez*pz
      if (Math.abs(det) < 1e-10) continue
      const m = materials.length === 1 ? materials[0] : materials[groups.find(g => i >= g.start && i < g.start+g.count)?.materialIndex]
      // Respect the material's visibility and face selection (front/back/double).
      if (!m?.visible || (m.side === 0 && det < 0) || (m.side === 1 && det > 0)) continue
      const tx = eye[0]-vertices[a], ty = eye[1]-vertices[a+1], tz = eye[2]-vertices[a+2]
      const u = (tx*px+ty*py+tz*pz)/det
      if (u < 0 || u > 1) continue
      const qx = ty*ez-tz*ey, qy = tz*ex-tx*ez, qz = tx*ey-ty*ex
      const v = (dx*qx+dy*qy+dz*qz)/det
      if (v < 0 || u+v > 1) continue
      const hit = (fx*qx+fy*qy+fz*qz)/det
      if (hit >= camera.near * distance/(-view[2]) && hit < distance-.001 && (!blocker || hit < blocker.hit)) {
        blocker = { name: object.name, triangle: i/3, hit, gap: distance - hit }
      }
    }
  })
  const x = (nx+1) * host.clientWidth/2, y = (1-ny) * host.clientHeight/2
  const cssX = canvas.left + (nx+1) * canvas.width/2
  const cssY = canvas.top + (1-ny) * canvas.height/2
  const visible = marker.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) && dot.width > 0 && dot.height > 0
  return {
    source: d.anchor, id: marker.dataset.anchorId, object: crystal.name, local, sampled, error, eye, view, clip,
    camera: axes, projection: lens, quality: d.quality, progress: d.cameraProgress, direction, distance,
    inFrame: clip[3] > 0 && Math.max(Math.abs(nx), Math.abs(ny), Math.abs(nz)) <= 1,
    x,y, width:host.clientWidth, height:host.clientHeight, canvas:canvas.toJSON(), host:rect.toJSON(),
    projectedError: Math.max(Math.abs(x-a.x),Math.abs(y-a.y)),
    cssX, cssY, dot:dot.toJSON(), visible, flags:[marker.dataset.visible,marker.dataset.occluded],
    signal: marker.closest('[aria-hidden]')?.getAttribute('aria-hidden'), tabIndex: marker.tabIndex,
    guide:marker.querySelector('svg path:last-of-type')?.getAttribute('d'), pointer:getComputedStyle(marker).pointerEvents,
    worldType:d.worldType,
    delta: visible ? Math.max(Math.abs(dot.left + dot.width/2 - cssX), Math.abs(dot.top + dot.height/2 - cssY)) : null,
    triangles, blocker,
  }
}

export async function readAnchor({ page, proof, record }, label) {
  await settleLayout(page)
  const marker = await page.evaluate(project)
  proof.anchors.push({ label, ...marker })
  const a = marker.source
  assert.equal(a.id, identity)
  assert.equal(marker.id, identity)
  assert.equal(a.objectId, 'crystal_cluster')
  assert.equal(a.objectId, marker.object)
  assert.equal(a.meshId, 'crystal_0')
  assert.ok(Math.abs(a.depth+marker.view[2]) < .000001)
  assert.equal(marker.worldType?.text,'NeON')
  assert.equal(marker.worldType.threshold,.15)
  assert.equal(marker.worldType.visible,marker.worldType.facing > marker.worldType.threshold)
  assert.equal(marker.width, a.width)
  assert.equal(marker.height, a.height)
  record(marker.error <= .001, label + ': the reference point missed the crystal by ' + marker.error + ' m')
  record(marker.triangles > 100 && marker.projectedError <= 1, label + ': projection error ' + marker.projectedError)
  record(a.inFrame === marker.inFrame, label + ': frustum mismatch')
  record(a.occluded === (marker.inFrame && Boolean(marker.blocker)), label + ': line of sight mismatch ' + JSON.stringify(marker.blocker))
  record(marker.visible === a.visible && a.visible === (marker.inFrame && !marker.blocker),
    label + ': projected marker visibility')
  record(marker.flags[0] === String(a.visible) && marker.flags[1] === String(a.occluded), label + ': DOM flags')
  record(marker.signal === 'true' && marker.tabIndex < 0 && marker.pointer === 'none', label + ': decorative marker should not replace the reading control')
  if (a.visible) record(marker.visible && marker.delta <= 1, label + ': world to overlay error ' + marker.delta)
  return marker
}

export async function enterStudy(c) {
  const { page, proof } = c
  const controls = page.locator('details.labControls')
  const toggle = action(page, 'toggle-anchor')
  const before = proof.initial = await runtime(page)
  assert.ok(!before.anchorStudy && !before.anchor && before.lifecycle === 'ready')
  if (await toggle.evaluate(el => !!el.closest('details:not([open])'))) await tap(c, controls.locator('summary'))
  await tap(c, toggle)
  await page.waitForFunction(() => window.__foundation.diagnostics().anchorStudy && window.__foundation.diagnostics().anchor)
  await finishPaint(page)
  assert.equal(await toggle.getAttribute('aria-pressed'), 'true')
  assert.equal(await toggle.getAttribute('data-anchor-id'),identity)
  const on = proof.mounted = await runtime(page)
  assert.equal(on.owners,before.owners+1)
  assert.equal(on.resources,before.resources+4)
  await c.targets('anchor-tools','.anchorTools')
  await c.targets('reading-lead','.readingLead')
  const aperture = page.getByTestId('interactive-viewport')
  await aperture.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await settleLayout(page)
  await readAnchor(c, 'entered')
}

export async function position(c, progress) {
  const { page } = c
  if ((await runtime(page)).reducedMotion) await tap(c, page.locator('[data-viewpoint="' + progress + '"]'))
  else await page.locator('.studyTravel input[type=range]').fill(String(progress))
  await page.waitForFunction(value => {
    const d = window.__foundation.diagnostics()
    return d.mode === 'explore' && d.anchorStudy && d.cameraProgress === value && d.cameraTargetProgress === value
  }, progress)
  await page.getByTestId('interactive-viewport').evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await settleLayout(page)
}

export async function mapStudy(c) {
  const { page, proof, shot, record } = c
  proof.method = 'Native WebGL readPixels, four lab/word combinations, divider removed separately. ' +
    'One synchronous camera pose per group. Raw hashes: bottom-up RGBA8; opaque PNGs flipped vertically at 1:1. ' +
    'Mask: green visible, red blocked, blue ambiguous. Background retains the divider. ' +
    'Strong RGB delta >=8. Blocked: loss <=1 where an occluder differs >=8 from both text and background.'
  proof.passes = []
  await enterStudy(c)
  const lab = page.locator('details.labControls')
  if (!await lab.evaluate(el => el.open)) await lab.locator('summary').press('Enter')
  for (const light of ['lit','shaded']) {
    await lab.locator('select[aria-label="Ánh sáng"]').selectOption(light)
    await page.waitForFunction(v => window.__foundation.diagnostics().inspectionLight === v, light)
    for (const progress of [0,.12,.34]) {
      const name = light + '-' + Math.round(progress*100)
      await position(c, progress)
      const mark = await readAnchor(c, name)
      await shot(name)
      const pass = await worldPass(c, name)
      assert.deepEqual(pass.before.eye, mark.camera)
      assert.deepEqual(pass.before.lens, mark.projection)
      assert.ok(mark.worldType.visible && pass.before.enabled.every(Boolean))
      const start = pass.divider.path[0]
      record(start && Math.hypot(...start.map((v,i) => v-mark.sampled[i])) <= .001,
        name + ': the curved divider does not start on the crystal marker')
    }
  }
  for (const progress of [.68,1]) {
    const name = 'back-' + Math.round(progress*100)
    await position(c, progress)
    const mark = await readAnchor(c, name)
    record(!mark.worldType.visible, name + ': rear-facing word not hidden')
    await shot(name)
    await worldPass(c, name, true)
  }
  verifyWorld(c)
  record(proof.anchors.some(a => a.visible) && proof.anchors.some(a => !a.visible && a.inFrame && a.blocker),
    'Need a visible dot and an actual line-of-sight obstruction')
  const start = proof.anchors[0]
  record(proof.anchors.every(a => Math.hypot(...a.local.map((v,i) => v-start.local[i])) <= .001), 'Anchor slips on the crystal')
  record(proof.anchors.some(a => a.visible && Math.hypot(a.x-start.x, a.y-start.y) > 2), 'Projected marker did not move')
  const open = action(page, 'open-reading')
  await open.press('Enter')
  await page.locator('#reading-panel').waitFor()
  assert.ok(await focused(page.locator('#reading-heading')))
  await shot('reading-behind')
  assert.match(await page.getByTestId('reading-description').innerText(), /\S{2}/)
  assert.equal(await page.getByTestId('reading-source').getAttribute('href'), 'https://github.com/GDevNeON/Vixie')
  await page.keyboard.press('Escape')
  await page.locator('#reading-panel').waitFor({ state:'hidden' })
  assert.ok(await focused(open), 'Occluded marker must not hide or trap its control')
}
