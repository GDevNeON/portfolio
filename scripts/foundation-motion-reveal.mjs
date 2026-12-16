import assert from 'node:assert/strict'
import { closeSettings, settleLayout } from './foundation-settings-proof.mjs'
import { action, camera, idle, inventory, legible, readyToRead, resting, settled, summary, verifyOwner, visual, world } from './foundation-motion-observe.mjs'

// Queue an interruption in the document, not on a round trip to Playwright:
// a 200 ms gesture can otherwise be over by the time IPC returns. No seek,
// pause(), timeScale(), fake clocks, ticker callbacks, or replacement GSAP.
function arm(action) {
  const a = window.__motionAudit
  const before = a.glyph()
  const replay = a.button('replay-motion')
  a.result = new Promise(resolve => {
    const result = { action, before, frames: [], events: [] }
    let done = false, requested = false, fired = false, frame, timer, start
    const cleans = []
    const changes = result.edits = []
    const edits = new MutationObserver(entries => {
      for (const entry of entries) changes.push({ at: performance.now(), type: entry.type, added: entry.addedNodes.length, removed: entry.removedNodes.length })
    })
    edits.observe(a.get('motion-text'), { subtree: true, childList: true, characterData: true })
    cleans.push(() => edits.disconnect())
    function finish(error) {
      if (done) return
      done = true
      clearTimeout(timer)
      cancelAnimationFrame(frame)
      for (const clean of cleans) clean()
      if (error) result.error = String(error)
      resolve(result)
    }
    function guarded(fn) {
      return () => { if (!done) try { fn() } catch (error) { finish(error.stack || error) } }
    }
    const event = label => result.events.push({ label, ...a.time(), view: a.glyph(), world: a.scene() })
    const command = name => {
      const target = a.button(name)
      if (!target || target.disabled || target.getAttribute('aria-disabled') === 'true') throw Error('Unavailable: ' + name)
      // click() alone does not model where the browser sent focus. A real
      // dialog restores the previously focused setting opener on dismissal.
      if (name === 'motion-settings') target.focus({ preventScroll: true })
      target.click()
    }
    function delay(ms, fn) {
      const id = setTimeout(guarded(fn), ms)
      cleans.push(() => clearTimeout(id))
    }
    const next = fn => {
      const id = requestAnimationFrame(guarded(fn))
      cleans.push(() => cancelAnimationFrame(id))
    }
    function interrupt() {
      event('interrupt')
      if (action === 'skip') command('skip-motion')
      if (action === 'leave') window.scrollBy({ top: a.get('motion-composition').getBoundingClientRect().bottom + 90, behavior: 'instant' })
      if (action === 'pause' || action === 'hidden') {
        const hide = action === 'hidden'
        if (hide) a.visibility(true)
        else command('motion-pause')
        next(() => {
          event('frozen')
          delay(720, () => {
            event('still')
            if (hide) a.visibility(false)
            else command('motion-pause')
            next(() => event('resumed'))
          })
        })
      }
      if (['locale', 'hidden-reduced', 'theme'].includes(action)) {
        if (action === 'hidden-reduced') a.visibility(true)
        command('motion-settings')
        next(() => {
          const dialog = a.get('settings-panel')
          if (!dialog.open) throw Error('No open dialog during interruption')
          event('dialog')
          if (action === 'theme') {
            const nextTheme = before.theme === 'light' ? 'dark' : 'light'
            const input = dialog.querySelector('input[name=theme][value=' + nextTheme + ']')
            input.focus({ preventScroll: true })
            a.armTheme()
            input.click()
            event('switch')
            requested = true
          } else if (action === 'locale') {
            const values = ['en', 'vi', 'en']
            const change = () => {
              dialog.querySelector('input[name=locale][value=' + values.shift() + ']').click()
              next(() => {
                event('locale')
                if (values.length) change()
                else requested = true
              })
            }
            change()
          } else {
            command('reduce-motion')
            next(() => {
              event('hidden-reduced')
              a.visibility(false)
              next(() => { event('shown-reduced'); requested = true })
            })
          }
        })
      } else requested = true
      next(() => event('next-frame'))
    }
    const inspect = guarded(() => {
      const view = a.glyph()
      if (view.run !== before.run) {
        if (view.owner && !result.pool) result.pool = a.pool()
        if (view.owner && !start) start = view
        result.frames.push(view)
        if (action !== 'play' && !fired && view.elapsed > .08 && view.offset > .02 && view.offset < .995) {
          fired = true; interrupt()
        }
        if (view.state === 'complete' && (action === 'play' || requested || !fired)) {
          result.end = view
          result.realElapsedMs = view.wall - result.input.wall
          result.tickerElapsedMs = (view.clock - result.input.clock) * 1000
          result.firstOwnerMs = start && start.wall - result.input.wall
          result.finalPool = a.pool()
          delay(200, () => { result.rest = a.glyph(); finish() })
          return
        }
      }
      frame = requestAnimationFrame(inspect)
    })
    function begin(e) {
      if (!replay.contains(e.target)) return
      document.removeEventListener('click', begin, true)
      result.input = { ...a.time(), trusted: e.isTrusted }
      const changed = new MutationObserver(guarded(() => {
        if (a.glyph().run === before.run) return
        changed.disconnect()
        inspect()
      }))
      changed.observe(a.get('motion-specimen'), { attributes: true, attributeFilter: ['data-state','data-run'] })
      cleans.push(() => changed.disconnect())
    }
    document.addEventListener('click', begin, true)
    cleans.push(() => document.removeEventListener('click', begin, true))
    timer = setTimeout(() => finish('No completed reveal after 12s'), 12000)
  })
}

