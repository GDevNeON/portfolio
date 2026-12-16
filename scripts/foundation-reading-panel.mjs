import assert from 'node:assert/strict'
import { action, choose, closeSettings, focused, radio, settleLayout, waitForQuality } from './foundation-settings-proof.mjs'
import { finishPaint } from './foundation-controls-visual.mjs'
import { safeText, textGeometry } from './foundation-controls-layout.mjs'
import { enterStudy, identity, position, readAnchor, runtime, tap } from './foundation-reading-anchor.mjs'

const sourceUrl = 'https://github.com/GDevNeON/Vixie'
const title = page => page.locator('#reading-heading')
const article = page => page.getByTestId('reading-panel')
const source = page => page.getByTestId('reading-source')

function place() {
  const root = document.querySelector('main')
  const panel = document.getElementById('reading-panel')
  const active = document.activeElement
  const frame = el => {
    const r = el.getBoundingClientRect()
    return { left:r.left, right:r.right, top:r.top, bottom:r.bottom, width:r.width, height:r.height,
      pageY:r.top + scrollY }
  }
  return {
    viewport: [innerWidth, innerHeight], scroll: scrollY, max: document.documentElement.scrollHeight - innerHeight,
    locale: root.lang, theme: root.dataset.theme, mode: root.dataset.mode, anchor: root.dataset.readingAnchor,
    rootPx: parseFloat(getComputedStyle(document.documentElement).fontSize),
    overflow: document.documentElement.scrollWidth - innerWidth,
    focus: active.dataset.testid || active.dataset.action || (active.name && active.name + ':' + active.value) || active.id || active.tagName,
    active:frame(active), panel:frame(panel), heading:frame(document.getElementById('reading-heading')),
    description:frame(document.getElementById('reading-description')), source:frame(panel.querySelector('[data-testid=reading-source]')),
    variant:panel.dataset.variant, id:panel.dataset.anchorId, expanded:document.querySelector('[data-action=open-reading]').getAttribute('aria-expanded'),
  }
}

export function pinned(c, previous, next, key, label) {
  const from = previous[key].top
  // Clamp only to document limits, never to a guessed scroll position.
  const y = next[key].pageY
  const expected = y - Math.max(0, Math.min(next.max, y - from))
  const error = Math.abs(next[key].top - expected)
  c.proof.pin.push({ label,key,from,actual:next[key].top,expected,error })
  c.record(error <= 2, label + ': ' + key + ' shifted ' + error + 'px')
}

export function samePose(original, next) {
  for (const k of ['cameraProgress','cameraTargetProgress','cameraPose','cameraMatrix','cameraSeconds','paused','reducedMotion']) {
    assert.deepEqual(next[k], original[k], 'Retain ' + k)
  }
  if (original.paused || original.reducedMotion) assert.equal(next.ambientSeconds, original.ambientSeconds)
  if (next.lifecycle === 'ready') {
    assert.deepEqual(next.worldLights, original.worldLights)
    assert.equal(next.exposure, original.exposure)
    if (original.viewport.width === next.viewport.width && original.viewport.height === next.viewport.height) {
      assert.deepEqual(next.projectionMatrix, original.projectionMatrix)
    }
  }
}

export async function locate(c, label) {
  const { page, proof, record } = c
  await finishPaint(page)
  const row = { label, ...await page.evaluate(place), live: await runtime(page) }
  proof.reading.push(row)
  assert.equal(row.id, identity)
  assert.equal(row.expanded, 'true')
  assert.ok(row.mode === 'reading' && row.anchor === 'reading-panel')
  assert.equal(row.live.readingAnchor, row.anchor)
  assert.equal(row.live.mode, row.mode)
  assert.ok(row.live.anchorStudy && row.live.cameraProgress > 0)
  assert.notEqual(row.focus, 'BODY')
  record(row.overflow <= 1 && row.panel.left >= -1 && row.panel.right <= row.viewport[0] + 1,
    label + ': panel or document horizontal overflow')
  samePose(proof.pose, row.live)
  return row
}

