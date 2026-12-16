import assert from 'node:assert/strict'
import path from 'node:path'
import fs from 'node:fs/promises'
import { dossierRecords } from './foundation-registry.mjs'
import { reviewSources } from './foundation-review-sources.mjs'

export async function verifyReviewSources(page, url, receipt) {
  const { manifest } = await dossierRecords()
  const assets = await reviewSources(manifest)
  await page.goto(new URL('/foundation.html?locale=vi', url).href, { waitUntil: 'domcontentloaded' })
  await page.getByTestId('review-board').waitFor()
  await page.locator('[data-phase=ready]').waitFor()
  receipt.reviewSources = []
  for (const asset of assets) {
    const served = await page.evaluate(async src => {
      const response = await fetch(src, { cache: 'no-store' })
      const bytes = await response.arrayBuffer()
      const digest = await crypto.subtle.digest('SHA-256', bytes)
      const image = await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }))
      const { width, height } = image
      image.close()
      return {
        width, height, status: response.status, type: response.headers.get('content-type'),
        sha256: Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join(''),
        bytes: bytes.byteLength,
      }
    }, asset.url)
    assert.equal(served.status, 200)
    assert.match(served.type, /^image\/jpeg/)
    for (const key of ['width', 'height', 'bytes', 'sha256']) assert.equal(served[key], asset[key], `${asset.sceneId} HTTP ${key}`)
    assert.ok(Object.values(asset.credit).every(field => field === null), `${asset.sceneId} attribution not inferred`)
    receipt.reviewSources.push({ ...asset, served })
  }
  assert.equal(receipt.reviewSources.length, 9)
}

function selectors(page) {
  const board = page.getByTestId('review-board')
  return {
    board, pair: board.getByTestId('compare-pair'),
    action: name => board.locator(`[data-action="${name}"]`),
    field: name => board.locator(`[name="${name}"]`),
    tab: kind => board.locator(`[role="tab"][data-view-kind="${kind}"]`),
  }
}

async function waitImages(pair) {
  await pair.scrollIntoViewIfNeeded()
  await pair.locator('[data-pane="comparison"][data-load="ready"]').waitFor()
  await pair.locator('[data-pane="source"] img').waitFor({ state: 'visible' })
  await pair.locator('[data-pane="comparison"] img').waitFor({ state: 'visible' })
  await pair.evaluate(async element => {
    await Promise.all(Array.from(element.querySelectorAll('[data-pane] img'), image => image.decode()))
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  })
}

function displayedCrop(element, kinds) {
  const bounds = node => {
    const box = node.getBoundingClientRect()
    return { left: box.left, top: box.top, width: box.width, height: box.height }
  }
  const tuple = node => node.getAttribute('data-region')?.split(',').map(Number)
  return {
    declared: tuple(element), focused: document.activeElement === element,
    viewport: { width: innerWidth, overflow: document.documentElement.scrollWidth - innerWidth },
    panes: kinds.map(kind => {
      const pane = element.querySelector(`[data-pane="${kind}"]`)
      const image = pane.querySelector('img')
      const crop = bounds(pane), pixels = bounds(image)
      return {
        kind, url: new URL(image.currentSrc).pathname, width: image.naturalWidth, height: image.naturalHeight,
        crop, pixels, declared: tuple(pane), overflow: getComputedStyle(pane).overflow,
        // Invert the rendered geometry. Equal state alone does not imply equal visible crops.
        actual: [
          (crop.left - pixels.left) / pixels.width, (crop.top - pixels.top) / pixels.height,
          crop.width / pixels.width, crop.height / pixels.height,
        ],
      }
    }),
  }
}

function assertSourceCrop(result, step) {
  assert.ok(result.viewport.overflow <= 1, `No document overflow: ${step}`)
  assert.equal(result.declared.length, 4)
  const [source] = result.panes
  assert.deepEqual([source.width, source.height], [600, 1200], 'Use the real portrait source')
  assert.equal(source.url, '/foundation/review/sources/crystal-salt-cave.jpg')
  for (const pane of result.panes) {
    assert.match(pane.overflow, /hidden|clip/)
    assert.ok(pane.crop.width > 0 && pane.crop.height > 0)
    assert.ok(Math.abs(pane.pixels.width / pane.pixels.height * pane.height / pane.width - 1) < .005, 'Preserve the natural aspect ratio')
    assert.deepEqual(pane.declared, result.declared)
    for (const [index, n] of pane.actual.entries()) {
      const full = index % 2 ? pane.pixels.height : pane.pixels.width
      assert.ok(Math.abs(n - result.declared[index]) * full < 1.1, `${step}: ${pane.kind} crop ${index} within one displayed pixel`)
    }
  }
}

