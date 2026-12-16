import assert from 'node:assert/strict'
import {
  action, choose, closeSettings, defaults, focused, motionDescription, openSettings, panel, radio, samePool, sameWorld, saved,
  selectQuality, settleLayout, waitForQuality,
} from './foundation-settings-proof.mjs'

const lowAsset = '**/foundation/lab/lab-low.glb'
const readingTrigger = 'open-reading-settings'

function unchangedFull(original, sample) {
  sameWorld(original, sample)
  samePool(original, sample)
  assert.equal(sample.quality, 'full')
  assert.equal(sample.triangles, original.triangles)
  assert.equal(sample.bytes, original.bytes)
  assert.ok(sample.paused && !sample.activeLoop)
}

async function cancelPending({ page, take, image, proof }, original) {
  // Hold the actual HTTP request. No sleeps or assumptions about decode time.
  const started = page.waitForRequest(lowAsset, { timeout: 20000 }).catch(error => error)
  const release = Promise.withResolvers()
  const done = Promise.withResolvers()
  const transaction = proof.rapid = { choices: ['full', 'low', 'full'], failures: [] }
  const onFailure = request => {
    if (request.url().endsWith('/lab-low.glb')) transaction.failures.push(request.failure()?.errorText)
  }
  page.on('requestfailed', onFailure)
  await page.route(lowAsset, async route => {
    await release.promise
    try {
      await route.continue()
      done.resolve()
    } catch (error) {
      done.resolve(String(error))
    }
  }, { times: 1 })
  try {
    await choose(page, 'quality', 'low')
    const request = await started
    if (request instanceof Error) throw request
    transaction.path = new URL(request.url()).pathname
    const pending = await take('rapid-pending')
    unchangedFull(original, pending)
    assert.equal(pending.pendingQuality, 'low')
    assert.equal(pending.qualityInFlight, 1)
    assert.equal(await panel(page).getByTestId('quality-status').getAttribute('data-state'), 'pending')
    assert.deepEqual(await saved(page), defaults)
    await image('quality-pending')
    await choose(page, 'quality', 'full')
    await page.waitForFunction(() => window.__foundation.diagnostics().pendingQuality === null)
    release.resolve()
    const error = await done.promise
    if (error) assert.match(error, /aborted|cancelled/i)
    await waitForQuality(page, 'full')
    await settleLayout(page)
    const stable = await take('rapid-released')
    unchangedFull(original, stable)
    assert.equal(stable.qualityError, null)
    assert.equal(stable.qualityInFlight, 0)
    assert.ok(await focused(radio(page, 'quality', 'full')))
    assert.deepEqual(await saved(page), defaults)
    assert.ok(transaction.failures.every(reason => reason === 'net::ERR_ABORTED'))
  } finally {
    release.resolve()
    page.off('requestfailed', onFailure)
  }
}

async function failReplacement({ page, take, image, proof }, original) {
  // HTTP success but a deliberately corrupt GLB. Keep monitoring all HTTP/JS
  // errors so a separate failure cannot be hidden by the injection.
  await page.route(lowAsset, route => route.fulfill({
    status: 200, contentType: 'model/gltf-binary', body: Buffer.from('Not a binary glTF'),
  }), { times: 1 })
  await choose(page, 'quality', 'low')
  await waitForQuality(page, 'full', true)
  const status = panel(page).getByTestId('quality-status')
  assert.equal(await status.getAttribute('data-state'), 'error')
  proof.qualityFailure = { injected: 'HTTP 200 with invalid GLB bytes', notice: (await status.innerText()).trim() }
  assert.match(proof.qualityFailure.notice, /không/i)
  assert.ok(await radio(page, 'quality', 'full').isChecked())
  assert.ok(await focused(radio(page, 'quality', 'low')))
  const failed = await take('swap-failed')
  await motionDescription(page, failed)
  unchangedFull(original, failed)
  assert.deepEqual(await saved(page), defaults)
  await image('quality-failed')
  await closeSettings(page)

  // A ready label alone is insufficient: operate the still-visible old model.
  await action(page, 'pause').click()
  await page.getByRole('slider', { name: 'Góc nhìn', exact: true }).fill('0.57')
  await action(page, 'pause').click()
  const usable = await take('old-scene-usable')
  assert.equal(usable.quality, 'full')
  assert.equal(usable.triangles, original.triangles)
  assert.notDeepEqual(usable.cameraMatrix, failed.cameraMatrix)
  assert.ok(usable.paused && usable.cameraProgress > 0)
}

