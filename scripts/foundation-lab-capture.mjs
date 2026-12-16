import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { appRoot, evidenceRoot } from './foundation-paths.mjs'

const folder = '/foundation/review/lab'

function description(name, bytes) {
  return { path: `${folder}/${name}`, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') }
}

function encodeWebm({ width, height, fps, frames }) {
  // One VP8 video track, millisecond timestamps. Give every keyframe
  // its own cluster and cue so the local review player can seek precisely.
  const uint = (value, length = Math.max(1, Math.ceil(Math.log2(value + 1) / 8))) => {
    const out = Buffer.alloc(length)
    out.writeUIntBE(value, 0, length)
    return out
  }
  const element = (id, ...items) => {
    const body = Buffer.concat(items)
    assert.ok(body.byteLength < 0x0fffffff)
    return Buffer.concat([Buffer.from(id, 'hex'), uint(0x10000000 + body.length, 4), body])
  }
  const num = (id, value) => element(id, uint(value))
  const text = (id, value) => element(id, Buffer.from(value))
  assert.ok(frames.length && frames[0].key)
  const header = element('1a45dfa3', num('4286', 1), num('42f7', 1), num('42f2', 4),
    num('42f3', 8), text('4282', 'webm'), num('4287', 2), num('4285', 2))
  const duration = Buffer.alloc(8)
  duration.writeDoubleBE(frames.length * 1000 / fps)
  const info = element('1549a966', num('2ad7b1', 1000000), element('4489', duration),
    text('4d80', 'NeON Lab 1'), text('5741', 'NeON Lab 1 / WebCodecs'))
  const tracks = element('1654ae6b', element('ae', num('d7', 1), num('73c5', 1), num('83', 1),
    num('9c', 0), text('86', 'V_VP8'), num('23e383', Math.round(1e9 / fps)),
    element('e0', num('b0', width), num('ba', height))))
  const groups = []
  for (const [i, frame] of frames.entries()) {
    const timestamp = Math.round(frame.timestamp / 1000)
    assert.equal(timestamp, Math.round(i * 1000 / fps))
    if (frame.key) groups.push({ timestamp, blocks: [] })
    const group = groups.at(-1)
    const block = Buffer.from([0x81, 0, 0, frame.key ? 0x80 : 0])
    block.writeInt16BE(timestamp - group.timestamp, 1)
    group.blocks.push(element('a3', block, Buffer.from(frame.bytes, 'base64')))
  }
  const clusters = groups.map(group => element('1f43b675', num('e7', group.timestamp), ...group.blocks))
  function cues(offset) {
    return element('1c53bb6b', ...groups.map((group, index) => {
      const position = offset
      offset += clusters[index].length
      return element('bb', num('b3', group.timestamp),
        element('b7', num('f7', 1), element('f1', uint(position, 4))))
    }))
  }
  const index = cues(info.length + tracks.length + cues(0).length)
  return Buffer.concat([header, element('18538067', info, tracks, index, ...clusters)])
}

async function renderOrbit({ start, end, fps, count }) {
  const runtime = window.__foundation
  const canvas = document.querySelector('.runtimeHost canvas')
  const config = { codec: 'vp8', width: canvas.width, height: canvas.height, bitrate: 4800000, framerate: fps }
  if (!(await VideoEncoder.isConfigSupported(config)).supported) throw new Error('VP8 encoder unavailable')
  const frames = []
  let failure
  const encoder = new VideoEncoder({
    output(chunk) {
      const data = new Uint8Array(chunk.byteLength)
      chunk.copyTo(data)
      let raw = ''
      for (let i = 0; i < data.length; i += 16000) raw += String.fromCharCode(...data.subarray(i, i + 16000))
      frames.push({ timestamp: chunk.timestamp, key: chunk.type === 'key', bytes: btoa(raw) })
    },
    error(error) { failure = error.message },
  })
  try {
    encoder.configure(config)
    // Sample the real controller at the lab's 0.025 half-turns/s. No live
    // animation or motion timer: rendering cost cannot change the camera path.
    for (let i = 0; i < count; i++) {
      const progress = start + (end - start) * i / (count - 1)
      runtime.setView(progress)
      const frame = new VideoFrame(canvas, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) })
      try { encoder.encode(frame, { keyFrame: i % fps === 0 }) } finally { frame.close() }
      if (i % 8 === 7) await encoder.flush()
      if (failure) throw new Error(failure)
    }
    await encoder.flush()
    if (failure) throw new Error(failure)
    return { width: canvas.width, height: canvas.height, frames, fps }
  } finally {
    if (encoder.state !== 'closed') encoder.close()
  }
}

