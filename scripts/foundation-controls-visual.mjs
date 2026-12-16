import assert from 'node:assert/strict'
import path from 'node:path'
import { settleLayout } from './foundation-settings-proof.mjs'

// Measure Chromium's used colors, not just the variables declaring the palette.
// The active contract is opaque paper. Composite translucent fills recursively
// against their parent; an unmeasurable control background is never a pass.
export function sampleControl(el) {
  const node = el.matches('input[type=radio]') ? el.closest('label') : el
  const style = getComputedStyle(node)
  const frame = node.getBoundingClientRect()
  const color = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  const rgba = value => {
    color.clearRect(0, 0, 1, 1)
    color.fillStyle = value
    color.fillRect(0, 0, 1, 1)
    return [...color.getImageData(0, 0, 1, 1).data]
  }
  const blend = ([r, g, b, a], under) => [r, g, b].map((v, i) => (v * a + under[i] * (255 - a)) / 255)
  const behind = n => {
    if (!n) return [255, 255, 255]
    const paint = getComputedStyle(n)
    const fill = rgba(paint.backgroundColor)
    if (paint.backgroundImage !== 'none') throw Error('Control sits over an image: ' + n.className)
    return fill[3] === 255 ? fill.slice(0, 3) : blend(fill, behind(n.parentElement))
  }
  const luminance = rgb => rgb.reduce((sum, c, i) => {
    const x = c / 255
    return sum + [.2126, .7152, .0722][i] * (x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4)
  }, .05)
  const ratio = (a, b) => Math.max(luminance(a), luminance(b)) / Math.min(luminance(a), luminance(b))
  const css = rgb => '#' + rgb.map(c => Math.round(c).toString(16).padStart(2, '0')).join('')
  const outer = behind(node.parentElement)
  const bg = behind(node)
  const opacity = +style.opacity
  const composite = rgb => blend([...rgb, opacity * 255], outer)
  const effective = composite(bg)
  const foreground = composite(blend(rgba(style.webkitTextFillColor || style.color), bg))
  const stroke = composite(blend(rgba(style.borderTopColor), bg))
  const outline = blend(rgba(style.outlineColor), outer)
  const marks = ['::before', '::after'].map(pseudo => {
    const s = getComputedStyle(node, pseudo)
    return { content: s.content, width: s.width, height: s.height, left: s.left, right: s.right,
      display: s.display, visibility: s.visibility, opacity: Number(s.opacity),
      contrast: ratio(blend(rgba(s.backgroundColor), outer), outer) }
  })
  return {
    tag: node.tagName, role: el.getAttribute('role'), action: el.dataset.action, variant: node.dataset.variant,
    label: node.innerText.trim().replace(/\s+/g, ' '), ariaLabel: el.getAttribute('aria-label'),
    description: (el.getAttribute('aria-describedby') || '').split(/\s+/)
      .map(id => document.getElementById(id)?.innerText?.trim()).filter(Boolean),
    focus: document.activeElement === el, focusVisible: el.matches(':focus-visible'),
    hovered: node.matches(':hover'), active: node.matches(':active'), disabled: el.matches(':disabled,[aria-disabled=true]'),
    selected: el.checked ?? el.getAttribute('aria-pressed') ?? el.getAttribute('aria-current'),
    width: frame.width, height: frame.height, x: frame.x, y: frame.y,
    visible: frame.bottom > 0 && frame.top < innerHeight && frame.right > 0 && frame.left < innerWidth,
    ink: css(foreground), fill: css(effective), paper: css(outer), stroke: css(stroke), opacity,
    contrast: ratio(foreground, effective), edge: Math.max(ratio(stroke, outer), ratio(effective, outer)),
    border: parseFloat(style.borderTopWidth), borderStyle: style.borderTopStyle,
    outline: parseFloat(style.outlineWidth), outlineStyle: style.outlineStyle,
    focusColor: css(outline), focusContrast: ratio(outline, outer), offset: parseFloat(style.outlineOffset),
    decoration: style.textDecorationLine, transform: style.transform, shadow: style.boxShadow, marks,
    font: style.fontFamily, weight: style.fontWeight, size: style.fontSize, lineHeight: style.lineHeight,
  }
}

