import assert from 'node:assert/strict'
import { action, closeSettings, choose, focused, openSettings, samePool, settleLayout } from './foundation-settings-proof.mjs'
import { heldTransfer, lifecycleProbe, ready, stableBindings, start } from './foundation-life-observer.mjs'
import { verifyContextLoss } from './foundation-context-proof.mjs'

async function oldState(handle) {
  const d = await handle.evaluate(old => old.diagnostics())
  return Object.fromEntries([
    'lifecycle', 'generation', 'activeRenderers', 'activeCallbacks', 'activeListeners', 'activeLoads',
    'contextListeners', 'visibilityListeners', 'networkListeners', 'resizeObservers', 'inputListeners', 'motionListeners',
    'resources', 'owners', 'qualityInFlight',
  ].map(key => [key, d[key]]))
}

async function remount({ page, proof, take }, name, baseline) {
  const previous = await page.evaluateHandle(() => window.__foundation)
  try {
    await page.evaluate(() => window.__foundationRemount())
    await page.waitForFunction(old => {
      const now = window.__foundation
      return now && now !== old && now.diagnostics().lifecycle === 'ready'
    }, previous)
    await settleLayout(page)
    const disposed = proof.disposed[name] = await oldState(previous)
    assert.equal(disposed.lifecycle, 'disposed')
    for (const [key, value] of Object.entries(disposed)) {
      if (key !== 'generation' && key !== 'lifecycle') assert.equal(value, 0, 'Old controller cleaned: ' + key)
    }
    const current = await take(name)
    ready(current)
    stableBindings(baseline, current)
    for (const type of ['online', 'offline']) {
      assert.ok(current.native.network[type].removed > baseline.native.network[type].removed,
        name + ': previous native ' + type + ' listener removed')
    }
    samePool(baseline, current)
    assert.equal(current.assetCodec, 'baseline')
    assert.equal(current.labStats.triangles, baseline.labStats.triangles)
    return current
  } finally {
    await previous.dispose()
  }
}

export async function verifyRendererCycles(p, url) {
  const { page, proof, take, image } = p
  proof.method = 'Development entry under StrictMode. Five keyed React remounts plus one while the Draco request is held.'
  proof.disposed = {}
  await start(p, url)
  const baseline = await take('strict-mode')
  ready(baseline)
  assert.ok(baseline.native.visibilityBound >= 2 && baseline.native.visibilityRemoved >= 1,
    'StrictMode effect setup, cleanup and setup observed')
  let prior = baseline
  for (let i = 1; i <= 5; i++) {
    const next = await remount(p, 'remount-' + i, baseline)
    assert.ok(next.native.visibilityBound >= prior.native.visibilityBound + 2, 'StrictMode replay at each keyed remount')
    assert.ok(next.native.draws > prior.native.draws, 'A new real frame was produced')
    prior = next
  }
  await image('renderer-fifth-remount')
  const route = '**/foundation/lab/lab-draco.glb'
  const failed = page.waitForEvent('requestfailed', {
    predicate: request => request.url().endsWith('/lab-draco.glb'), timeout: 45000,
  }).catch(error => error)
  await page.locator('.labControls > summary').click()
  await heldTransfer(page, route, async wait => {
    await page.getByLabel('Tệp mẫu', { exact: true }).selectOption('draco')
    proof.heldAsset = await wait()
    const loading = await take('in-flight')
    assert.equal(loading.loadPhase, 'transfer')
    assert.equal(loading.activeLoads, 1)
    assert.equal(loading.activeCallbacks, 0)
    await remount(p, 'unmount-during-transfer', baseline)
  })
  const aborted = await failed
  if (aborted instanceof Error) throw aborted
  proof.transferOutcome = aborted.failure()?.errorText
  assert.match(proof.transferOutcome, /ABORTED|CANCELLED/)
  await settleLayout(page)
  const final = await take('after-late-release')
  ready(final)
  stableBindings(baseline, final)
  samePool(baseline, final)
  assert.equal(final.assetCodec, 'baseline')
  assert.equal(final.generation, proof.frames['unmount-during-transfer'].generation)
}

const firstCopy = 'Cảnh gặp sự cố khi mở. Thử tải lại cảnh hoặc đọc nội dung bên dưới.'
const retryCopy = 'Lần thử này chưa mở được cảnh. Bạn vẫn có thể đọc nội dung bên dưới.'