async function measurePair(pair, step, expectedMedia, receipt) {
  await waitImages(pair)
  const result = await pair.evaluate(displayedCrop, ['source', 'comparison'])
  receipt.geometry.push({ step, ...result })
  assertSourceCrop(result, step)
  const [source, partner] = result.panes
  assert.equal(partner.url, expectedMedia)
  assert.ok(partner.width > partner.height)
  for (const [index, n] of source.actual.entries()) {
    assert.ok(Math.abs(n - partner.actual[index]) < .005, `${step}: sync normalized crop ${index}`)
  }
  return result
}

async function verifyTarget(board, viewId, proposalId) {
  const target = board.getByTestId('review-target')
  assert.ok((await target.innerText()).trim(), 'The user can identify the draft target')
  assert.equal(await target.getAttribute('data-view-id'), viewId)
  assert.equal(await target.getAttribute('data-proposal-id'), proposalId ?? '')
}

// A missing partner must not reset the rendered frame while the draft silently
// retains its old region. Check the image position and annotation together.
async function verifyUnpairedDraft(page, step, expected, state = 'missing') {
  const { pair, action, field, board } = selectors(page)
  await pair.scrollIntoViewIfNeeded()
  await pair.locator(`[data-pane="comparison"][data-load="${state}"]`).waitFor()
  await pair.locator('[data-pane="source"][data-load="ready"] img').waitFor()
  assert.equal(await board.getAttribute('data-view-kind'), 'subject')
  assert.ok(await action('zoom-in').isDisabled())
  const crop = await pair.evaluate(displayedCrop, ['source'])
  assertSourceCrop(crop, step)
  assert.deepEqual(crop.declared, [expected.x, expected.y, expected.width, expected.height], step + ': retain the visible source crop')
  await action('use-region').click()
  const fields = []
  for (const key of ['x', 'y', 'width', 'height']) {
    const value = await field(key).inputValue()
    assert.notEqual(value, '')
    fields.push(Number(value))
  }
  assert.deepEqual(fields, crop.declared, step + ': attach the displayed crop, not the hidden preset')
  await verifyTarget(board, 'A02-subject', await board.getAttribute('data-proposal-id'))
  await action('show-region').click()
  const restored = await pair.evaluate(displayedCrop, ['source'])
  assertSourceCrop(restored, step + ' restored')
  assert.ok(restored.focused, 'Focus the restored source')
  assert.deepEqual(restored.declared, fields)
  return { step, crop, fields, restored: restored.declared }
}

