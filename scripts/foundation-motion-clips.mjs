import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import path from 'node:path'
import { settleLayout } from './foundation-settings-proof.mjs'
import { camera, idle, inventory, legible, readyToRead, resting, settled, verifyOwner, visual, world } from './foundation-motion-observe.mjs'

const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const fps = 50, step = 1000 / fps, lead = 80, hold = 800

// Single-track WebM container, using the same cue/cluster convention as
// foundation-lab-capture. The media comes from the specimen, not the 3D lab.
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
    num('42f3', 8), text('4282', 'webm'), num('4287', 4), num('4285', 2))
  const duration = Buffer.alloc(8)
  duration.writeDoubleBE(frames.length * 1000 / fps)
  const info = element('1549a966', num('2ad7b1', 1000000), element('4489', duration),
    text('4d80', 'NeON 01-06'), text('5741', 'NeON 01-06 / WebCodecs'))
  // WebM Colour: SMPTE 170M matrix, broadcast range, sRGB transfer,
  // BT.709 primaries. These describe the I420 samples sent to WebCodecs.
  const colour = element('55b0', num('55b1', 6), num('55b9', 1), num('55ba', 13), num('55bb', 1))
  const tracks = element('1654ae6b', element('ae', num('d7', 1), num('73c5', 1), num('83', 1),
    num('9c', 0), text('86', 'V_VP8'), num('23e383', Math.round(1e9 / fps)),
    element('e0', num('b0', width), num('ba', height), colour)))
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

async function compress({ images, width, height, fps }) {
  const config = { codec: 'vp8', width, height, bitrate: 10000000, framerate: fps, latencyMode: 'realtime' }
  if (!(await VideoEncoder.isConfigSupported(config)).supported) throw Error('VP8 encoder unavailable')
  // A VideoFrame made directly from an RGB bitmap can be converted to
  // full-range YUV, which some VP8 players then expand a second time.
  // Encode explicit limited-range 601 samples; do not recolor the reference.
  const colorSpace = { matrix: 'smpte170m', primaries: 'bt709', transfer: 'iec61966-2-1', fullRange: false }
  if (width % 2 || height % 2) throw Error('I420 requires an even clip here')
  const canvas = document.createElement('canvas')
  canvas.width = width; canvas.height = height
  const ctx = canvas.getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' })
  function i420(bitmap) {
    ctx.drawImage(bitmap, 0, 0)
    const rgb = ctx.getImageData(0, 0, width, height).data
    const area = width * height
    const data = new Uint8Array(area * 3 / 2)
    let chroma = area
    for (let row = 0; row < height; row += 2) {
      for (let col = 0; col < width; col += 2) {
        const p = row * width + col
        let u = 0, v = 0
        for (const index of [p, p + 1, p + width, p + width + 1]) {
          const i = index * 4
          if (rgb[i + 3] !== 255) throw Error('Expected opaque DOM capture')
          const r = rgb[i], g = rgb[i + 1], b = rgb[i + 2]
          const y = .299 * r + .587 * g + .114 * b
          data[index] = 16 + Math.round(y * 219 / 255)
          u += (b - y) / (2 * (1 - .114))
          v += (r - y) / (2 * (1 - .299))
        }
        data[chroma] = 128 + Math.round(u * 224 / (4 * 255))
        data[chroma + area / 4] = 128 + Math.round(v * 224 / (4 * 255))
        chroma++
      }
    }
    return data
  }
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
    for (const [i, image] of images.entries()) {
      const bytes = Uint8Array.from(atob(image), char => char.charCodeAt(0))
      const png = await createImageBitmap(new Blob([bytes], { type: 'image/png' }))
      try {
        if (png.width !== width || png.height !== height) throw Error('Inconsistent region')
        const frame = new VideoFrame(i420(png), {
          format: 'I420', codedWidth: width, codedHeight: height, colorSpace,
          timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps),
        })
        try { encoder.encode(frame, { keyFrame: true }) } finally { frame.close() }
      } finally { png.close() }
      if (i % 6 === 5) await encoder.flush()
      if (failure) throw Error(failure)
    }
    await encoder.flush()
    if (failure) throw Error(failure)
    return { frames, colorSpace }
  } finally { if (encoder.state !== 'closed') encoder.close() }
}