function targetInventory(selector) {
  const scope = document.querySelector(selector)
  // getClientRects can force layout for the locked children of a closed
  // details in Chromium. The disclosure's first summary remains actionable.
  const folded = n => {
    for (let group = n.closest('details:not([open])'); group; group = group.parentElement?.closest('details:not([open])')) {
      if (!group.querySelector(':scope > summary')?.contains(n)) return true
    }
    return false
  }
  const active = n => !folded(n) && !n.closest('[hidden],[inert]') && n.getClientRects().length &&
    getComputedStyle(n).visibility === 'visible'
  const targets = [...scope.querySelectorAll('a[href],button,summary,select,input:not([type=hidden]),textarea')]
    .filter(active).map(n => {
      const surface = n.matches('input:is([type=radio],[type=checkbox])') ? n.closest('label') : n
      const box = surface.getBoundingClientRect()
      // Side marks intentionally sit outside the border. Measure actual text
      // runs, not the decorative pseudo-element included in scrollWidth.
      const walker = document.createTreeWalker(surface, NodeFilter.SHOW_TEXT)
      const range = document.createRange()
      let overflow = 0
      while (walker.nextNode()) {
        const text = walker.currentNode
        if (!text.textContent.trim()) continue
        range.selectNodeContents(text)
        for (const r of range.getClientRects()) {
          if (r.width && r.height) overflow = Math.max(overflow, box.left - r.left, r.right - box.right,
            box.top - r.top, r.bottom - box.bottom)
        }
      }
      return {
        label: surface.innerText.trim().replace(/\s+/g, ' ').slice(0, 90),
        tag: n.tagName, type: n.type, name: n.name, action: n.dataset.action, id: n.id,
        dest: n.dataset.mapView ?? n.dataset.viewpoint, width: box.width, height: box.height,
        overflow, scrollOverflow: surface.scrollWidth - surface.clientWidth, aria: n.getAttribute('aria-label'),
        disabled: n.matches(':disabled,[aria-disabled=true]'),
        symbols: [...surface.querySelectorAll('svg')].map(svg => ({
          hidden: svg.getAttribute('aria-hidden'), stroke: getComputedStyle(svg).stroke,
          fill: getComputedStyle(svg).fill, focusable: svg.tabIndex, viewBox: svg.getAttribute('viewBox'),
        })),
      }
    })
  return { width: innerWidth, height: innerHeight, lang: scope.closest('main')?.lang,
    overflow: document.documentElement.scrollWidth - innerWidth, targets }
}

export function inspector(page, evidence, proof) {
  const record = (condition, explanation) => {
    if (!condition) proof.findings.push(explanation)
  }
  async function shot(id, subject = page) {
    await settleLayout(page)
    const file = 'controls-' + proof.id + '-' + id + '.png'
    assert.ok(!proof.screens.includes(file), 'Duplicate screenshot name: ' + file)
    await subject.screenshot({ path: path.join(evidence, file), timeout: 18000 })
    proof.screens.push(file)
  }
  async function targets(id, scope = '.study') {
    const data = proof.targets[id] = await page.evaluate(targetInventory, scope)
    assert.ok(data.targets.length, 'Visible controls for ' + scope)
    record(data.overflow <= 1, id + ': document wider by ' + data.overflow)
    for (const row of data.targets) {
      const key = id + '/' + (row.action || row.name || row.label || row.id)
      record(row.width >= 48 && row.height >= 48, key + ': hit area ' + row.width + '×' + row.height)
      if (row.tag === 'BUTTON' || row.tag === 'A' || row.tag === 'SUMMARY') {
        record(row.label.length > 0, key + ': no visible touch label')
        record(row.overflow <= 1, key + ': hidden text ' + row.overflow)
      }
      for (const icon of row.symbols) {
        record(icon.hidden === 'true' && icon.focusable < 0, key + ': duplicate interactive SVG')
        record(!!icon.viewBox, key + ': icon missing viewport')
      }
    }
    return data
  }
  async function measure(id, locator, options = {}) {
    await settleLayout(page)
    const data = proof.styles[id] = await locator.evaluate(sampleControl)
    const key = proof.id + '/' + id
    record(data.contrast >= 4.5, key + ': text contrast ' + data.contrast)
    if (options.border) {
      record(data.border > 0 && data.border <= 2, key + ': missing thin border')
      record(data.edge >= 3, key + ': control edge contrast ' + data.edge)
    }
    if (options.focus) {
      record(data.visible && data.focus && data.focusVisible, key + ': keyboard focus is not visible')
      record(data.outline > 0 && data.outlineStyle !== 'none' && data.focusContrast >= 3, key + ': outline contrast')
      for (const [i, mark] of data.marks.entries()) {
        record(mark.display !== 'none' && mark.visibility === 'visible' && mark.opacity > 0 &&
          !['normal', 'none'].includes(mark.content) && parseFloat(mark.width) > 0 && parseFloat(mark.height) > 0 &&
          mark.contrast >= 3, key + ': missing side mark ' + i)
      }
      const [a, b] = data.marks
      record(parseFloat(a.left) < 0 && parseFloat(b.right) < 0, key + ': focus marks do not flank control')
    }
    return data
  }
  return { page, proof, shot, record, targets, measure }
}

export async function finishPaint(page) {
  await settleLayout(page)
  await page.evaluate(async () => {
    // Do not wait for, or fast-forward, independent infinite animations.
    const finite = document.getAnimations().filter(item => item.playState === 'running' && item.effect?.getComputedTiming().endTime <= 650)
    if (finite.length) await Promise.race([Promise.allSettled(finite.map(item => item.finished)),
      new Promise(resolve => setTimeout(resolve, 900))])
  })
  await settleLayout(page)
}
