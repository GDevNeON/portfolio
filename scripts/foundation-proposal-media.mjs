import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import fs from 'node:fs/promises'
import { createReadStream } from 'node:fs'
import path from 'node:path'
import { appRoot, verifyManifest } from './foundation-manifest.mjs'
import { evidenceRoot } from './foundation-paths.mjs'
import { dossierRecords } from './foundation-registry.mjs'
import { assertClip, inspectVideo, labReference } from './foundation-lab-capture.mjs'
import { createSheetPage, saveSheet, saveOverview } from './foundation-proposal-sheet.mjs'

async function decodeStills({ frames, region }) {
  const images = {}
  const pair = []
  for (const [key, path] of Object.entries(frames)) {
    const response = await fetch(path, { cache: 'no-store' })
    if (!response.ok || !response.headers.get('content-type')?.startsWith('image/png')) {
      throw new Error(`${path} did not return a PNG (${response.status})`)
    }
    const bytes = await response.arrayBuffer()
    const digest = await crypto.subtle.digest('SHA-256', bytes)
    const sha256 = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('')
    const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }), { colorSpaceConversion: 'none' })
    const { width, height } = image
    const canvas = new OffscreenCanvas(width, height)
    const context = canvas.getContext('2d', { willReadFrequently: true })
    context.drawImage(image, 0, 0)
    image.close()
    const pixels = context.getImageData(0, 0, width, height).data
    let sum = 0, sq = 0, opaque = 0
    for (let offset = 0; offset < pixels.length; offset += 4) {
      const luma = .2126 * pixels[offset] + .7152 * pixels[offset + 1] + .0722 * pixels[offset + 2]
      sum += luma; sq += luma * luma
      if (pixels[offset + 3] > 250) opaque++
    }
    const count = width * height
    const stdDev = Math.sqrt(Math.max(0, sq / count - (sum / count) ** 2))
    images[key] = { path, sha256, bytes: bytes.byteLength, width, height, opaque: opaque / count, stdDev }
    if (key.startsWith('addition-')) pair.push(pixels)
  }
  if (!region) return { images }
  const { width, height } = images['addition-on']
  if (width !== images['addition-off'].width || height !== images['addition-off'].height) {
    throw new Error('On/off views have different dimensions')
  }
  let changed = 0, inside = 0
  const [on, off] = pair
  for (let offset = 0; offset < on.length; offset += 4) {
    const delta = Math.max(Math.abs(on[offset] - off[offset]),
      Math.abs(on[offset + 1] - off[offset + 1]), Math.abs(on[offset + 2] - off[offset + 2]))
    if (delta <= 8) continue
    changed++
    const x = (offset / 4 % width + .5) / width, y = (Math.floor(offset / 4 / width) + .5) / height
    if (x >= region.x && x <= region.x + region.width && y >= region.y && y <= region.y + region.height) inside++
  }
  return { images, difference: {
    changed, inside, fractionInside: changed ? inside / changed : 0, changedPixelRatio: changed / (width * height),
    threshold: 'max(abs(RGB on - RGB off)) > 8/255',
  } }
}

export function checkImage(actual, expected) {
  for (const field of ['path', 'sha256', 'bytes', 'width', 'height']) {
    if (expected[field] !== undefined) assert.equal(actual[field], expected[field], `${actual.path}: ${field}`)
  }
  assert.ok(actual.width >= 960 && actual.height >= 480, `${actual.path}: review resolution`)
  assert.ok(actual.opaque > .97 && actual.stdDev > 4, `${actual.path}: visible, non-uniform pixels`)
  if (expected.luma) {
    assert.ok(Math.abs(actual.stdDev - expected.luma.stdDev) < .05, `${actual.path}: sRGB luma matches original bytes`)
  }
}

export function checkDifference(id, difference, expected) {
  assert.ok(difference.inside > 100 && difference.inside <= difference.changed &&
    difference.changedPixelRatio > 0 && difference.changedPixelRatio < .75, `${id}: local, visible on/off difference`)
  // Ambient occlusion can scatter a few changed pixels beyond the silhouette.
  assert.ok(difference.inside / difference.changed >= .95, `${id}: feature region must contain the visible change`)
  assert.equal(difference.changed, expected.changedPixels, `${id}: decoded change agrees with Blender`)
  assert.ok(Math.abs(difference.changedPixelRatio - expected.changedPixelRatio) < .00001, `${id}: changed fraction`)
}