// Seek the saved WebM through Chromium's native demuxer and decoder. Check
// both motion-relative positions and elapsed midpoint, which falls in rest.
async function decode({ encoded, references, times }) {
  const video = document.createElement('video')
  const url = URL.createObjectURL(new Blob([Uint8Array.from(atob(encoded), c => c.charCodeAt(0))], { type: 'video/webm' }))
  const wait = event => new Promise((resolve, reject) => {
    const ok = () => finish()
    const fail = () => finish(new Error('WebM decode ' + event + ': ' + video.error?.message))
    const timer = setTimeout(() => finish(new Error('WebM ' + event + ' timeout')), 12000)
    function finish(error) {
      clearTimeout(timer)
      video.removeEventListener(event, ok)
      video.removeEventListener('error', fail)
      if (error) reject(error)
      else resolve()
    }
    video.addEventListener(event, ok)
    video.addEventListener('error', fail)
  })
  try {
    const ready = wait('loadeddata')
    video.preload = 'auto'; video.muted = true; video.src = url
    await ready
    const width = video.videoWidth, height = video.videoHeight
    const canvas = document.createElement('canvas')
    canvas.width = width; canvas.height = height
    const g = canvas.getContext('2d', { willReadFrequently: true })
    const read = () => g.getImageData(0, 0, width, height).data
    const samples = []
    let previous
    for (const [name, ms] of Object.entries(times)) {
      const done = wait('seeked')
      video.currentTime = ms / 1000
      await done
      g.drawImage(video, 0, 0)
      const pixel = read()
      const image = ['start','movementMid','restEnd'].includes(name) ? canvas.toDataURL('image/png').split(',')[1] : null
      const target = await createImageBitmap(new Blob([Uint8Array.from(atob(references[name]), c => c.charCodeAt(0))], { type: 'image/png' }))
      try { g.drawImage(target, 0, 0) } finally { target.close() }
      const ref = read()
      let change = 0, low = 255, high = 0, error = 0, opaque = 0
      for (let i = 0; i < pixel.length; i += 4) {
        if (previous && Math.abs(previous[i + 1] - pixel[i + 1]) > 10) change++
        if (pixel[i + 3] === 255) opaque++
        low = Math.min(low, pixel[i + 1]); high = Math.max(high, pixel[i + 1])
        error += Math.abs(pixel[i] - ref[i]) + Math.abs(pixel[i + 1] - ref[i + 1]) + Math.abs(pixel[i + 2] - ref[i + 2])
      }
      const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', pixel)),
        byte => byte.toString(16).padStart(2, '0')).join('')
      samples.push({ name, at: video.currentTime, greenRange: high - low, opaque, change,
        decodedCorner: Array.from(pixel.slice(0, 3)), sourceCorner: Array.from(ref.slice(0, 3)),
        meanAbsoluteChannelError: error / (3 * width * height), rgbaSha256: hash, image })
      previous = pixel
    }
    return { duration: video.duration, width, height, paused: video.paused, samples }
  } finally { video.removeAttribute('src'); video.load(); URL.revokeObjectURL(url) }
}