async function checkFallback(p, id, repeated) {
  const { page, take, image } = p
  const label = repeated ? 'retry-failed' : 'failed'
  const card = page.getByTestId('runtime-recovery')
  await page.locator('[data-testid="runtime-recovery"][data-state="' + label + '"]').waitFor()
  const d = await take(id)
  assert.equal(d.lifecycle, 'failed')
  assert.equal(d.failureReason, 'webgl-unavailable')
  assert.equal(d.retryFailed, repeated)
  assert.equal(await card.getAttribute('data-reason'), d.failureReason)
  const copy = (await card.innerText()).replace(/\s+/g, ' ')
  assert.ok(copy.includes(repeated ? retryCopy : firstCopy), copy)
  assert.doesNotMatch(copy, /Error:|WebGLRenderer|TypeError|stack trace|Uncaught|\.tsx?:\d+/)
  assert.ok(await page.getByRole('button', { name: 'Thử lại cảnh', exact: true }).isEnabled())
  assert.ok(d.native.blocked > 0)
  for (const key of ['contextListeners', 'canvasCount', 'activeRenderers', 'owners', 'resources', 'activeCallbacks', 'activeLoads']) {
    assert.equal(d[key], 0, id + ': ' + key)
  }
  assert.equal(d.native.liveContexts, 0)
  assert.equal(d.native.pendingDraws, 0)
  if (id !== 'second-retry-failed') await image(id)
  return d
}

async function checkContent(page) {
  // Check the actual source values in place. Do not follow outbound links or
  // copy an email address or the complete project descriptions into the receipt.
  const content = await page.evaluate(async () => {
    const { foundationContent } = await import('/src/foundation/config/content.ts')
    const articles = [...document.querySelectorAll('article')]
    return {
      count: articles.length,
      projects: foundationContent.projects.map((source, i) => {
        const item = articles[i]
        return item?.id === source.id && item.querySelector('h3')?.textContent === source.title &&
          item.querySelector('p')?.textContent === source.description &&
          item.querySelector('a')?.getAttribute('href') === source.link
      }),
      mail: document.querySelector('a[href^="mailto:"]')?.getAttribute('href') === 'mailto:' + foundationContent.email,
      social: [...document.links].some(link => link.getAttribute('href') === foundationContent.github),
      navigation: [...document.querySelectorAll('header nav a')].map(link => link.hash),
    }
  })
  assert.equal(content.count, 3)
  assert.deepEqual(content.projects, [true, true, true])
  assert.ok(content.mail && content.social)
  assert.deepEqual(content.navigation, ['#projects', '#contact', '#art-registry', '#art-review'])
  return content
}

async function keyboardContent(page) {
  for (const destination of ['projects', 'contact']) {
    const link = page.locator('header nav a[href="#' + destination + '"]')
    await link.focus()
    await page.keyboard.press('Enter')
    await page.locator('main[data-reading-anchor="' + destination + '"]').waitFor()
    assert.ok(await focused(page.locator('#' + destination)))
    const links = destination === 'projects' ? page.locator('article a') : page.locator('a[href^="mailto:"]')
    const length = destination === 'projects' ? 3 : 1
    for (let i = 0; i < length; i++) {
      await page.keyboard.press('Tab')
      assert.ok(await focused(links.nth(i)), destination + ': Tab reaches link ' + i)
    }
  }
}