function typography(p) {
  const ruler = document.createElement('span')
  ruler.style.cssText = 'position:absolute;visibility:hidden;display:block;width:62ch;inset:0 auto auto 0;border:0;padding:0'
  p.append(ruler)
  const width62 = ruler.getBoundingClientRect().width
  ruler.remove()
  const css = getComputedStyle(p)
  const range = document.createRange()
  range.selectNodeContents(p)
  const lines = new Map()
  for (const r of range.getClientRects()) {
    if (!r.width || !r.height) continue
    const y = Math.round(r.top+r.height/2)
    const line = lines.get(y)
    lines.set(y, line ? [Math.min(line[0],r.left),Math.max(line[1],r.right)] : [r.left,r.right])
  }
  const text = p.innerText.trim().replace(/\s+/g,' ')
  return { text, lines:lines.size, width62, family:css.fontFamily, size:parseFloat(css.fontSize),
    maximum:Math.max(0,...[...lines.values()].map(([left,right]) => right-left)), visible:p.checkVisibility({ checkOpacity:true, checkVisibilityCSS:true }),
    hidden:!!p.closest('[hidden],[aria-hidden=true],[inert]') }
}

async function content(c, id, variant) {
  const { page, proof, targets, measure, record, shot } = c
  const row = await locate(c, id)
  const panel = article(page)
  const body = page.getByTestId('reading-description')
  const marker = page.getByTestId('reading-marker')
  const image = page.getByTestId('reading-image').locator('img')
  await image.evaluate(el => el.decode())
  assert.equal(row.variant, variant)
  assert.equal(await marker.getAttribute('data-anchor-id'), identity)
  const path = await marker.locator('svg path:last-of-type').getAttribute('d')
  assert.ok(path && path === proof.anchors[0].guide, 'Same crystal mark in scene and reading panel')
  assert.equal(await source(page).getAttribute('href'), sourceUrl)
  assert.equal(await page.locator('#vixie-mobile a').getAttribute('href'), sourceUrl)
  assert.match(await title(page).innerText(), /Vixie/)
  assert.ok(await panel.getByRole('heading',{ name:/Vixie/ }).count() >= 1)
  row.tree = await panel.ariaSnapshot()
  assert.match(row.tree, /Vixie/)
  row.type = await body.evaluate(typography)
  const { type } = row
  record(type.visible && !type.hidden && type.text.length > proof.intro.length, id + ': long form absent')
  record(type.size >= 18 * row.rootPx / 16 && type.family.includes('Spectral'), id + ': reading face and size')
  record(type.maximum > 0 && type.maximum <= type.width62 + 1, id + ': reading line exceeds 62ch')
  const words = type.text.split(/\s+/).filter(word => word.length > 1)
  record(words.every(word => row.tree.includes(word)), id + ': essential text missing in the accessibility tree')
  row.ink = await panel.locator('#reading-heading, #reading-description').evaluateAll(textGeometry)
  assert.equal(row.ink.length, 2)
  safeText(row.ink, record, id)
  row.image = await image.evaluate(img => {
    const rect = img.getBoundingClientRect(), css = getComputedStyle(img)
    return { path:new URL(img.currentSrc).pathname, natural:[img.naturalWidth,img.naturalHeight],
      width:rect.width, height:rect.height, alt:img.alt, fit:css.objectFit, clip:css.clipPath,
      area:img.closest('figure')?.getBoundingClientRect().toJSON() }
  })
  assert.deepEqual(row.image.natural, [1080,2408])
  assert.match(row.image.path,/\/proj_mobile_3\.jpg$/)
  record(row.image.fit === 'contain' && row.image.clip === 'none' && row.image.alt.trim() &&
    row.image.width > 0 && row.image.height > 0 && row.image.width <= row.image.area.width + 1, id + ': incomplete real image')
  await targets(id, '#reading-panel')
  await measure(id + '-description', body)
  await measure(id + '-heading', title(page))
  await measure(id + '-link', source(page))
  await shot(id)
  return row
}

async function moveTo(page, target, top = 32) {
  await target.evaluate((el,y) => window.scrollBy({ top: el.getBoundingClientRect().top-y, behavior:'instant' }), top)
  await settleLayout(page)
}