async function readVideo(c, item, bytes, images) {
  const { evidence, page } = c
  const end = item.durationMs + lead
  const times = { start: 5, movementMid: lead + item.durationMs / 2 + 5, restStart: end + 5,
    clipMid: item.videoMs / 2, restEnd: item.videoMs - 10 }
  const references = Object.fromEntries(Object.entries(times).map(([key, ms]) =>
    [key, images[Math.min(images.length - 1, Math.floor(ms / step))]]))
  item.references = []
  for (const name of ['start', 'movementMid', 'restEnd']) {
    const image = Buffer.from(references[name], 'base64')
    const frame = item.source[Math.min(images.length - 1, Math.floor(times[name] / step))]
    const file = 'motion-' + item.durationMs + '-source-' + name + '.png'
    assert.equal(sha(image), frame.sha256)
    await writeFile(path.join(evidence, file), image, { flag: 'wx' })
    item.references.push({ file, sourceMs: frame.ms, sha256: frame.sha256 })
    c.proof.screens.push(file)
  }
  const data = item.decoded = await page.evaluate(decode, { encoded: bytes.toString('base64'), references, times })
  for (const sample of data.samples) {
    const png = sample.image
    delete sample.image
    if (!png) continue
    const frame = Buffer.from(png, 'base64')
    sample.file = 'motion-' + item.durationMs + '-decoded-' + sample.name + '.png'
    await writeFile(path.join(evidence, sample.file), frame, { flag: 'wx' })
    sample.pngSha256 = sha(frame)
    c.proof.screens.push(sample.file)
  }
  assert.equal(data.width, item.clip.width)
  assert.equal(data.height, item.clip.height)
  assert.ok(data.paused && Math.abs(data.duration * 1000 - item.videoMs) < 1)
  assert.equal(data.samples.length, 5)
  for (const sample of data.samples) {
    assert.ok(Math.abs(sample.at * 1000 - times[sample.name]) < 1)
    assert.equal(sample.opaque, data.width * data.height)
    assert.ok(sample.greenRange > 80 && sample.meanAbsoluteChannelError < 6, 'Decoded frame resembles corresponding DOM capture')
  }
  const [, middle, rest, half, last] = data.samples
  assert.ok(middle.change > 10 && rest.change > 10, 'Genuine movement in both halves')
  assert.equal(half.rgbaSha256, rest.rgbaSha256)
  assert.equal(last.rgbaSha256, rest.rgbaSha256)
  assert.ok(last.at - rest.at >= .7 && last.change === 0)
}

function clipFor(rect) {
  const x = Math.floor(rect.x), y = Math.floor(rect.y)
  return { x, y, width: 2 * Math.ceil((rect.x + rect.width - x) / 2), height: 2 * Math.ceil((rect.y + rect.height - y) / 2) }
}