function checkRun(row, duration) {
  assert.ok(!row.error, row.error)
  assert.equal(row.input.trusted, true, 'Keyboard replay')
  assert.ok(row.edits.every(e => row.action === 'locale' && e.type === 'characterData'), 'No typing, splitting or reordering child nodes')
  verifyOwner(row.pool, 'reveal', duration)
  const first = row.frames[0]
  const last = row.end
  assert.ok(first.owner && first.state === 'running', 'Observe live owner before first frame')
  assert.equal(first.run, row.before.run + 1)
  const moving = row.frames.filter(f => f.elapsed > .08 && f.elapsed < (duration + 80) / 1000 && f.offset > 0 && f.offset < 1)
  assert.ok(moving.length > 0 && moving.some(f => f.y > 0 && f.y < 3), 'Moving glyph and fractional path sampled on actual clock')
  for (const sample of row.frames) {
    const reference = sample.lang === 'en'
      ? { ...first, text: 'By the cliff, the light shifts as the traveler approaches.', word: 'light' }
      : { ...first, text: 'Bên vách núi, ánh sáng đổi nhẹ khi người lữ hành bước tới.', word: 'ánh sáng' }
    legible(sample, reference)
    assert.equal(sample.node, first.node, 'Never replace the word')
    assert.equal(sample.run, first.run)
    assert.equal(sample.duration, duration)
    assert.ok(sample.count <= 1 && sample.roots <= 1)
    if (sample.owner) assert.equal(sample.owner, first.owner, 'No unsolicited owner replacement')
  }
  settled(last); settled(row.rest); resting(row.finalPool)
  assert.deepEqual(row.rest.box, last.box)
  assert.equal(row.rest.run, last.run)
  const ev = name => row.events.find(item => item.label === name)
  if (row.action === 'play') {
    assert.ok(first.elapsed <= .08 && first.offset === 1 && first.y === 3, 'All glyphs present before the lead')
    assert.ok(Math.abs(first.box.y - last.box.y - 3) <= .1)
    let largestStep = 0
    for (const [i, frame] of row.frames.entries()) {
      const prev = row.frames[i - 1]
      if (!prev) continue
      assert.ok(frame.offset <= prev.offset + .0001 && frame.y <= prev.y + .0001)
      largestStep = Math.max(largestStep, frame.wall - prev.wall)
    }
    // Report quantization and wall time, never infer smoothness or device fps.
    row.wallDeltaMs = row.realElapsedMs - duration - 80
    row.largestObservedStepMs = largestStep
    assert.ok(row.tickerElapsedMs + 2 >= duration + 80, 'No early timeline completion')
  } else {
    assert.ok(ev('interrupt')?.view.owner, 'Action took place before motion ended')
    if (row.action === 'skip') settled(ev('next-frame').view)
    if (row.action === 'leave') assert.ok(last.region.y + last.region.height <= 0)
    if (['hidden','pause'].includes(row.action)) {
      const held = ev('frozen'), still = ev('still'), resume = ev('resumed')
      const field = row.action === 'hidden' ? 'hidden' : 'paused'
      assert.ok(held.world[field] && still.world[field] && !resume.world[field])
      assert.ok(held.view.stopped && still.view.stopped && still.wall - held.wall >= 700)
      for (const key of ['owner','elapsed','offset','y','state']) assert.equal(held.view[key], still.view[key])
      assert.equal(resume.view.owner, first.owner)
      assert.ok(resume.view.elapsed >= still.view.elapsed && resume.view.elapsed - still.view.elapsed <= resume.clock - still.clock + .003,
        'Resume without catching up the paused interval')
      assert.ok(row.frames.some(f => f.wall > still.wall && f.owner && f.elapsed > still.view.elapsed && f.offset > 0))
    } else if (row.action === 'locale') {
      const changes = row.events.filter(e => e.label === 'locale').map(e => e.view)
      assert.deepEqual(changes.map(v => v.lang), ['en','vi','en'])
      assert.ok(changes[0].text !== first.text && changes[1].text === first.text && changes[2].text === changes[0].text)
      assert.equal(last.text, changes[0].text)
      assert.ok(ev('dialog').view.owner, 'First locale choice during reveal')
    } else if (row.action === 'hidden-reduced') {
      const hidden = ev('hidden-reduced'), shown = ev('shown-reduced')
      assert.ok(hidden.world.hidden && hidden.world.reducedMotion && !shown.world.hidden && shown.world.reducedMotion)
      settled(hidden.view); settled(shown.view)
    }
  }
}