async function selectFrame(c, name) {
  const input = c.page.locator('input[name=reading-frame][value="' + name + '"]')
  if (c.options.touch) await input.locator('xpath=ancestor::label[1]').tap()
  else await input.press('Space')
  assert.ok(await input.isChecked())
  await finishPaint(c.page)
  await moveTo(c.page, title(c.page))
  return content(c, name, name)
}

export async function openReader(c) {
  const { page, proof, options, shot, measure } = c
  proof.pin = []
  proof.reading = []
  await enterStudy(c)
  await position(c, .34)
  await readAnchor(c, 'selected')
  proof.pose = await runtime(page)
  const trigger = action(page, 'open-reading')
  const intro = page.getByTestId('reading-intro')
  proof.intro = (await intro.innerText()).trim().replace(/\s+/g,' ')
  assert.match(proof.intro,/Vixie/)
  assert.equal(await trigger.getAttribute('aria-expanded'), 'false')
  assert.equal(await trigger.getAttribute('data-anchor-id'), identity)
  assert.equal(await trigger.getAttribute('aria-controls'), 'reading-panel')
  assert.equal(await page.getByTestId('reading-image').count(), 0)
  await measure('scene-intro', intro)
  await trigger.scrollIntoViewIfNeeded()
  await shot('intro')
  c.opener = await trigger.elementHandle()
  await tap(c, trigger)
  await article(page).waitFor()
  await finishPaint(page)
  assert.ok(await focused(title(page)), 'Opening a reading panel focuses its title')
  const book = await content(c, 'opening', 'book')
  assert.ok(book.heading.top >= -1 && book.heading.bottom <= book.viewport[1]+1, 'Heading visible on opening')
  if (!options.touch) {
    const order = []
    for (const expected of ['reading-settings','reading-source','reading-frame','close-reading']) {
      await page.keyboard.press('Tab')
      const active = await page.evaluate(() => {
        const el = document.activeElement
        return el.dataset.action || el.dataset.testid || el.name || el.id || el.tagName
      })
      order.push(active)
      proof.tabs = order
      assert.equal(active, expected)
    }
    await page.keyboard.press('Tab')
    assert.ok(!await article(page).evaluate(el => el.contains(document.activeElement)), 'Reader is not a modal trap')
    await page.keyboard.press('Shift+Tab')
    assert.ok(await focused(action(page,'close-reading')))
    await measure('close-focus', action(page,'close-reading'), { focus:true })
  }
  await moveTo(page, title(page))
  const before = await locate(c,'hold-start')
  await page.mouse.move(Math.round(before.panel.left + before.panel.width/2), Math.round(before.heading.bottom + 4))
  await page.mouse.wheel(0, 90)
  await settleLayout(page)
  const after = await locate(c,'hold-end')
  assert.ok(after.scroll > before.scroll || after.scroll >= after.max-2, 'The page scrolls, not the camera')
  return book
}

