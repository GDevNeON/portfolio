import assert from 'node:assert/strict'
import path from 'node:path'
import fs from 'node:fs/promises'
import { appRoot } from './foundation-paths.mjs'

async function open(page, url, route) {
  page.setDefaultTimeout(120000)
  await page.goto(url + '/foundation.html?' + route, { waitUntil: 'domcontentloaded', timeout: 240000 })
  // A deep link enters reading mode. The gallery does not require the
  // unrelated material lab to be in view, or its first frame to be drawn.
  if (route.includes('#art-review')) await page.getByTestId('review-board').waitFor()
  else await page.locator('#study-status[data-phase=ready]').waitFor({ state: 'attached' })
  await page.evaluate(() => document.fonts.ready)
}

async function checkWidth(page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  assert.ok(overflow <= 1, 'horizontal overflow ' + overflow)
}

export async function inspectGallery(page, url, folder, receipt) {
  const data = JSON.parse(await fs.readFile(path.join(appRoot, 'src/foundation/config/source-manifest.json'), 'utf8'))
  await open(page, url, 'scene=A01#art-review')
  const board = page.getByTestId('review-board')
  const selector = board.locator('select[name="reviewScene"]')
  const ids = await selector.locator('option').allTextContents()
  assert.deepEqual(ids, data.sources.map(s => s.sourceId))
  receipt.gallery = []
  for (const [index, id] of ids.entries()) {
    const width = [320, 768, 1280][index % 3]
    await page.setViewportSize({ width, height: 880 })
    await selector.selectOption(id)
    await page.locator('#art-review[data-scene-id=' + id + ']').waitFor()
    const row = { id, width, studies: [], proposals: [] }
    const study = page.getByTestId('study-pair')
    for (const angle of ['front', 'side', 'rear']) {
      await board.locator('[data-study=' + angle + ']').click()
      await study.locator('[data-pane=comparison][data-load=ready]').waitFor()
      const src = await study.locator('[data-pane=comparison] img').getAttribute('src')
      assert.equal(src, '/foundation/review/studies/' + id + (angle === 'front' ? '' : '-' + angle) + '.png')
      await checkWidth(page)
      row.studies.push(src)
      if (angle === 'front') {
        await study.locator('[data-pane=source][data-load=ready]').waitFor()
        await study.screenshot({ path: path.join(folder, id + '-study.png') })
        const initial = await study.getAttribute('data-region')
        await study.locator('[data-action=zoom-in]').click()
        assert.notEqual(await study.getAttribute('data-region'), initial)
        await study.locator('[data-action=reset]').press('Enter')
        assert.equal(await study.getAttribute('data-region'), initial)
      }
    }
    await board.locator('[data-study=proposal]').click()
    for (const view of ['overall', 'subject', 'addition']) {
      await board.locator('[role=tab][data-view-kind=' + view + ']').click()
      const pair = page.getByTestId('compare-pair')
      await pair.locator('[data-pane=comparison][data-load=ready]').waitFor()
      await pair.screenshot({ path: path.join(folder, id + '-' + view + '.png') })
      row.proposals.push(view)
    }
    receipt.gallery.push(row)
  }
}

export async function inspectCatalog(page, url, folder, receipt) {
  receipt.samples = []
  for (const [width, locale, theme, size] of [
    [320, 'vi', 'light', 100], [768, 'en', 'light', 100], [1280, 'vi', 'dark', 100],
    [320, 'en', 'dark', 200], [768, 'vi', 'dark', 200], [1280, 'en', 'light', 100],
  ]) {
    await page.setViewportSize({ width, height: 860 })
    if (!receipt.samples.length) await open(page, url, 'locale=vi')
    await page.evaluate(pref => localStorage.setItem('neon.foundation.preferences.v1', JSON.stringify(pref)),
      { version: 1, locale, theme, quality: 'full', reducedMotion: true })
    await open(page, url, 'locale=' + locale)
    await page.locator('main[lang=' + locale + '][data-theme=' + theme + ']').waitFor()
    await page.evaluate(size => { document.documentElement.style.fontSize = size + '%' }, size)
    const summary = page.locator('#study-specimens > summary')
    await summary.press('Enter')
    const catalog = page.getByTestId('state-catalog')
    const picker = catalog.locator('select')
    await picker.waitFor()
    const keys = await picker.locator('option').evaluateAll(nodes => nodes.map(o => o.value))
    assert.equal(keys.length, 22)
    const tag = width + '-' + locale
    for (const key of keys) {
      await picker.selectOption(key)
      const sample = catalog.locator('[data-sample=' + key + ']')
      await sample.waitFor()
      if (key === 'error') await sample.locator('[data-state=error]').waitFor()
      if (['initial', 'slow', 'preparing'].includes(key)) {
        const label = sample.locator('.loadingAccessible')
        assert.ok((await label.boundingBox()).width > 24)
        assert.equal(await label.evaluate(node => getComputedStyle(node).clipPath), 'none')
      }
      if (key === 'initial' || key === 'overflow') {
        await catalog.screenshot({ path: path.join(folder, 'catalog-' + tag + '-' + key + '.png') })
      }
      assert.doesNotMatch(await sample.innerText(), /TypeError|undefined|RangeError/)
      await checkWidth(page)
    }
    await picker.selectOption(size === 200 ? 'long' : 'failed')
    await catalog.screenshot({ path: path.join(folder, 'catalog-' + tag + '.png') })
    const pixels = await catalog.locator('.catalogPreview').evaluate(node => {
      const style = getComputedStyle(node)
      const color = key => style[key].match(/[\d.]+/g).map(Number)
      function luminance(rgb) {
        const [r,g,b] = rgb.map(n => n / 255).map(n => n < .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4)
        return .2126*r + .7152*g + .0722*b
      }
      const a = color('color'), b = color('backgroundColor')
      const l = [luminance(a), luminance(b)]
      return { ink:a, paper:b, contrast:(Math.max(...l)+.05)/(Math.min(...l)+.05) }
    })
    assert.ok(pixels.contrast >= 4.5 && pixels.paper.length === 3)
    assert.ok((await picker.boundingBox()).height >= 48)
    await picker.press('Escape')
    assert.ok(await summary.evaluate(node => document.activeElement === node && !node.parentNode.open))
    receipt.samples.push({ width, locale, theme, size, pixels, keys })
  }
}