export async function verifyRuntimeRetry(p, url) {
  const { page, take, image, proof } = p
  proof.method = 'Injected null WebGL getContext, real keyboard navigation. Unblock and hold the real GLB while sending two Enter presses.'
  const attempts = []
  page.on('request', request => {
    if (request.url().endsWith('/lab-full.glb')) attempts.push(new URL(request.url()).pathname)
  })
  await start(p, url, true)
  const initial = await checkFallback(p, 'webgl-unavailable', false)
  proof.initialContent = await checkContent(page)
  // Keep references to the visitor's actual links, not just selectors that
  // could resolve to a replacement subtree on each change of runtime state.
  const links = await page.evaluateHandle(() => [...document.querySelectorAll('article a, a[href^="mailto:"]')])
  await keyboardContent(page)
  const retry = action(page, 'retry-runtime')
  let before = initial
  for (const [key, id] of [['Enter', 'retry-failed'], ['Space', 'second-retry-failed']]) {
    await retry.focus()
    await page.keyboard.press(key)
    await page.waitForFunction(n => {
      const d = window.__foundation.diagnostics()
      return d.recoveryAttempts > n && d.lifecycle === 'failed'
    }, before.recoveryAttempts)
    const failed = await checkFallback(p, id, true)
    assert.ok(await focused(retry), key + ': failed retry preserves keyboard focus')
    assert.equal(failed.recoveryAttempts, before.recoveryAttempts + 1)
    assert.ok(failed.native.blocked > before.native.blocked)
    stableBindings(initial, failed)
    before = failed
  }
  proof.repeatedContent = await checkContent(page)
  assert.equal(attempts.length, 0, 'No asset fetch without a renderer')
  await openSettings(page)
  await choose(page, 'locale', 'en')
  await closeSettings(page)
  assert.ok((await page.getByTestId('runtime-recovery').innerText()).includes('The retry couldn’t open the scene. You can still read the content below.'))
  assert.ok(await page.getByRole('button', { name: 'Retry scene', exact: true }).isEnabled())
  await image('retry-failed-en')
  await openSettings(page)
  await choose(page, 'locale', 'vi')
  await closeSettings(page)
  await page.evaluate(() => window.__lifeAudit.allowCreation())
  await heldTransfer(page, '**/foundation/lab/lab-full.glb', async wait => {
    await retry.focus()
    await retry.evaluate(button => {
      window.__retryPresses = []
      button.addEventListener('keydown', e => window.__retryPresses.push({ trusted: e.isTrusted, key: e.key }))
    })
    await page.keyboard.press('Enter')
    proof.heldAsset = await wait()
    await page.locator('[data-testid="runtime-recovery"][data-state="recovering"]').waitFor()
    assert.ok(await focused(retry))
    assert.equal(await retry.getAttribute('aria-disabled'), 'true')
    await page.keyboard.press('Enter')
    proof.activations = await page.evaluate(() => window.__retryPresses)
    assert.equal(proof.activations.length, 2)
    assert.ok(proof.activations.every(e => e.trusted && e.key === 'Enter'))
    const loading = await take('two-retries')
    assert.equal(loading.recoveryAttempts, before.recoveryAttempts + 1)
    assert.equal(loading.loadAttempts, before.loadAttempts + 1)
    assert.equal(loading.activeLoads, 1)
    assert.equal(loading.activeCallbacks, 0)
    await image('retry-pending')
  })
  await page.locator('#study-status[data-phase=ready]').waitFor()
  await settleLayout(page)
  const after = await take('retry-success')
  ready(after)
  assert.equal(after.recoveryAttempts, before.recoveryAttempts + 1)
  assert.equal(after.loadAttempts, before.loadAttempts + 1)
  assert.equal(after.lastFailureReason, 'webgl-unavailable')
  assert.equal(after.focus, 'study-heading')
  proof.recoveredContent = await checkContent(page)
  proof.retainedLinks = await links.evaluate(nodes => {
    const current = [...document.querySelectorAll('article a, a[href^="mailto:"]')]
    return nodes.map((node, i) => node.isConnected && current[i] === node)
  })
  await links.dispose()
  assert.deepEqual(proof.retainedLinks, [true, true, true, true])
  proof.requests = attempts
  assert.equal(attempts.length, 1)
  await image('retry-success')
}

export const lifecycleCases = ['renderer-cycles', 'runtime-retry', 'context-loss']

export async function verifyLifecycle(id, page, url, evidence, receipt, observe) {
  const run = { 'renderer-cycles': verifyRendererCycles, 'runtime-retry': verifyRuntimeRetry, 'context-loss': verifyContextLoss }[id]
  const cases = receipt.lifecycle ??= {}
  const proof = cases[id] = { frames: {}, screens: [], status: 'incomplete' }
  const probe = lifecycleProbe(page, evidence, proof)
  try {
    proof.status = await run(probe, url) ?? 'pass'
    if (proof.status === 'unavailable') {
      receipt.limitations.push('WEBGL_lose_context unavailable. Creation failure is separate and does not establish restoration.')
      if (cases['runtime-retry']?.status !== 'pass') {
        const other = await page.context().browser().newPage({ viewport: { width: 1280, height: 800 } })
        observe(other)
        try {
          await verifyLifecycle('runtime-retry', other, url, evidence, receipt, observe)
        } finally { await other.close() }
      }
      proof.alternative = 'runtime-retry'
    }
    return proof.status
  } catch (error) {
    proof.status = 'failed'
    await probe.image(id + '-failed').catch(e => { proof.captureError = String(e) })
    throw error
  }
}