async function verifyPairGeometry(page, dossier, evidence, receipt) {
  const { pair, action, board } = selectors(page)
  const wide = dossier.extensionProposals.find(item => item.kind === 'wide').media
  const measure = step => measurePair(pair, step, wide, receipt)
  const initial = await measure('overall')
  assert.deepEqual(initial.declared, [0, 0, 1, 1])
  assert.deepEqual([initial.panes[1].width, initial.panes[1].height], [1600, 900])
  assert.ok(initial.panes[1].crop.left > initial.panes[0].crop.left)
  await board.screenshot({ path: path.join(evidence, 'A02-review-overall.png'), animations: 'disabled' })
  await pair.focus()
  await page.keyboard.press('=')
  const closer = await measure('keyboard-zoom')
  assert.ok(closer.focused && closer.declared[2] < 1 && closer.declared[3] < 1)
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowDown')
  const panned = await measure('keyboard-pan')
  assert.ok(panned.focused && panned.declared[0] > closer.declared[0] && panned.declared[1] > closer.declared[1])
  await pair.screenshot({ path: path.join(evidence, 'A02-review-pan.png'), animations: 'disabled' })
  await page.setViewportSize({ width: 320, height: 820 })
  const mobile = await measure('mobile-reflow')
  assert.deepEqual(mobile.declared, panned.declared)
  const [first, second] = mobile.panes
  assert.ok(second.crop.top >= first.crop.top + first.crop.height - 1, 'Stack narrow pair without overlap')
  await pair.screenshot({ path: path.join(evidence, 'A02-review-320.png'), animations: 'disabled' })
  await pair.focus()
  await page.keyboard.press('Home')
  assert.deepEqual((await measure('keyboard-reset')).declared, initial.declared)
  await page.keyboard.press('=')
  assert.ok((await measure('mobile-zoom')).declared[2] < 1)
  await page.keyboard.press('0')
  assert.deepEqual((await measure('shortcut-reset')).declared, initial.declared)
  await page.setViewportSize({ width: 1280, height: 800 })
  await action('zoom-in').click()
  const zoomed = await measure('button-zoom')
  assert.ok(zoomed.declared[2] < 1)
  const image = pair.locator('[data-pane="comparison"]')
  await image.scrollIntoViewIfNeeded()
  const box = await image.boundingBox()
  await page.mouse.move(box.x + box.width * .55, box.y + box.height * .5)
  await page.mouse.down()
  try { await page.mouse.move(box.x + box.width * .4, box.y + box.height * .4, { steps: 4 }) }
  finally { await page.mouse.up() }
  const drag = await measure('pointer-drag')
  assert.ok(drag.declared[0] > zoomed.declared[0] && drag.declared[1] > zoomed.declared[1])
  await action('reset').click()
  assert.deepEqual((await measure('button-reset')).declared, initial.declared)
  await pair.focus()
  await page.keyboard.press('Tab')
  assert.ok(await pair.evaluate(element => document.activeElement !== element), 'No keyboard trap')
}

async function exportDraft(page, evidence, id) {
  const pending = page.waitForEvent('download', { timeout: 10000 })
  await selectors(page).action('export').click()
  const download = await pending
  assert.match(download.suggestedFilename(), /\.json$/i)
  const file = `simulated-draft-${id}.json`
  await download.saveAs(path.join(evidence, file))
  await download.delete()
  return { file, value: JSON.parse(await fs.readFile(path.join(evidence, file), 'utf8')) }
}

async function importDraft(board, value) {
  await board.getByTestId('review-import').setInputFiles({
    name: 'local-review-fixture.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(value)),
  })
}

