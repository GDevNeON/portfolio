import assert from 'node:assert/strict'
import { action, choose, closeSettings, openSettings, selectQuality, waitForQuality } from './foundation-settings-proof.mjs'
import { annex, full } from './foundation-progress-wire.mjs'
import { checkAvailable, checkWait, fixed, low } from './foundation-boundary-audit.mjs'
import { approach } from './foundation-boundary-gestures.mjs'

const owners = frame => [...frame.residency.resident].sort()
const count = (proof, url) => proof.requests.filter(request => request === url).length

async function reconnect(control, before) {
  const { page, proof, take } = control
  const session = await page.context().newCDPSession(page)
  proof.connection = []
  try {
    await session.send('Network.enable')
    for (const offline of [true, false]) {
      // Exercise native navigator events only, not an actual service outage.
      // All required data is already present; neither signal is a command.
      await session.send('Network.overrideNetworkState', {
        offline, latency: 0, downloadThroughput: -1, uploadThroughput: -1,
      })
      await page.waitForFunction(value => navigator.onLine === value, !offline, { timeout: 5000 })
      const frame = await take(offline ? 'offline-signal' : 'online-signal')
      fixed(before, frame)
      proof.connection.push({ online: frame.ui.online, at: frame.at, p: frame.p, target: frame.target })
    }
  } finally { await session.detach() }
}

async function roundTrip(control, budget) {
  const { page, proof, focus, canvas, begin, idle, take, wait, view, size, arm, release } = control
  await view(.5)
  await wait({ status: 'available', p: .2, resident: ['lab', 'annex', 'detail'] })
  const warmed = await take('adjacent', true)
  checkAvailable(warmed)
  await view(.5)
  await wait({ p: .5, status: 'ready' })
  const overlap = await take('overlap', true)
  assert.deepEqual(owners(overlap), ['annex', 'detail', 'lab'])
  assert.ok(overlap.owners > proof.frames.before.owners)
  await view(1)
  await wait({ p: 1, parked: 'lab', resident: ['annex', 'detail'], absent: ['lab'], bytes: size(full), cache: budget })
  const far = await take('annex', true)
  assert.deepEqual(owners(far), ['annex', 'detail'])
  assert.ok(far.owners < overlap.owners && far.resources < overlap.resources)
  assert.ok(far.memory.geometries < overlap.memory.geometries, 'GPU geometry retired, not just hidden')
  assert.ok(far.journey.loading.assets[0].fromCache)
  assert.equal(far.journey.loading.assets[0].receivedBytes, 0)
  assert.equal(count(proof, full), 1)

  // Delay only the result of re-hashing the resident bytes on re-entry.
  await arm('return-to-lab', full)
  await view(.5)
  await wait({ status: 'waiting', p: .8, held: 'return-to-lab' })
  await focus()
  const edge = await take('return-wait', true, true)
  assert.equal(edge.journey.direction, -1)
  checkWait(edge, size(full), size(full))
  assert.deepEqual(owners(edge), ['annex', 'detail'])
  await begin('return-wheel', true)
  await page.evaluate(() => window.__boundaryAudit.wheels(-1600))
  try {
    await release('return-to-lab')
    await wait({ p: .8, status: 'available' })
    await idle(130)
  } finally {
    await page.evaluate(() => window.__boundaryAudit.stopWheels())
  }
  const available = await take('return-available', true, true)
  checkAvailable(available)
  fixed(edge, available)
  assert.deepEqual(owners(available), ['annex', 'detail', 'lab'])
  await reconnect(control, available)
  await idle(240)
  fixed(edge, await take('settled-return'))
  await begin('fresh-reverse')
  const bounds = await canvas.boundingBox()
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)
  await page.mouse.wheel(0, -135)
  await wait({ below: .8 })
  const moving = await take('fresh-reverse')
  assert.ok(moving.p < .8 && moving.target < .8)
  assert.notDeepEqual(moving.matrix, edge.matrix)
  await view(0)
  await wait({ p: 0, parked: 'annex', resident: ['lab'], absent: ['annex', 'detail'], bytes: size(annex.full), cache: budget })
  const home = await take('returned', true)
  assert.deepEqual(owners(home), ['lab'])
  assert.equal(home.owners, proof.frames.before.owners)
  assert.equal(home.resources, proof.frames.before.resources)
  assert.equal(home.memory.geometries, proof.frames.before.memory.geometries)
  assert.equal(home.residency.cacheBytes, budget)
  assert.equal(count(proof, full), 1)
  assert.equal(count(proof, annex.full), 1)
  assert.equal(count(proof, annex.detail), 1)
  await action(page, 'toggle-journey').click()
  await wait({ off: true })
  const restored = await take('restored')
  fixed(proof.frames.initial, restored)
  assert.equal(restored.quality, 'full')
  assert.ok(restored.ambient > proof.frames.initial.ambient)
}