export async function inspectVideo(encoded) {
  const video = document.createElement('video')
  const url = encoded.startsWith('/') ? encoded : URL.createObjectURL(new Blob([Uint8Array.from(atob(encoded), c => c.charCodeAt(0))], { type: 'video/webm' }))
  const awaitEvent = event => new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error(`Video ${event} timeout`)), 12000)
    video.addEventListener(event, () => { clearTimeout(timeout); resolve() }, { once: true })
    video.addEventListener('error', () => { clearTimeout(timeout); reject(new Error('Video decode error')) }, { once: true })
  })
  try {
    const loaded = awaitEvent('loadeddata')
    video.muted = true
    video.preload = 'auto'
    video.src = url
    await loaded
    const c = document.createElement('canvas')
    c.width = 320; c.height = 180
    const ctx = c.getContext('2d', { willReadFrequently: true })
    const samples = []
    let previous
    for (const time of [0.05, video.duration / 2, video.duration - 0.08]) {
      const frame = awaitEvent('seeked')
      video.currentTime = time
      await frame
      ctx.drawImage(video, 0, 0, c.width, c.height)
      const pixels = ctx.getImageData(0, 0, c.width, c.height).data
      let delta = 0, min = 255, max = 0
      for (let i = 0; i < pixels.length; i += 4) {
        const green = pixels[i + 1]
        min = Math.min(min, green); max = Math.max(max, green)
        if (previous && Math.abs(green - previous[i + 1]) > 8) delta++
      }
      samples.push({ time, range: max - min, changedPixels: delta })
      previous = pixels
    }
    return { duration: video.duration, width: video.videoWidth, height: video.videoHeight, paused: video.paused, samples }
  } finally {
    video.removeAttribute('src')
    video.load()
    if (url.startsWith('blob:')) URL.revokeObjectURL(url)
  }
}

export function assertClip(stats) {
  assert.ok(Math.abs(stats.duration - 3) < 0.045, 'Three-second finite duration')
  assert.equal(stats.paused, true, 'No autoplay')
  assert.ok(stats.width >= 960 && stats.height >= 540)
  assert.equal(stats.samples.length, 3, 'Decode and seek at the beginning, middle and end')
  assert.ok(stats.samples.every((frame, index) => frame.time >= 0 && frame.time < stats.duration &&
    (index === 0 || frame.time > stats.samples[index - 1].time)), 'Ordered frame timestamps')
  assert.ok(stats.samples.every(frame => frame.range > 25), 'Visible laboratory in every sampled frame')
  assert.ok(stats.samples.slice(1).every(frame => frame.changedPixels > 100), 'Slow orbit changes decoded frames')
}

export async function labReference(skip) {
  const root = evidenceRoot()
  const runs = (await fs.readdir(path.join(root, '01-03'))).filter(name => name.endsWith('-capture-lab')).sort().reverse()
  for (const run of runs) {
    if (path.join(root, '01-03', run) === skip) continue
    const file = `01-03/${run}/receipt.json`
    const proof = JSON.parse(await fs.readFile(path.join(root, file), 'utf8'))
    if (proof.status === 'complete' && proof.exitCode === 0 && proof.labCapture) {
      return { file, timestamp: proof.timestamp, buildIdentity: proof.buildIdentity, media: proof.labCapture }
    }
  }
  throw new Error('Missing successful --case capture-lab receipt; restore the corresponding evidence before verification')
}