async function verifyDraft(page, dossier, evidence, receipt) {
  const { pair, field, tab, board, action } = selectors(page)
  const proposal = kind => dossier.extensionProposals.find(item => item.kind === kind)
  const show = async kind => {
    await tab(kind).click()
    assert.equal(await tab(kind).getAttribute('aria-selected'), 'true')
    assert.equal(await board.getAttribute('data-view-kind'), kind)
  }
  const feature = proposal('feature')
  await show('subject')
  await measurePair(pair, 'subject', proposal('side').media, receipt)
  await show('addition')
  await action('before').click()
  const off = await measurePair(pair, 'feature-off', feature.before, receipt)
  const [x, y, width, height] = off.declared
  const addition = dossier.views.find(view => view.kind === 'addition')
  // Shared crop must preserve both the source context and the changed proposal,
  // even though the JPG and landscape still have different compositions.
  for (const focus of [addition.sourceCrop, feature.region]) {
    assert.ok(x <= focus.x && y <= focus.y &&
      x + width >= focus.x + focus.width - 1e-6 && y + height >= focus.y + focus.height - 1e-6,
    'Addition should not cut off the new feature or its source context')
  }
  const detail = pair.locator('[data-pane="comparison"]')
  const before = await detail.screenshot()
  await pair.screenshot({ path: path.join(evidence, 'A02-review-before.png') })
  await action('after').click()
  const on = await measurePair(pair, 'feature-on', feature.media, receipt)
  assert.deepEqual(on.declared, off.declared, 'Switch the feature without moving the view')
  assert.notDeepEqual(await detail.screenshot(), before, 'Actual image pixels must change, not just the label')
  await pair.screenshot({ path: path.join(evidence, 'A02-review-after.png') })
  // A view and a proposal are independent choices, not interchangeable IDs.
  await show('subject')
  await field('proposalId').selectOption(feature.id)
  await action('after').click()
  await pair.focus()
  await page.keyboard.press('=')
  await page.keyboard.press('ArrowRight')
  const selected = await measurePair(pair, 'non-default-selection', feature.media, receipt)
  // Browsing alone cannot retarget the draft.
  await verifyTarget(board, dossier.reviewIssues[0].viewId, dossier.reviewIssues[0].proposalId)
  await action('use-region').click()
  await verifyTarget(board, 'A02-subject', feature.id)
  await action('show-region').click()
  assert.ok(await pair.evaluate(node => document.activeElement === node), 'Restore the paired view and its keyboard focus')
  const keys = ['x', 'y', 'width', 'height']
  const region = {}
  for (const [index, key] of keys.entries()) {
    region[key] = Number(await field(key).inputValue())
    assert.ok(Math.abs(region[key] - selected.declared[index]) < .001, `Draft follows ${key}`)
  }
  const comment = 'Mô phỏng kiểm thử: góc khuất ở chân trụ.\nGiữ khoảng sáng.'
  const credit = {
    title: 'Bản nháp thử nghiệm • 02', creditedArtist: 'Tên kiểm thử (chưa xác nhận)',
    sourceUrl: 'https://EXAMPLE.invalid:443/thu-nghiem?x=01&y=a%20b#khe-sang',
  }
  await field('comment').fill(comment)
  for (const [key, value] of Object.entries(credit)) await field(key).fill(value)
  const { value, file } = await exportDraft(page, evidence, 'first')
  assert.deepEqual(value, {
    version: 1, sceneId: dossier.sceneId, sourceHash: dossier.sourceHash,
    issue: { id: dossier.reviewIssues[0].id, viewId: `${dossier.sceneId}-subject`, proposalId: feature.id, region, comment },
    credit,
  })
  await show('overall')
  await field('comment').fill('Tạm thay nội dung trước khi nhập lại.')
  await field('title').fill('')
  await importDraft(board, value)
  await board.locator('[role="tab"][data-view-kind="subject"][aria-selected="true"]').waitFor()
  assert.equal(await field('proposalId').inputValue(), feature.id)
  assert.equal(await field('comment').inputValue(), comment)
  for (const [key, data] of Object.entries(credit)) assert.equal(await field(key).inputValue(), data)
  await action('before').click()
  const importedBefore = await measurePair(pair, 'imported-before', feature.before, receipt)
  await action('after').click()
  const importedAfter = await measurePair(pair, 'imported-after', feature.media, receipt)
  assert.deepEqual(importedBefore.declared, selected.declared, 'Restore the saved crop, not the tab default')
  assert.deepEqual(importedAfter.declared, selected.declared)
  const second = await exportDraft(page, evidence, 'roundtrip')
  assert.deepEqual(second.value, value)
  assert.deepEqual(await fs.readFile(path.join(evidence, file)), await fs.readFile(path.join(evidence, second.file)), 'Byte-exact draft')
  const altered = structuredClone(value)
  altered.credit.sourceUrl = 'ftp://example.invalid/disallowed'
  altered.issue.comment = 'Must not replace the current draft'
  await importDraft(board, altered)
  await board.locator('[data-testid="review-notice"][role="alert"]').waitFor()
  assert.equal(await field('comment').inputValue(), comment)
  assert.equal(await field('sourceUrl').inputValue(), credit.sourceUrl)
  assert.equal(await board.locator('a[href^="ftp:"]').count(), 0)
  const sourceOnly = structuredClone(value)
  sourceOnly.issue.proposalId = null
  sourceOnly.issue.comment = 'Mô phỏng: chỉ đối chiếu ảnh gốc.'
  sourceOnly.credit = { title: null, creditedArtist: null, sourceUrl: null }
  await importDraft(board, sourceOnly)
  await pair.locator('[data-pane="comparison"][data-load="missing"]').waitFor()
  assert.ok(await action('zoom-in').isDisabled())
  assert.equal(await board.getAttribute('data-proposal-id'), '')
  await verifyTarget(board, sourceOnly.issue.viewId, null)
  assert.equal(await field('comment').inputValue(), sourceOnly.issue.comment)
  assert.equal(await field('title').inputValue(), '')
  assert.equal(await field('creditedArtist').inputValue(), '')
  assert.equal(await field('sourceUrl').inputValue(), '')
  const missingLabelIds = []
  for (const key of ['title', 'creditedArtist', 'sourceUrl']) {
    const described = await field(key).getAttribute('aria-describedby')
    assert.ok(described && (await board.locator('#' + described).innerText()).trim(), 'Missing credit needs a field-specific label')
    missingLabelIds.push(described)
  }
  assert.equal(new Set(missingLabelIds).size, 3)
  const third = await exportDraft(page, evidence, 'source-only')
  assert.deepEqual(third.value, sourceOnly)
  const importedSource = await verifyUnpairedDraft(page, 'imported-source-only', sourceOnly.issue.region)
  await show('subject')
  await waitImages(pair)
  await field('proposalId').selectOption('')
  const selectedSource = await verifyUnpairedDraft(page, 'selected-source-only', dossier.views.find(view => view.kind === 'subject').sourceCrop)
  receipt.draft = {
    unpaired: [importedSource, selectedSource],
    fixture: true, examples: [file, second.file, third.file], exactRoundTrip: true, invalidUrlRejected: true,
    region, viewId: value.issue.viewId, proposalId: value.issue.proposalId, sourceOnly: true, missingLabelIds,
  }
}