async function checkDccInputs(data) {
  const { sceneId: id, files, settings } = data
  const base = `art-source/proposals/${id}`
  const inputs = {}
  // Metadata is evidence, not a free-form list of disk paths to follow.
  const declared = files ? [
    ['blend', `${base}/proposal.blend`, `${base}/${files.source}`, files.blendHash],
    ['generator', `${base}/scene.py`, `${base}/${files.build}`, files.scriptHash],
    ['library', 'art-source/proposals/A06/pigment.py', path.posix.join(base, files.atelier), files.atelierHash],
  ] : [
    ['blend', `${base}/${id}.blend`, settings.source],
    ['generator', `${base}/scene.py`, settings.generator],
    ['library', 'art-source/proposals/A01/atelier.py', settings.library],
  ]
  for (const [role, expected, recorded, pin] of declared) {
    assert.equal(recorded, expected, `${id}: unexpected ${role} path`)
    const file = path.join(appRoot, expected)
    const stat = await fs.lstat(file)
    assert.ok(stat.isFile() && stat.size > 0)
    const hash = createHash('sha256')
    for await (const chunk of createReadStream(file, { highWaterMark: 1024 * 1024 })) hash.update(chunk)
    const sha256 = hash.digest('hex')
    if (files) assert.equal(sha256, pin, `${id}: ${role} changed since render`)
    inputs[role] = { path: expected, sha256, bytes: stat.size, pinnedByDcc: Boolean(files) }
  }
  return inputs
}

async function proposalMetadata(dossier) {
  const id = dossier.sceneId
  const file = `art-source/proposals/${id}/metadata.json`
  const bytes = await fs.readFile(path.join(appRoot, file))
  const data = JSON.parse(bytes.toString('utf8'))
  assert.equal(data.sceneId, id)
  assert.equal(data.sourceHash, dossier.sourceHash)
  assert.match(data.tool, /^Blender 5\.3/)
  assert.ok(data.method?.trim() && data.settings?.engine && data.feature?.trim())
  assert.ok(Number.isFinite(Date.parse(data.generatedAt)))
  assert.equal(data.approval?.status ?? data.approval, 'pending')
  assert.ok(['proposed', 'proposal'].includes(data.status))
  assert.ok(data.camera.side && data.camera.wide)
  if (!data.camera.addition) {
    assert.ok(data.camera['addition-on'])
    assert.deepEqual(data.camera['addition-on'], data.camera['addition-off'], `${id}: locked feature camera`)
  }
  const keys = ['side', 'wide', 'addition-on', 'addition-off']
  assert.deepEqual(Object.keys(data.images).sort(), [...keys].sort())
  const frames = {}
  for (const key of keys) {
    const image = data.images[key]
    frames[key] = `/foundation/review/proposals/${id}/${key}.png`
    assert.equal(image.path, frames[key])
    assert.match(image.sha256, /^[a-f0-9]{64}$/)
    assert.ok([image.width, image.height, image.bytes].every(n => Number.isSafeInteger(n) && n > 0))
    assert.ok(image.width > image.height)
    assert.ok(Number.isFinite(image.luma?.stdDev))
  }
  assert.equal(new Set(keys.map(key => data.images[key].sha256)).size, 4, `${id}: four unique images`)
  for (const proposal of dossier.extensionProposals) {
    const feature = proposal.kind === 'feature'
    assert.equal(proposal.media, frames[feature ? 'addition-on' : proposal.kind], `Bind ${proposal.id}`)
    assert.equal(proposal.before, feature ? frames['addition-off'] : null)
  }
  return { data, frames, metadata: { path: file, sha256: createHash('sha256').update(bytes).digest('hex') } }
}

async function visibleProposals(page, dossier) {
  const row = page.getByTestId('art-registry').locator(`details[data-scene-id="${dossier.sceneId}"]`)
  const summary = row.locator('summary.sceneTitle')
  if (!await row.evaluate(node => node.open)) await summary.click()
  for (const proposal of dossier.extensionProposals) {
    const panel = row.locator(`[data-proposal-id="${proposal.id}"][data-approval="pending"]`)
    await panel.waitFor({ state: 'visible' })
    const text = await panel.innerText()
    assert.match(text, /Chưa duyệt|Pending approval/i)
    for (const key of ['description', 'rationale', 'visibility']) {
      assert.ok(text.includes(proposal[key]), `Expose ${proposal.id}: ${key}`)
    }
    const paths = await panel.getByRole('link').evaluateAll(links => links.map(link => link.getAttribute('href')))
    assert.deepEqual(paths, [proposal.before, proposal.media].filter(Boolean), `Link ${proposal.id}`)
  }
  await summary.click()
}

async function checkScene(page, sheet, evidence, dossier, original, order) {
  const { data, frames, metadata } = await proposalMetadata(dossier)
  const dccInputs = await checkDccInputs(data)
  await visibleProposals(page, dossier)
  const feature = dossier.extensionProposals.find(item => item.kind === 'feature')
  const { images, difference } = await page.evaluate(decodeStills, { frames, region: feature.region })
  for (const key of Object.keys(frames)) checkImage(images[key], data.images[key])
  const id = dossier.sceneId
  checkDifference(id, difference, data.featureDifference)
  const comparison = await saveSheet(sheet, evidence, dossier, original, data, order)
  return {
    sceneId: id, source: original, sourceHash: dossier.sourceHash, comparison, metadata, dccInputs,
    tool: data.tool, method: data.method, generatedAt: data.generatedAt, settings: data.settings,
    camera: data.camera, feature: data.feature, images, difference,
    textSafeRegion: dossier.textSafeRegion, views: dossier.views,
    proposals: dossier.extensionProposals, approval: dossier.approval,
    status: 'proposed', runtimeClip: 'pending Phase 2',
  }
}

