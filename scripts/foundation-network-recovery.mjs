import assert from 'node:assert/strict'
import { action, focused, settleLayout } from './foundation-settings-proof.mjs'
import { full } from './foundation-progress-wire.mjs'
import { failed, ready, stable } from './foundation-network-probe.mjs'

export async function unmodified(control) {
  const { wait, take, content, proof } = control
  await wait({ lifecycle: 'ready', phase: 'ready' })
  const original = await take('baseline')
  ready(original)
  assert.equal(original.automaticResumes, 0)
  assert.equal(original.missingTransfers, 0)
  assert.deepEqual(proof.requests.map(row => row.url), [full])
  await content('baseline')
}

export async function offlineBefore(control) {
  const { page, wait, take, content, next, hint, count } = control
  await wait({ network: 'offline', lifecycle: 'failed', card: 'failed', missing: 1 })
  const offline = await take('failed-offline')
  failed(offline)
  assert.equal(offline.automaticResumes, 0)
  assert.equal(count(full), 1)
  await content('offline')
  await hint(false)
  const stream = await next(full)
  await wait({ network: 'resuming', resumes: 1 })
  const resuming = await take('resuming')
  stable(offline, resuming)
  assert.equal(resuming.loadAttempts, offline.loadAttempts + 1)
  assert.ok(resuming.generation > offline.generation)
  // A duplicated hint during retry is not a new outage or a new generation.
  await page.evaluate(() => {
    dispatchEvent(new Event('online'))
    dispatchEvent(new Event('online'))
  })
  await settleLayout(page)
  assert.equal(count(full), 2)
  const again = await take('duplicate-hints', false)
  assert.equal(again.generation, resuming.generation)
  assert.equal(again.automaticResumes, 1)
  stream.send(stream.length)
  await wait({ lifecycle: 'ready', network: 'resumed', resumes: 1, missing: 0 })
  const restored = await take('restored')
  ready(restored)
  stable(offline, restored)
  assert.equal(restored.generation, resuming.generation)
  await wait({ network: 'online' })
  const settled = await take('notice-cleared')
  stable(restored, settled)
  assert.equal(settled.automaticResumes, 1)
  assert.equal(count(full), 2)
  await content('resumed')
}

export async function permanentFailure(control) {
  const { options, wait, next, take, hint, count, content } = control
  if (!options.missing) {
    const corrupt = await next(full)
    corrupt.send(corrupt.length, true)
  }
  await wait({ lifecycle: 'failed', card: 'failed', missing: 0 })
  const first = await take(options.missing ? 'not-found' : 'wrong-hash')
  failed(first)
  assert.equal(first.loading.phase, 'error')
  assert.equal(first.automaticResumes, 0)
  await content('failed')
  // An online flag is not a successful transfer. A 404 or integrity
  // failure must not produce an automatic request on a later hint.
  await hint(true)
  await wait({ network: 'offline' })
  const offline = await take('offline-with-error')
  failed(offline)
  stable(first, offline)
  await hint(false)
  await wait({ network: 'online' })
  const after = await take('no-auto-retry')
  failed(after)
  stable(first, after)
  assert.equal(after.automaticResumes, 0)
  assert.equal(after.generation, first.generation)
  assert.equal(count(full), 1)
}

export async function retryTwice(control) {
  const { page, wait, next, take, count, content, proof } = control
  const initial = await next(full)
  initial.send(initial.length, true)
  await wait({ lifecycle: 'failed', card: 'failed' })
  let prior = await take('first-failure')
  failed(prior)
  await content('initial')
  const retry = action(page, 'retry-runtime')
  await retry.focus()
  for (const attempt of [1, 2, 3]) {
    await page.keyboard.press(attempt === 2 ? 'Space' : 'Enter')
    const stream = await next(full)
    await wait({ lifecycle: 'recovering', card: 'recovering', after: prior.generation })
    // Attempt two rapid actions against the still-mounted disabled control.
    await page.keyboard.press('Space')
    await page.keyboard.press('Enter')
    const pending = await take('pending-' + attempt)
    assert.equal(pending.ui.retryDisabled, 'true')
    assert.ok(await focused(retry))
    assert.equal(pending.loadAttempts, prior.loadAttempts + 1)
    assert.equal(pending.recoveryAttempts, prior.recoveryAttempts + 1)
    assert.equal(pending.loading.loaded, 0)
    assert.equal(pending.activeLoads, 1)
    assert.equal(count(full), attempt + 1)
    assert.equal(pending.automaticResumes, 0)
    stable(prior, pending, false)
    stream.send(stream.length, attempt < 3)
    if (attempt < 3) {
      await wait({ lifecycle: 'failed', card: 'retry-failed' })
      const failedRetry = await take('retry-failed-' + attempt)
      failed(failedRetry, true)
      assert.equal(failedRetry.loadAttempts, pending.loadAttempts)
      assert.equal(failedRetry.missingTransfers, 0)
      assert.ok(await focused(retry), 'Failed retry keeps focus')
      stable(pending, failedRetry)
      await content('retry-' + attempt)
      prior = failedRetry
    } else {
      await wait({ lifecycle: 'ready', phase: 'ready' })
      const restored = await take('finally-ready')
      ready(restored)
      stable(prior, restored, false)
      assert.equal(restored.ui.focus, 'study-heading')
      assert.equal(restored.owners, 1)
      assert.equal(restored.generation, pending.generation)
      assert.equal(restored.automaticResumes, 0)
      assert.equal(count(full), 4)
      await content('recovered')
    }
  }
  const broken = proof.wire.http.filter(row => row.corruptedSha256 && row.corruptedSha256 !== row.sha256)
  assert.equal(broken.length, 3)
}

export async function failureWhileReading(control) {
  const { page, wait, next, hint, interrupt, take, count, content } = control
  const stream = await next(full)
  stream.send(105313)
  await wait({ loaded: 105313 })
  const link = page.locator('header a[href="#projects"]')
  await link.focus()
  await page.keyboard.press('Enter')
  await page.locator('#projects:focus').waitFor()
  await page.keyboard.press('Tab')
  const anchor = await page.locator('.portfolioContent article a').first().elementHandle()
  const original = await take('reading')
  assert.equal(original.mode, 'reading')
  assert.equal(original.anchor, await anchor.evaluate(element => element.closest('article').id))
  const retained = async frame => {
    stable(original, frame)
    assert.ok(await anchor.evaluate(element => element.isConnected && document.activeElement === element))
    assert.ok(Math.abs(original.ui.focusTop - frame.ui.focusTop) <= 2, 'Reading line moved')
    assert.ok(frame.ui.focusTop >= -1 && frame.ui.focusBottom <= frame.ui.height + 1)
  }
  await retained(original)
  await content('reading')
  await hint(true)
  await wait({ network: 'offline' })
  await retained(await take('reading-offline'))
  interrupt(stream)
  await wait({ lifecycle: 'failed', card: 'failed', missing: 1 })
  const error = await take('reading-failed')
  failed(error)
  await retained(error)
  await content('during-failure')
  await hint(false)
  const retry = await next(full)
  await wait({ network: 'resuming', resumes: 1 })
  const loading = await take('reading-retry')
  await retained(loading)
  assert.equal(loading.loadAttempts, original.loadAttempts + 1)
  retry.send(retry.length)
  await wait({ phase: 'ready', network: 'resumed', missing: 0 })
  const restored = await take('reading-ready')
  ready(restored)
  await retained(restored)
  await content('after-recovery')
  assert.equal(restored.generation, loading.generation)
  assert.equal(restored.automaticResumes, 1)
  assert.equal(count(full), 2)
  await anchor.dispose()
}