export async function settings(c, changes, tag) {
  const { page, proof, options, shot } = c
  const opener = action(page, 'reading-settings')
  await moveTo(page, article(page), 24)
  await opener.scrollIntoViewIfNeeded()
  const start = await locate(c, tag + '-opener')
  await tap(c, opener)
  const modal = page.getByTestId('settings-panel')
  await modal.waitFor()
  const inside = () => modal.evaluate(el => el.matches('dialog:modal') && el.contains(document.activeElement))
  assert.ok(await inside())
  if (!options.touch) {
    await page.keyboard.press('Tab')
    assert.ok(await inside())
    await page.keyboard.press('Shift+Tab')
    assert.ok(await inside())
  }
  const opened = await locate(c, tag + '-open')
  pinned(c,start,opened,'panel',tag+'-open')
  for (const [field,value] of Object.entries(changes)) {
    if (options.touch) await radio(page,field,value).locator('xpath=ancestor::label[1]').tap()
    else await choose(page,field,value)
    if (field === 'quality') await waitForQuality(page,value)
    const selection = await locate(c, tag + '-' + field)
    assert.equal(field === 'quality' ? selection.live.quality : selection[field], value)
    assert.ok(await radio(page,field,value).isChecked())
    assert.ok(await inside())
    pinned(c,start,selection,'panel',tag+'-'+field)
  }
  await shot(tag + '-dialog')
  if (options.touch) {
    await action(page,'close-settings').tap()
    await modal.waitFor({ state:'hidden' })
    await finishPaint(page)
    assert.ok(await focused(opener))
  } else await closeSettings(page,'reading-settings')
  const closed = await locate(c, tag + '-closed')
  pinned(c,start,closed,'panel',tag+'-closed')
  assert.equal(closed.id, identity)
  assert.equal(closed.variant, start.variant)
  await readAnchor(c,tag+'-closed')
  const after = await content(c,tag + '-reading',start.variant)
  if ('quality' in changes) {
    const anchor = after.live.anchor, original = proof.pose.anchor
    assert.equal(anchor.id,original.id)
    assert.ok(Math.hypot(...anchor.world.map((v,i) => v-original.world[i])) <= .001, 'Quality swap attachment')
    if (after.live.viewport.width === proof.pose.viewport.width && after.live.viewport.height === proof.pose.viewport.height) {
      assert.ok(Math.max(Math.abs(anchor.x-original.x),Math.abs(anchor.y-original.y)) <= 1, 'Quality swap projection')
    }
  }
  if ('locale' in changes) assert.notEqual(after.type.text,proof.reading.find(r => r.type).type.text)
}

export async function focusSource(c, id) {
  const { page, measure } = c
  const link = source(page)
  await link.focus()
  await moveTo(page,link,48)
  assert.ok(await focused(link))
  if (!c.options.touch) await measure(id,link,{ focus:true })
  return locate(c,id)
}

async function rotate(c, width, height, tag) {
  const { page, shot, record } = c
  const before = await focusSource(c, tag + '-before')
  const handle = await source(page).elementHandle()
  await page.setViewportSize({width,height})
  await page.waitForFunction(({w,h}) => innerWidth === w && innerHeight === h,{ w:width,h:height })
  await finishPaint(page)
  const after = await locate(c, tag + '-after')
  assert.ok(await handle.evaluate(el => el.isConnected && document.activeElement === el))
  record(after.source.top >= 0 && after.source.bottom <= height, tag + ': focused source outside the resized viewport')
  pinned(c,before,after,'source',tag)
  await shot(tag+'-focus')
  await readAnchor(c,tag)
  await handle.dispose()
  await moveTo(page,title(page))
  await content(c,tag+'-text',after.variant)
}

export async function closeReader(c) {
  const { page, proof, options, shot, measure } = c
  if (options.touch) await action(page,'close-reading').tap()
  else await page.keyboard.press('Escape')
  await article(page).waitFor({ state:'hidden' })
  await finishPaint(page)
  const trigger = action(page,'open-reading')
  assert.equal(await trigger.getAttribute('aria-expanded'),'false')
  assert.ok(await c.opener.evaluate(el => el.isConnected && el === document.activeElement), 'Restore the actual opener')
  const focus = await measure('opener',trigger,{ focus: !options.touch })
  assert.ok(focus.visible && focus.y >= 0 && focus.y+focus.height <= await page.evaluate(() => innerHeight))
  const end = proof.closed = await runtime(page)
  assert.equal(end.mode,'explore')
  assert.equal(end.readingAnchor,null)
  samePose(proof.pose,end)
  await shot('closed')
  await c.opener.dispose()
}

export async function explorePanel(c) {
  const { page, options } = c
  await openReader(c)
  await selectFrame(c,'panel')
  await selectFrame(c,'plain')
  await selectFrame(c,'book')
  if (options.double) {
    // Specify which edge the visitor is reading. Focused frame choices
    // keep the label in place; the title keeps the start of the article.
    await title(page).focus()
    await moveTo(page,article(page),24)
    const before = await locate(c,'normal-text')
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%' })
    await finishPaint(page)
    const after = await content(c,'double','book')
    assert.equal(after.rootPx,32)
    pinned(c,before,after,'panel','double')
  }
  if (options.changes) await settings(c,options.changes,'switch')
  if (options.resize) await rotate(c,...options.resize,'resize')
  await closeReader(c)
}