async function verifyLab(page) {
  const capture = await labReference()
  const stills = ['near-lit', 'near-shaded', 'far-lit', 'far-shaded']
  const frames = Object.fromEntries(stills.map(name => [name, `/foundation/review/lab/${name}.png`]))
  const { images } = await page.evaluate(decodeStills, { frames })
  for (const image of Object.values(images)) {
    const record = capture.media.stills.find(item => item.path === image.path)
    assert.ok(record)
    checkImage(image, record)
  }
  assert.equal(new Set(Object.values(images).map(image => image.sha256)).size, 4)
  const clips = []
  for (const label of ['before', 'after']) {
    const src = `/foundation/review/lab/${label}.webm`
    const record = capture.media.clips.find(item => item.path === src)
    assert.ok(record)
    const response = await page.request.get(new URL(src, page.url()).href)
    assert.equal(response.status(), 200)
    const bytes = await response.body()
    assert.equal(bytes.length, record.bytes)
    assert.equal(createHash('sha256').update(bytes).digest('hex'), record.sha256)
    const playback = await page.evaluate(inspectVideo, src)
    assertClip(playback)
    clips.push({ path: src, sha256: record.sha256, bytes: bytes.length, playback })
    await response.dispose()
  }
  assert.notEqual(clips[0].sha256, clips[1].sha256)
  return { receipt: capture.file, timestamp: capture.timestamp, buildIdentity: capture.buildIdentity, images, clips }
}

export async function checkProposals(page, url, evidence, receipt) {
  const { dossiers, manifest } = await dossierRecords()
  await page.goto(new URL('/foundation.html#art-registry', url).href, { waitUntil: 'domcontentloaded' })
  await page.getByTestId('art-registry').waitFor()
  await page.locator('[data-phase=ready]').waitFor()
  const result = { scenes: [], laboratory: await verifyLab(page) }
  receipt.proposalMedia = result
  const sheet = await createSheetPage(page, url)
  sheet.on('pageerror', error => receipt.errors.push(error.message))
  sheet.on('response', response => {
    if (response.status() >= 400) receipt.failedResponses.push({ url: response.url(), status: response.status() })
  })
  try {
    for (const [order, dossier] of dossiers.entries()) {
      result.scenes.push(await checkScene(page, sheet, evidence, dossier, manifest.sources[order], order))
    }
    const hashes = result.scenes.flatMap(scene => Object.values(scene.images).map(image => image.sha256))
    assert.equal(new Set(hashes).size, 36, 'Unique proposal media across nine scenes')
    result.overview = await saveOverview(sheet, evidence, result.scenes)
  } finally { await sheet.close() }
  await verifyManifest(manifest)
}

export async function writeProposalIndex(evidence, receipt) {
  assert.equal(receipt.status, 'complete')
  assert.equal(receipt.exitCode, 0)
  assert.equal(receipt.proposalMedia.scenes.length, 9)
  const root = evidenceRoot()
  const folder = path.relative(root, evidence).split(path.sep).join('/')
  const { scenes, overview, laboratory } = receipt.proposalMedia
  const index = {
    version: 1, phase: '01-03', status: receipt.status, exitCode: receipt.exitCode,
    timestamp: receipt.timestamp, completedAt: receipt.completedAt, receipt: `${folder}/receipt.json`,
    source: receipt.source.head, buildIdentity: receipt.buildIdentity,
    browser: receipt.browser, browserName: receipt.browserName, command: receipt.command,
    approval: 'pending Long', publication: 'local review only',
    limitations: [...receipt.limitations, 'DCC still proposals, not production scenes. Interactive world clips pending Phase 2.'],
    overview: `${folder}/${overview}`, laboratory,
    scenes: scenes.map(scene => ({ ...scene, comparison: `${folder}/${scene.comparison}` })),
  }
  const body = JSON.stringify(index, null, 2) + '\n'
  await fs.writeFile(path.join(evidence, 'art-proposal-index.json'), body, { flag: 'wx' })
  // Suites retain their own index. The canonical proposal proof stays tied to
  // the reviewed sheets unless a dedicated run certifies a new set of media.
  if (!process.argv.includes('--case')) return
  const latest = path.join(root, 'art-proposal-index.json')
  const fingerprints = item => [
    ...item.scenes.flatMap(scene => [scene.sourceHash, scene.metadata.sha256, ...Object.values(scene.images).map(img => img.sha256)]),
    ...Object.values(item.laboratory.images).map(img => img.sha256),
    ...item.laboratory.clips.map(clip => clip.sha256),
  ]
  try {
    assert.ok((await fs.lstat(latest)).isFile(), 'Refuse to replace a linked index')
    const previous = JSON.parse(await fs.readFile(latest, 'utf8'))
    assert.equal(previous.phase, index.phase)
    if (fingerprints(previous).join(',') === fingerprints(index).join(',')) return
  } catch (error) { if (error.code !== 'ENOENT') throw error }
  const temp = path.join(evidence, 'latest.tmp')
  await fs.writeFile(temp, body, { flag: 'wx' })
  await fs.rename(temp, latest)
}