async function openReading({ page, take, image }) {
  const projects = page.locator('header a[href="#projects"]')
  await projects.focus()
  await page.keyboard.press('Enter')
  await page.locator('main[data-mode=reading][data-reading-anchor="projects"]').waitFor()
  const trigger = action(page, readingTrigger)
  await trigger.scrollIntoViewIfNeeded()
  await settleLayout(page)
  const reading = await take('reading-before-settings')
  await image('reading-before-settings')
  assert.ok(reading.scrollY > 0 && reading.anchorTop >= -2 && reading.anchorTop < reading.viewportSize[1])
  await openSettings(page, readingTrigger)
  return reading
}

async function preserveReading(p) {
  const { page, take, image } = p
  const original = await openReading(p)
  const record = async id => {
    await settleLayout(page)
    const d = await take(id)
    assert.ok(d.paused && !d.activeLoop)
    sameWorld(original, d, { reading: true })
    samePool(original, d)
    return d
  }
  await selectQuality(page, 'low')
  const low = await record('reading-low')
  assert.ok(low.triangles < original.triangles && low.bytes < original.bytes)
  assert.equal(low.qualityError, null)
  assert.deepEqual(await saved(page), { ...defaults, quality: 'low' })
  await choose(page, 'theme', 'dark')
  assert.equal((await record('reading-dark')).theme, 'dark')
  await choose(page, 'locale', 'en')
  assert.equal((await record('reading-en')).locale, 'en')
  await image('reading-low-en')
  for (const [width, height] of [[390, 844], [844, 390], [1280, 900]]) {
    await page.setViewportSize({ width, height })
    const frame = await record('reading-' + width)
    assert.deepEqual(frame.viewportSize, [width, height])
    assert.ok(await focused(radio(page, 'locale', 'en')))
    assert.ok(await panel(page).evaluate(node => node.scrollWidth <= node.clientWidth + 1))
    if (width === 390) {
      assert.notDeepEqual(frame.projectionMatrix, original.projectionMatrix)
      await image('reading-portrait')
    }
  }
  await selectQuality(page, 'full')
  const restored = await record('reading-full')
  assert.equal(restored.triangles, original.triangles)
  assert.equal(restored.bytes, original.bytes)
  await closeSettings(page, readingTrigger)
  const closed = await record('reading-closed')
  await image('reading-closed')
  assert.equal(closed.focus, readingTrigger)
  await action(page, 'return-explore').click()
  await page.locator('main[data-mode=explore]').waitFor()
  const explore = await take('quality-return')
  sameWorld(original, explore)
  assert.equal(explore.focus, 'interactive-viewport')
}

async function liveSwap({ page, take }) {
  await action(page, 'pause').click()
  await openSettings(page)
  const before = await take('active-before-low')
  assert.ok(!before.paused && !before.reducedMotion && before.activeLoop === 1)
  await selectQuality(page, 'low')
  await settleLayout(page)
  const after = await take('active-after-low')
  sameWorld(before, after)
  samePool(before, after)
  assert.ok(after.triangles < before.triangles)
  assert.ok(after.ambientSeconds > before.ambientSeconds && after.activeLoop === 1)
  assert.notDeepEqual(after.ambientMatrix, before.ambientMatrix)
  await action(page, 'reduce-motion').click()
  await page.waitForFunction(() => window.__foundation.diagnostics().motionOverride === true)
  await closeSettings(page)
  await action(page, 'pause').click()
  const paused = await take('pause-before-reload')
  assert.ok(paused.paused && paused.reducedMotion && !paused.activeLoop)
  assert.deepEqual(await saved(page), { ...defaults, locale: 'en', theme: 'dark', quality: 'low', reducedMotion: true })
}

export async function verifyQuality(p) {
  const { page, take } = p
  await action(page, 'pause').click()
  const original = await take('full-paused')
  assert.ok(original.paused && original.quality === 'full' && original.cameraProgress > 0)
  await openSettings(page)
  await cancelPending(p, original)
  await failReplacement(p, original)
  await preserveReading(p)
  await liveSwap(p)
}