async function verifyLabControls(page, evidence, receipt) {
  const { board, action } = selectors(page)
  const lab = board.getByTestId('review-lab')
  assert.equal(await lab.locator('video').count(), 0)
  await lab.locator('summary').click()
  const stills = []
  for (const distance of ['near', 'far']) {
    await action(distance).click()
    const images = lab.locator('img')
    await images.first().waitFor({ state: 'visible' })
    const paths = await images.evaluateAll(async elements => Promise.all(elements.map(async image => {
      await image.decode()
      return new URL(image.currentSrc).pathname
    })))
    assert.deepEqual(paths.sort(), ['lit', 'shaded'].map(light => `/foundation/review/lab/${distance}-${light}.png`))
    stills.push(...paths)
    await lab.screenshot({ path: path.join(evidence, `lab-${distance}.png`), animations: 'disabled' })
  }
  assert.equal(await lab.locator('video').count(), 0)
  assert.equal(await page.evaluate(() => performance.getEntriesByType('resource').filter(entry => entry.name.endsWith('.webm')).length), 0)
  await action('show-clips').click()
  const videos = lab.locator('video')
  await videos.first().waitFor({ state: 'visible' })
  assert.equal(await videos.count(), 2)
  const initial = await videos.evaluateAll(nodes => nodes.map(video => ({
    path: new URL(video.src || video.querySelector('source').src).pathname,
    paused: video.paused, autoplay: video.autoplay, seconds: video.currentTime, controls: video.controls, preload: video.preload,
  })))
  assert.deepEqual(initial.map(item => item.path).sort(), ['/foundation/review/lab/after.webm', '/foundation/review/lab/before.webm'])
  assert.ok(initial.every(item => item.controls && item.paused && !item.autoplay && item.seconds === 0 && item.preload === 'metadata'))
  const played = []
  for (let i = 0; i < initial.length; i++) {
    const video = videos.nth(i)
    await video.press('Space')
    const handle = await video.elementHandle()
    try {
      await page.waitForFunction(node => node.currentTime > .04, handle, { timeout: 8000 })
      if (!await video.evaluate(node => node.paused)) await video.press('Space')
      await page.waitForFunction(node => node.paused, handle, { timeout: 4000 })
    } finally { await handle?.dispose() }
    const stats = await video.evaluate(node => ({ duration: node.duration, time: node.currentTime, paused: node.paused }))
    assert.ok(Math.abs(stats.duration - 3) < .045 && stats.time > 0 && stats.paused)
    played.push(stats)
  }
  await lab.screenshot({ path: path.join(evidence, 'lab-clips-opt-in.png') })
  await action('show-clips').click()
  assert.equal(await videos.count(), 0)
  receipt.lab = { stills, initial, played, autoPlay: false, removedWhenClosed: true }
}