// The controlled sampling pass is separate from all live-clock assertions.
// Replay the real DOM and seek ONLY the existing owner, never a substitute.
async function sampleClip(c, durationMs, reference) {
  const { page, evidence, proof } = c
  const item = { durationMs, leadMs: lead, fps, holdMs: hold, source: [], videoMs: lead + durationMs + hold }
  proof.clips.push(item)
  await page.locator('input[name=motion-duration][value="' + durationMs + '"]').check()
  await idle(page)
  await page.getByTestId('motion-composition').evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await settleLayout(page)
  const start = item.before = await visual(page)
  item.clip = clipFor(start.region)
  assert.ok(item.clip.x >= 0 && item.clip.y >= 0 && item.clip.x + item.clip.width <= 1280 && item.clip.y + item.clip.height <= 800)
  if (reference) {
    assert.deepEqual(item.clip, reference.clip, 'Identical clip across rhythms')
    for (const key of ['text', 'word', 'pathData', 'font', 'weight', 'theme', 'lang', 'fill', 'region', 'box']) {
      assert.deepEqual(start[key], reference.before[key], 'Same ' + key)
    }
  }
  assert.equal(start.duration, durationMs)
  const owner = item.owner = await page.evaluate(async () => {
    const a = window.__motionAudit
    a.button('replay-motion').click()
    await a.tick()
    const list = a.timeline('reveal')
    if (list.length !== 1) throw Error('Replay not available for sampling')
    list[0].pause(0, true)
    return a.pool()
  })
  verifyOwner(owner, 'reveal', durationMs)
  const images = []
  const shot = () => page.screenshot({ clip: item.clip, type: 'png', scale: 'css', animations: 'allow', timeout: 12000 })
  for (let ms = 0; ms <= lead + durationMs; ms += step) {
    const data = await page.evaluate(async ({ ms, last }) => {
      const a = window.__motionAudit
      const [timeline] = a.timeline('reveal')
      if (!timeline?.paused()) throw Error('Controlled owner disappeared')
      timeline.totalTime(ms / 1000, false)
      if (last) { await a.tick(); await a.tick() }
      return a.glyph()
    }, { ms, last: ms === lead + durationMs })
    legible(data, start)
    assert.deepEqual(clipFor(data.region), item.clip, 'Static crop without browser scroll')
    assert.equal(data.duration, durationMs)
    item.source.push({ ms, y: data.y, offset: data.offset, alpha: data.alpha, state: data.state, box: data.box })
    const png = await shot()
    item.source.at(-1).sha256 = sha(png)
    images.push(png.toString('base64'))
  }
  const first = item.source[0], middle = item.source[(lead + durationMs / 2) / step], last = item.source.at(-1)
  assert.ok(first.y === 3 && first.offset === 1 && last.y === 0 && last.offset === 0)
  assert.ok(middle.y > 0 && middle.y < 3 && middle.offset > 0 && middle.offset < 1)
  assert.ok(Math.abs(first.box.y - last.box.y - 3) < .05)
  assert.ok(item.source.every((frame, i, all) => frame.alpha === 1 && (!i ||
    (frame.offset <= all[i - 1].offset + .0001 && frame.y <= all[i - 1].y + .0001))))
  await page.evaluate(ms => new Promise(resolve => setTimeout(resolve, ms)), hold)
  item.held = await visual(page)
  settled(item.held)
  assert.deepEqual(item.held.box, last.box)
  assert.equal(sha(await shot()), last.sha256, 'DOM still matches after the real rest period')
  const { frames, colorSpace } = await page.evaluate(compress, { images, width: item.clip.width, height: item.clip.height, fps })
  item.encoding = { format: 'I420', colorSpace, codec: 'vp8' }
  assert.equal(frames.length, images.length)
  assert.ok(frames.every(frame => frame.key), 'Independently decodable VP8 samples')
  // Duplicate only the verified stationary final keyframe, with new PTS.
  while (frames.length < item.videoMs / step) frames.push({ ...frames.at(-1), timestamp: frames.length * step * 1000 })
  item.file = 'motion-' + durationMs + '.webm'
  const file = path.join(evidence, item.file)
  const encoded = encodeWebm({ ...item.clip, frames, fps })
  await writeFile(file, encoded, { flag: 'wx' })
  const saved = await readFile(file)
  item.bytes = saved.length; item.sha256 = sha(saved); item.frames = frames.length
  assert.equal(item.sha256, sha(encoded))
  try {
    await readVideo(c, item, saved, images)
  } catch (error) {
    // Keep the other two review clips if only the decoder or the decoded
    // fidelity check failed. File, live frame and geometry errors still abort.
    if (!/WebM (?:decode|(?:seeked|loadeddata) timeout)|Decoded frame resembles corresponding DOM capture/.test(error.message)) throw error
    item.decodeFailure = error.stack ?? error.message
  }
  resting(await inventory(page))
  camera(proof.origin, await world(page))
  return item
}

export async function motionClips(c) {
  const { page, proof } = c
  await readyToRead(page, proof)
  proof.method = 'Controlled Edge DOM samples of the live GSAP owner at 20 ms intervals; VP8 50 fps, no overlays. Not a real-time capture or performance measurement.'
  proof.clips = []
  for (const duration of [200, 320, 480]) await sampleClip(c, duration, proof.clips[0])
  assert.deepEqual(proof.clips.filter(item => item.decodeFailure).map(item => item.durationMs), [],
    'Every saved WebM must decode and match its original DOM frames')
}