export async function actual(c, duration, mode) {
  const { page, proof } = c
  const radio = page.locator('input[name=motion-duration][value="' + duration + '"]')
  await radio.check()
  await idle(page)
  const control = action(page, 'replay-motion')
  await control.focus()
  await control.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await settleLayout(page)
  await page.evaluate(arm, mode)
  await control.press('Enter')
  const row = await page.evaluate(() => window.__motionAudit.result)
  proof.runs.push(row)
  checkRun(row, duration)
  if (['locale', 'hidden-reduced', 'theme'].includes(mode)) await closeSettings(page, 'motion-settings')
  if (mode === 'leave') {
    await page.getByTestId('motion-composition').evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
    await settleLayout(page)
    row.returned = await visual(page)
    settled(row.returned)
    assert.equal(row.returned.run, row.end.run, 'Scrolling back alone is not replay')
  }
  camera(proof.origin, await world(page))
  return row
}

export async function liveRhythms(c) {
  const { page, proof, shot } = c
  await readyToRead(page, proof)
  assert.equal(proof.initial.duration, 320)
  proof.runs = []
  for (const duration of [200, 320, 480]) {
    const row = await actual(c, duration, 'play')
    assert.equal(row.before.run, proof.initial.run + proof.runs.length - 1, 'Changing speed does not replay')
    for (const key of ['text','font','weight','pathData','box']) assert.deepEqual(row.end[key], proof.initial[key], 'Identical sample: ' + key)
  }
  await shot('rest')
}

export async function interrupted(c) {
  const { page, proof, shot } = c
  await readyToRead(page, proof)
  proof.runs = []
  for (const test of c.options.actions) {
    await actual(c, 480, test)
    await shot(test)
  }
}

export async function ownerCycles(c) {
  const { page, proof } = c
  proof.cycles = []
  for (let index = 0; index < 3; index++) {
    await readyToRead(page, proof)
    const replay = action(page, 'replay-motion')
    await replay.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
    await page.locator('input[name=motion-duration][value="480"]').check()
    const row = { before: await inventory(page), origin: proof.origin }
    proof.cycles.push(row)
    resting(row.before)
    row.live = await page.evaluate(async () => {
      const a = window.__motionAudit
      const old = window.__foundation
      const word = a.get('motion-keyword'), path = a.get('motion-path')
      a.button('replay-motion').click()
      await a.tick()
      const pool = a.pool()
      a.previous = { word, path, old }
      window.__foundationRemount()
      return pool
    })
    verifyOwner(row.live, 'reveal', 480)
    await page.waitForFunction(() => window.__foundation && window.__foundation !== window.__motionAudit.previous.old &&
      window.__foundation.diagnostics().lifecycle === 'ready')
    await settleLayout(page)
    row.replaced = await page.evaluate(() => {
      const a = window.__motionAudit
      const { word, path, old } = a.previous
      const d = old.diagnostics()
      delete a.previous
      return { pool: a.pool(), old: d.lifecycle, oldListeners: d.activeListeners, oldResources: d.resources,
        detached: !word.isConnected && !path.isConnected, transform: word.style.transform, translate: word.style.translate, offset: path.style.strokeDashoffset,
        active: a.scene() }
    })
    const end = row.replaced
    resting(end.pool)
    assert.ok(end.detached && !end.transform && !end.translate && !end.offset, 'Reverted inline styles on the former owner')
    assert.equal(end.old, 'disposed')
    assert.equal(end.oldListeners, 0); assert.equal(end.oldResources, 0)
    assert.equal(end.pool.canvas, 1)
    assert.equal(end.active.owners, 1)
    assert.equal(end.active.activeLoop, 1)
  }
  assert.equal(new Set(proof.cycles.map(row => row.live.reveal[0].context)).size, proof.cycles.length)
  assert.equal(new Set(proof.cycles.map(row => row.replaced.active.activeListeners)).size, 1)
}