export async function verifyReview(page, url, evidence, receipt) {
  const { dossiers, manifest } = await dossierRecords()
  await reviewSources(manifest)
  const dossier = dossiers.find(item => item.sceneId === 'A02')
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto(new URL('/foundation.html?theme=light', url).href, { waitUntil: 'domcontentloaded' })
  await page.locator('[data-phase=ready]').waitFor()
  const jump = page.locator('nav a[href="#art-review"]')
  await jump.focus()
  await page.keyboard.press('Enter')
  await page.waitForURL('**/foundation.html?theme=light#art-review')
  const { board, tab } = selectors(page)
  await board.waitFor({ state: 'visible' })
  assert.equal(await board.getAttribute('data-scene-id'), dossier.sceneId)
  assert.equal(await board.getAttribute('data-view-kind'), 'overall')
  assert.equal(await tab('overall').getAttribute('aria-selected'), 'true')
  assert.equal(await board.getByTestId('simulation-label').count(), 0)
  const result = { sceneId: dossier.sceneId, sourceHash: dossier.sourceHash, geometry: [] }
  receipt.review = result
  await verifyPairGeometry(page, dossier, evidence, result)
  await verifyDraft(page, dossier, evidence, result)
  await verifyLabControls(page, evidence, result)
}

export async function verifyReviewFixtures(page, url, evidence, receipt) {
  const { dossiers } = await dossierRecords()
  const dossier = dossiers.find(item => item.sceneId === 'A02')
  const { pair, action, field, board, tab } = selectors(page)
  receipt.reviewFixtures = []
  for (const fixture of ['zero', 'one', 'many', 'missing', 'corrupt', 'long-url']) {
    const width = fixture === 'long-url' ? 320 : 1080
    await page.setViewportSize({ width, height: 870 })
    await page.goto(new URL(`/foundation.html?reviewFixture=${fixture}#art-review`, url).href, { waitUntil: 'domcontentloaded' })
    await page.locator('[data-phase=ready]').waitFor()
    const label = board.getByTestId('simulation-label')
    await label.waitFor({ state: 'visible' })
    const text = await label.innerText()
    assert.match(text, /mô phỏng|simulat/i)
    const source = pair.locator('[data-pane="source"] img')
    await source.waitFor({ state: 'visible' })
    assert.equal(await source.evaluate(async image => { await image.decode(); return image.naturalWidth }), 600)
    const count = await board.getAttribute('data-render-count')
    if (fixture === 'zero') assert.equal(count, '0')
    if (fixture === 'one') assert.equal(count, '1')
    if (fixture === 'many') assert.ok(Number(count) > 1)
    if (['zero', 'missing', 'corrupt'].includes(fixture)) {
      const state = fixture === 'corrupt' ? 'error' : 'missing'
      await pair.locator(`[data-pane="comparison"][data-load="${state}"]`).waitFor()
      assert.ok(await action('zoom-in').isDisabled())
      assert.match(await board.getByTestId('compare-pair-reason').innerText(), /Cần đủ hai ảnh/i)
      await board.locator('.reviewChecklist summary').click()
      await board.locator('.reviewChecklist li').first().waitFor()
      assert.ok(await action('zoom-out').isDisabled())
      assert.ok((await board.innerText()).includes(dossier.checklist[0]), `Retain source checklist: ${fixture}`)
      const initial = await pair.getAttribute('data-region')
      await pair.focus()
      await page.keyboard.press('=')
      assert.equal(await pair.getAttribute('data-region'), initial)
    } else {
      await waitImages(pair)
      assert.ok(await action('zoom-in').isEnabled())
    }
    const navigation = []
    if (fixture === 'one' || fixture === 'many') {
      await tab('overall').focus()
      for (const [key, kind, sample] of [
        ['ArrowRight', 'subject', 'near-lit'], ['End', 'addition', 'near-shaded'], ['Home', 'overall', 'far-lit'],
      ]) {
        await page.keyboard.press(key)
        assert.equal(await tab(kind).getAttribute('aria-selected'), 'true')
        assert.ok(await tab(kind).evaluate(button => button === document.activeElement), 'Keep roving tab focus')
        const missing = fixture === 'one' && kind !== 'overall'
        if (missing) await pair.locator('[data-pane="comparison"][data-load="missing"]').waitFor()
        else {
          await waitImages(pair)
          const src = await pair.locator('[data-pane="comparison"] img').getAttribute('src')
          assert.equal(src, '/foundation/review/lab/' + sample + '.png')
        }
        assert.equal(await action('zoom-in').isDisabled(), missing)
        navigation.push({ key, kind, sample: missing ? null : sample })
      }
    }
    if (fixture === 'long-url') {
      const link = board.locator('.reviewUrl')
      const value = await field('sourceUrl').inputValue()
      assert.ok(value.length > 1000)
      assert.equal(await link.getAttribute('href'), value)
      assert.ok((await link.innerText()).includes(new URL(value).hostname))
      assert.equal(await link.getAttribute('rel'), 'noopener noreferrer')
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
    const screenshot = `fixture-${fixture}.png`
    await board.screenshot({ path: path.join(evidence, screenshot), animations: 'disabled' })
    const sample = { id: fixture, simulated: true, label: text, count, width, screenshot, navigation, zoomDisabled: await action('zoom-in').isDisabled() }
    receipt.reviewFixtures.push(sample)
    if (['zero', 'one', 'missing', 'corrupt'].includes(fixture)) {
      await tab('subject').click()
      const expected = dossier.views.find(view => view.kind === 'subject').sourceCrop
      sample.unpaired = await verifyUnpairedDraft(page, fixture, expected, fixture === 'corrupt' ? 'error' : 'missing')
    }
  }
  await verifyUnavailableSource(page, url, evidence, receipt, dossier)
}

// Keep the normal "missing" fixture label. Intercept only the JPG on this QA
// navigation to model a slow source followed by invalid local bytes. Never
// suppress actual HTTP failures or overwrite a file in either checkout.
async function verifyUnavailableSource(page, url, evidence, receipt, dossier) {
  const { board, pair, action } = selectors(page)
  const source = new URL('/foundation/review/sources/' + encodeURIComponent(dossier.filename), url).href
  let release
  const complete = new Promise(resolve => { release = resolve })
  const corrupt = async route => {
    await complete
    await route.fulfill({ status: 200, contentType: 'image/jpeg', body: Buffer.from([0xff, 0xd8, 0xff, 0xd9]) })
  }
  await page.route(source, corrupt)
  try {
    const requested = page.waitForRequest(source, { timeout: 25000 }).catch(error => error)
    await page.setViewportSize({ width: 768, height: 900 })
    await page.goto(new URL('/foundation.html?reviewFixture=missing#art-review', url).href, { waitUntil: 'domcontentloaded' })
    await page.locator('[data-phase=ready]').waitFor()
    const label = await board.getByTestId('simulation-label').innerText()
    assert.match(label, /mô phỏng|simulat/i)
    await pair.scrollIntoViewIfNeeded()
    const transfer = await requested
    if (transfer instanceof Error) throw transfer
    await pair.locator('[data-pane="comparison"][data-load="missing"]').waitFor()
    await pair.locator('[data-pane="source"][data-load="loading"]').waitFor()
    assert.ok(await action('use-region').isDisabled(), 'Do not attach a crop before decoding')
    release()
    await pair.locator('[data-pane="source"][data-load="error"]').waitFor()
    assert.ok(await action('use-region').isDisabled(), 'No annotation on an empty pair')
    assert.ok(await action('zoom-in').isDisabled())
    await board.locator('.reviewChecklist summary').click()
    assert.ok((await board.innerText()).includes(dossier.checklist[0]))
    const screenshot = 'fixture-invalid-source.png'
    await board.screenshot({ path: path.join(evidence, screenshot), animations: 'disabled' })
    receipt.unavailableReview = {
      simulated: true, label, screenshot, source: new URL(transfer.url()).pathname,
      method: 'Local intercepted JPEG, delayed then incomplete bytes with status 200',
      sourceStates: ['loading', 'error'], partnerState: 'missing', attachDisabled: true, checklistVisible: true,
    }
  } finally {
    release()
    await page.unroute(source, corrupt)
  }
}