export async function captureLab(page, url, receipt, evidence, refreshStills = false) {
  const prior = refreshStills ? await labReference(evidence) : null
  const out = path.join(appRoot, 'public', folder)
  const sample = 0.075
  await page.setViewportSize({ width: 1360, height: 1500 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto(new URL('/foundation.html', url).href, { waitUntil: 'domcontentloaded' })
  await page.locator('[data-phase=ready]').waitFor()
  await page.locator('.labControls > summary').click()
  const stats = () => page.evaluate(() => window.__foundation.diagnostics())
  const lab = await stats()
  assert.equal(lab.quality, 'full')
  assert.equal(lab.labStats.meshes, 17)
  assert.equal(lab.orbiting, false)
  const choose = value => page.locator(`.labControls select:has(option[value="${value}"])`).selectOption(value)
  await choose('crystal_cluster')
  await page.evaluate(progress => window.__foundation.setView(progress), sample)
  const files = new Map()
  const media = { target: 'crystal_cluster', study: 'Full PBR laboratory, not a completed scene', progress: sample, stills: [], clips: [] }
  for (const distance of ['near', 'far']) {
    await choose(distance)
    for (const light of ['lit', 'shaded']) {
      await choose(light)
      const state = await stats()
      assert.equal(state.inspectionTarget, media.target)
      assert.equal(state.inspectionDistance, distance)
      assert.equal(state.inspectionLight, light)
      assert.equal(state.cameraProgress, sample)
      const name = `${distance}-${light}.png`
      // Capture the drawing buffer in the same task as the draw, before WebGL
      // discards it. A DOM screenshot rounds fractional CSS edges outward.
      const frame = await page.evaluate(progress => {
        window.__foundation.setView(progress)
        const canvas = document.querySelector('.runtimeHost canvas')
        return { data: canvas.toDataURL('image/png').split(',')[1], width: canvas.width, height: canvas.height }
      }, sample)
      const png = Buffer.from(frame.data, 'base64')
      const { width, height } = frame
      assert.equal(png.readUInt32BE(16), width)
      assert.equal(png.readUInt32BE(20), height)
      assert.ok(png.length > 20000, 'Lab drawing buffer has visible content')
      files.set(name, png)
      media.stills.push({ ...description(name, png), width, height, distance, light, pose: state.cameraPose })
    }
  }
  assert.equal(new Set(media.stills.map(s => s.sha256)).size, 4, 'Four distinct real renders')
  assert.deepEqual(media.stills[0].pose, media.stills[1].pose)
  assert.deepEqual(media.stills[2].pose, media.stills[3].pose)
  await choose('near')
  await choose('lit')
  for (const [label, start, end] of [['before', 0, sample], ['after', sample, 0.15]]) {
    const options = { start, end, fps: 24, count: 72 }
    const name = `${label}.webm`
    let bytes
    if (prior) {
      const clip = prior.media.clips.find(item => item.path === `${folder}/${name}`)
      assert.ok(clip)
      bytes = await fs.readFile(path.join(out, name))
      assert.equal(description(name, bytes).sha256, clip.sha256, 'Refuse to reuse modified lab video')
      for (const key of Object.keys(options)) assert.equal(options[key], clip[key])
    } else {
      const recording = await page.evaluate(renderOrbit, options)
      assert.equal(recording.frames.length, options.count)
      bytes = encodeWebm(recording)
    }
    const verification = await page.evaluate(inspectVideo, bytes.toString('base64'))
    assertClip(verification)
    assert.ok(media.stills.every(item => item.width === verification.width && item.height === verification.height))
    files.set(name, bytes)
    media.clips.push({ ...description(name, bytes), ...options, codec: 'VP8', distance: 'near', light: 'lit', verification })
  }
  await fs.mkdir(out, { recursive: true })
  assert.equal(await fs.realpath(out), out, 'No linked lab directory')
  const existing = await fs.readdir(out)
  const updates = new Map()
  for (const [name, bytes] of files) {
    if (!existing.includes(name)) { assert.ok(!prior, 'Missing original lab file'); continue }
    const local = path.join(out, name)
    assert.ok((await fs.lstat(local)).isFile())
    const before = await fs.readFile(local)
    if (before.equals(bytes)) continue
    const original = prior?.media.stills.find(item => item.path === `${folder}/${name}`)
    assert.equal(original?.sha256, description(name, before).sha256, `${name} changed; review before replacing`)
    await fs.writeFile(path.join(evidence, 'prior-' + name), before, { flag: 'wx' })
    updates.set(name, bytes)
  }
  if (prior) media.reusedClipsFrom = prior.file
  for (const [name, bytes] of files) {
    if (!existing.includes(name)) await fs.writeFile(path.join(out, name), bytes, { flag: 'wx' })
    if (updates.has(name)) {
      const tmp = path.join(evidence, name + '.tmp')
      await fs.writeFile(tmp, bytes, { flag: 'wx' })
      await fs.rename(tmp, path.join(out, name))
    }
  }
  receipt.labCapture = media
}
