import assert from 'node:assert/strict'
import { action } from './foundation-settings-proof.mjs'
import { annex } from './foundation-progress-wire.mjs'
import { atBarrier, checkAvailable, checkWait, fixed } from './foundation-boundary-audit.mjs'

export async function approach(control, stream) {
  const { focus, view, wait, take } = control
  await view(.5)
  await wait({ status: 'waiting', p: .2, bytes: 0 })
  await focus()
  const frame = await take('waiting', true, true)
  atBarrier(frame)
  checkWait(frame, stream.length, 0)
  assert.equal(frame.journey.direction, 1)
  assert.ok(frame.journey.blocked)
  assert.deepEqual(frame.residency.resident, ['lab'])
  return frame
}

async function center(control) {
  await control.focus()
  const box = await control.canvas.boundingBox()
  assert.ok(box && box.width > 0 && box.height > 0)
  return { x: box.x + box.width / 2, y: box.y + box.height * .72, step: box.height * .22 }
}

export async function keyHold(control) {
  const { page, next, view, wait, focus, take, begin, end, idle, proof } = control
  const stream = await next(annex.full)
  const first = await take('before', true)
  assert.equal(first.p, 0)
  const boundary = await approach(control, stream)
  await begin('giant-burst', true)
  const point = await center(control)
  await page.mouse.move(point.x, point.y)
  for (const y of [24000, 1499, 88888]) await page.mouse.wheel(0, y)
  await idle(120)
  fixed(boundary, await take('burst'))
  // The first reverse impulse must work without waiting for any payload.
  await begin('retreat')
  await page.keyboard.press('ArrowUp')
  await wait({ below: .2 })
  const reverse = await take('reverse')
  assert.ok(reverse.p < .2 && reverse.target < .2 && !reverse.journey.blocked)
  assert.equal(reverse.journey.loading.loaded, 0)
  await view(.5)
  await wait({ status: 'waiting', p: .2 })
  await focus()
  await begin('held-key', true)
  const received = Math.floor(stream.length * .417)
  stream.send(received)
  await wait({ status: 'waiting', bytes: received })
  const partial = await take('partial', true, true)
  fixed(boundary, partial)
  checkWait(partial, stream.length, received)
  assert.ok(partial.ambient > boundary.ambient, 'Ambient time remains independent of the camera hold')
  await page.keyboard.down('ArrowDown')
  await page.keyboard.down('ArrowDown')
  stream.send(stream.length)
  await wait({ status: 'available', p: .2 })
  await page.keyboard.down('ArrowDown')
  await page.keyboard.down('ArrowDown')
  await page.keyboard.up('ArrowDown')
  await idle(1000)
  const available = await take('available', true, true)
  fixed(boundary, available)
  checkAvailable(available)
  assert.ok(available.ambient > partial.ambient)
  assert.equal(available.journey.loading.percent, 100)
  await end()
  await begin('fresh-key')
  await page.keyboard.press('ArrowDown')
  await wait({ above: .2 })
  await view(.5)
  await wait({ p: .5, resident: ['lab', 'annex', 'detail'] })
  const entered = await take('entered', true)
  assert.notDeepEqual(entered.matrix, boundary.matrix)
  assert.notEqual(entered.picture.sha256, available.picture.sha256)
  proof.waitedBytes = { total: stream.length, received, displayed: partial.ui.value }
}

async function pointer(control, touch) {
  const { page } = control
  const point = await center(control)
  if (!touch) {
    const move = i => page.mouse.move(point.x, point.y - point.step * i, { steps: 3 })
    return {
      start: async () => { await move(0); await page.mouse.down() },
      move, up: () => page.mouse.up(), close: async () => {},
    }
  }
  const cdp = await page.context().newCDPSession(page)
  const send = (type, i) => cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: type === 'touchEnd' ? [] : [{ id: 7, x: point.x, y: point.y - point.step * i }],
  })
  return {
    start: () => send('touchStart', 0), move: i => send('touchMove', i),
    up: () => send('touchEnd'), close: () => cdp.detach(),
  }
}

async function drag(control, stream, boundary, touch) {
  const { begin, take, wait, idle } = control
  const device = await pointer(control, touch)
  const kind = touch ? 'touch' : 'pointer'
  try {
    await begin(kind + '-held', true)
    await device.start()
    await device.move(1)
    fixed(boundary, await take('old-' + kind))
    stream.send(stream.length)
    await wait({ status: 'available', p: .2 })
    await device.move(2)
    await device.up()
    await idle(150)
    const available = await take('available', true)
    fixed(boundary, available)
    checkAvailable(available)
    await begin(kind + '-new')
    await device.start()
    await device.move(1)
    await device.move(2)
    await device.up()
    await wait({ above: .2 })
    const fresh = await take('fresh-' + kind, true)
    assert.notDeepEqual(fresh.matrix, available.matrix)
  } finally { await device.close() }
}

export async function touchHold(control) {
  const stream = await control.next(annex.full)
  const edge = await approach(control, stream)
  await drag(control, stream, edge, true)
}

// A same-length bad payload exercises the actual integrity check, not a mock
// renderer exception or a second application fallback.
export async function failedNeighbor(control) {
  const { page, proof, begin, next, wait, take } = control
  const broken = await next(annex.full)
  const boundary = await approach(control, broken)
  await begin('failed-neighbor', true)
  broken.send(broken.length, true)
  await wait({ status: 'error', p: .2 })
  const error = await take('failed', true, true)
  fixed(boundary, error)
  assert.equal(error.journey.loading.phase, 'error')
  assert.equal(error.journey.loading.assets[0].status, 'failed')
  assert.ok(!error.residency.cachedHashes.includes(error.journey.loading.assets[0].hash))
  assert.deepEqual(error.residency.resident, ['lab'])
  const retry = action(page, 'retry-journey')
  await retry.focus()
  await page.keyboard.press('Enter')
  const stream = await next(annex.full)
  await wait({ status: 'waiting', p: .2, bytes: 0 })
  const reset = await take('retry')
  checkWait(reset, stream.length, 0)
  assert.ok(reset.journey.loading.generation > error.journey.loading.generation)
  assert.equal(reset.ui.focus, 'journey-status')
  fixed(boundary, reset)
  await drag(control, stream, reset, false)
  assert.equal(proof.requests.filter(url => url === annex.full).length, 2)
}

export async function reducedHold(control) {
  const { page, next, wait, take, begin } = control
  const stream = await next(annex.full)
  const boundary = await approach(control, stream)
  const button = page.locator('[data-viewpoint="0.5"]')
  assert.equal(await button.getAttribute('aria-disabled'), 'true')
  await begin('held-space', true)
  await button.focus()
  await page.keyboard.down('Space')
  stream.send(stream.length)
  await wait({ status: 'available', p: .2 })
  await page.keyboard.up('Space')
  const available = await take('available', true)
  fixed(boundary, available)
  checkAvailable(available)
  assert.equal(available.activeLoop, 0)
  assert.equal(available.ambient, boundary.ambient)
  await begin('fresh-space')
  await button.press('Space')
  await wait({ p: .5 })
  const fresh = await take('discrete', true)
  assert.equal(fresh.activeLoop, 0)
  assert.equal(fresh.ambient, boundary.ambient)
  assert.notDeepEqual(fresh.matrix, boundary.matrix)
}