export async function prefetch(control) {
  const { proof, take, wait, size } = control
  const remaining = size(annex.full) + size(annex.detail)
  const budget = size(full) + remaining
  await wait({ p: 0, parked: 'annex', bytes: size(annex.full), cache: budget, resident: ['lab'], absent: ['annex', 'detail'] })
  const before = await take('before', true, true)
  assert.equal(before.residency.cacheBytes, budget)
  assert.equal(before.residency.cachedHashes.length, 3)
  assert.equal(before.residency.peakTransfers, 2)
  assert.equal(before.owners, proof.frames.initial.owners)
  assert.equal(before.resources, proof.frames.initial.resources)
  assert.equal(before.memory.geometries, proof.frames.initial.memory.geometries)
  const bytes = proof.http.reduce((sum, record) => sum + record.released, 0)
  proof.prefetch = { remaining, bytes, fraction: bytes / remaining, gpu: owners(before) }
  assert.equal(bytes, remaining, 'Selected quality and optional detail transferred before first step')
  assert.deepEqual([...proof.requests].sort(), [full, annex.full, annex.detail].sort())
  await roundTrip(control, budget)
}

export async function qualityRace(control) {
  const { page, proof, take, wait, begin, next, arm, release, view } = control
  const stream = await next(annex.full)
  const edge = await approach(control, stream)
  await begin('quality-held', true)
  await arm('obsolete-full', annex.full)
  stream.send(stream.length)
  await wait({ held: 'obsolete-full', p: .2, bytes: stream.length })
  const verifying = await take('held-integrity')
  assert.equal(verifying.journey.loading.step, 'verify')
  fixed(edge, verifying)

  // Select low through the real preference controls while full is still
  // verifying. The response may outlive cancellation, but may never commit.
  await openSettings(page)
  await selectQuality(page, 'low')
  await closeSettings(page)
  await wait({ quality: 'low', p: .2, status: 'available', resident: ['lab', 'annex', 'detail'] })
  const selected = await take('low-active', true)
  fixed(edge, selected)
  assert.equal(selected.journey.loading.assets[0].url, annex.low)
  assert.ok(selected.journey.loading.generation > verifying.journey.loading.generation)
  await release('obsolete-full')
  const late = await take('late-full')
  fixed(edge, late)
  assert.equal(late.quality, 'low')
  assert.equal(late.residency.quality, 'low')
  assert.equal(late.residency.generation, selected.residency.generation)
  assert.ok(!late.residency.cachedHashes.includes(verifying.journey.loading.assets[0].hash))
  assert.equal(late.journey.loading.assets[0].url, annex.low)
  assert.equal(late.qualityError, null)

  // A second race targets the active study itself. Quick re-selection of
  // the current quality must cancel the operation without shifting the view.
  await arm('cancel-promotion', full)
  await openSettings(page)
  await choose(page, 'quality', 'full')
  await wait({ held: 'cancel-promotion', p: .2 })
  const pending = await take('pending-full')
  assert.equal(pending.pending, 'full')
  assert.equal(pending.ui.percent, undefined, 'No old percentage while changing variants')
  fixed(late, pending)
  await choose(page, 'quality', 'low')
  await release('cancel-promotion')
  await waitForQuality(page, 'low')
  await closeSettings(page)
  const cancelled = await take('cancelled-full')
  fixed(edge, cancelled)
  assert.equal(cancelled.quality, 'low')
  assert.equal(cancelled.pending, null)
  assert.equal(cancelled.qualityError, null)
  assert.deepEqual(owners(cancelled), ['annex', 'detail', 'lab'])
  assert.equal(cancelled.owners, selected.owners)
  assert.equal(cancelled.resources, selected.resources)

  await begin('quality-crossing')
  await view(1)
  await wait({ p: 1, quality: 'low', absent: ['lab'], resident: ['annex', 'detail'] })
  const entered = await take('low-annex', true)
  assert.equal(entered.residency.quality, 'low')
  assert.notDeepEqual(entered.matrix, edge.matrix)
  assert.deepEqual([...proof.requests].sort(), [full, low, annex.full, annex.low, annex.detail].sort())
}
