import assert from 'node:assert/strict'
import {
  action, capture, choose, closeSettings, defaults, enterLab, openSettings, panel, preferenceKey,
  radio, samePool, selectQuality, settleLayout, waitForQuality,
} from './foundation-settings-proof.mjs'

const notices = {
  vi: 'Tùy chọn đang dùng vẫn có hiệu lực trong lần mở này',
  en: 'Your current settings still apply for this visit',
}
const cases = [
  ['getter'], ['getItem'], ['setItem'], ['quota'],
  ['bad-json', '{"version":1,'],
  ['wrong-version', JSON.stringify({ ...defaults, version: 2, locale: 'en', quality: 'low' })],
  ['bad-fields', JSON.stringify({ ...defaults, theme: 'dark', locale: 'xx', quality: 'high', reducedMotion: 'no', paused: true })],
]

// A fresh origin store per browser context. Only the property getter blocks
// all access; get/setItem faults are limited to the foundation key.
function injectFault({ id, seed, key }) {
  if (window !== top || location.pathname !== '/foundation.html') return
  const store = window.localStorage
  if (seed !== null) store.setItem(key, seed)
  const get = Storage.prototype.getItem
  const set = Storage.prototype.setItem
  const trace = { reads: 0, writes: 0, faults: 0 }
  window.__storageCase = () => ({ ...trace, raw: get.call(store, key) })
  const deny = () => {
    trace.faults++
    throw new DOMException('Controlled storage failure', id === 'quota' ? 'QuotaExceededError' : 'SecurityError')
  }
  if (id === 'getter') Object.defineProperty(window, 'localStorage', { configurable: true, get: deny })
  Storage.prototype.getItem = function (name) {
    if (this === store && name === key) {
      trace.reads++
      if (id === 'getItem') deny()
    }
    return get.call(this, name)
  }
  Storage.prototype.setItem = function (name, value) {
    if (this === store && name === key) {
      trace.writes++
      if (id === 'setItem' || id === 'quota') deny()
    }
    return set.call(this, name, value)
  }
}

async function checkNotice(page, language) {
  const notice = panel(page).getByTestId('session-warning')
  await notice.waitFor()
  const text = (await notice.innerText()).trim()
  assert.equal(text, notices[language])
  return text
}

async function remount(page, quality) {
  const prior = await page.evaluateHandle(() => window.__foundation)
  try {
    await page.evaluate(() => window.__foundationRemount())
    await page.waitForFunction(old => {
      const now = window.__foundation
      return now && now !== old && now.diagnostics().loadPhase === 'ready'
    }, prior)
    await waitForQuality(page, quality)
    await settleLayout(page)
    const disposed = await prior.evaluate(old => {
      const { activeLoop, inputListeners, motionListeners, owners, resources } = old.diagnostics()
      return { activeLoop, inputListeners, motionListeners, owners, resources }
    })
    assert.deepEqual(disposed, { activeLoop: 0, inputListeners: 0, motionListeners: 0, owners: 0, resources: 0 })
    return disposed
  } finally {
    await prior.dispose()
  }
}

async function storageCase(p, entry, url, seed) {
  const { page, take, image } = p
  const { id } = entry
  const writes = id === 'setItem' || id === 'quota'
  const invalid = seed !== null
  await page.addInitScript(injectFault, { id, seed, key: preferenceKey })
  await enterLab(page, url)
  const initial = await take(id + '-initial')
  // An invalid field falls back on its own; an unknown schema falls back as a whole.
  const theme = id === 'bad-fields' ? 'dark' : 'light'
  assert.deepEqual([initial.locale, initial.theme, initial.quality, initial.motionOverride, initial.paused],
    ['vi', theme, 'full', null, false])
  await openSettings(page)
  const warning = panel(page).getByTestId('session-warning')
  if (writes) assert.equal(await warning.isVisible(), false)
  else await checkNotice(page, 'vi')
  if (id === 'bad-json') await image('session-invalid-json')

  const next = theme === 'light' ? 'dark' : 'light'
  await choose(page, 'theme', next)
  entry.vi = await checkNotice(page, 'vi')
  if (id === 'quota') await image('session-quota')
  await choose(page, 'locale', 'en')
  entry.en = await checkNotice(page, 'en')
  await action(page, 'reduce-motion').click()
  await page.waitForFunction(() => window.__foundation.diagnostics().motionOverride === true)
  const quality = id === 'getter' ? 'low' : 'full'
  if (quality === 'low') await selectQuality(page, quality)
  await closeSettings(page)
  const active = await take(id + '-active')
  assert.deepEqual([active.locale, active.theme, active.quality, active.reducedMotion], ['en', next, quality, true])
  entry.before = await page.evaluate(() => window.__storageCase())
  assert.equal(entry.before.raw, seed, 'No damaged or newer data overwritten')
  assert.equal(entry.before.writes, writes ? 1 : 0, 'Do not keep retrying failed writes')
  if (!invalid) assert.ok(entry.before.faults >= 1, id + ' fault exercised')

  entry.disposed = await remount(page, quality)
  const restored = await take(id + '-remounted')
  assert.deepEqual([restored.locale, restored.theme, restored.quality, restored.motionOverride, restored.reducedMotion],
    ['en', next, quality, true, true])
  samePool(active, restored)
  await openSettings(page)
  assert.ok(await radio(page, 'quality', quality).isChecked())
  assert.ok(await radio(page, 'theme', next).isChecked())
  assert.ok(await radio(page, 'locale', 'en').isChecked())
  assert.equal(await checkNotice(page, 'en'), entry.en)
  entry.after = await page.evaluate(() => window.__storageCase())
  assert.deepEqual(entry.after, entry.before, 'The same visit keeps the in-memory store')
  if (id === 'getter') await image('session-remounted')
  entry.status = 'pass'
}

export async function verifyStorage(browser, observe, url, evidence, proof) {
  proof.storage = []
  for (const [id, seed = null] of cases) {
    const entry = { id, status: 'incomplete' }
    proof.storage.push(entry)
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: 'no-preference' })
    observe(page)
    const p = capture(page, evidence, proof)
    try {
      await storageCase(p, entry, url, seed)
    } catch (error) {
      entry.status = 'failed'
      await p.image(id + '-failed').catch(e => { entry.captureError = String(e) })
      throw error
    } finally {
      await page.close()
    }
  }
}
