import assert from 'node:assert/strict'
import path from 'node:path'
import { full, compressed, annex } from './foundation-progress-wire.mjs'
import { networkWire } from './foundation-network-wire.mjs'
import { copy, networkProbe } from './foundation-network-probe.mjs'
import { failureWhileReading, offlineBefore, permanentFailure, retryTwice, unmodified } from './foundation-network-recovery.mjs'
import { midTransfer, optionalFailure, reconnectDecoder } from './foundation-network-journey.mjs'

const large = { locale: 'vi', width: 1280, height: 800 }
const compact = { locale: 'en', width: 390, height: 844 }
const narrow = { locale: 'en', width: 320, height: 800 }
const requests = {
  'unmodified-load': [unmodified, [{ ...large, unmodified: true }]],
  'offline-before-start': [offlineBefore, [
    { ...large, hints: true, startOffline: true, disconnected: full, paced: [full] },
  ]],
  'offline-mid-transfer': [midTransfer, [
    { ...large, hints: true, paced: [annex.full] },
  ]],
  reconnect: [reconnectDecoder, [
    { ...compact, hints: true, disconnected: compressed[2], paced: [compressed[2]] },
  ]],
  'optional-failure': [optionalFailure, [
    { ...large, hints: true, missing: annex.detail },
    { ...compact, hints: true, missing: annex.detail },
  ]],
  'whole-scene-failure': [permanentFailure, [
    { ...large, hints: true, missing: full },
    { ...narrow, hints: true, paced: [full] },
  ]],
  'retry-twice': [retryTwice, [
    { ...large, paced: [full] },
    { ...compact, paced: [full] },
  ]],
  'failure-while-reading': [failureWhileReading, [
    { ...large, width: 768, height: 960, hints: true, paced: [full] },
  ]],
}
export const networkCases = Object.keys(requests)
export const plannedNetwork = () => Object.entries(requests).flatMap(([id, [, variants]]) =>
  variants.map(({ locale }) => ({ id, locale })))

async function runOne(page, origin, wire, evidence, proof, options, test) {
  const control = networkProbe(page, evidence, proof)
  let channel
  page.setDefaultTimeout(24000)
  try {
    channel = await networkWire({ page, origin, wire, proof, options })
    const query = options.unmodified ? '' : '?locale=' + options.locale
    const response = await page.goto(origin + '/foundation.html' + query, { waitUntil: 'domcontentloaded' })
    assert.equal(response.status(), 200)
    await test({ ...control, ...channel, options })
    channel.assertDelivery()
    proof.status = 'pass'
  } catch (error) {
    proof.status = 'failed'
    proof.failure = error.stack ?? String(error)
    if (!page.isClosed()) {
      try { proof.last = await page.evaluate(control.snapshot) } catch (e) { proof.snapshotError = String(e) }
      try {
        proof.failureImage = 'network-' + proof.id + '-' + proof.locale + '-failure.png'
        await page.screenshot({ path: path.join(evidence, proof.failureImage), timeout: 10000 })
      } catch (e) { proof.imageError = String(e) }
    }
  } finally {
    try {
      if (!options.unmodified && !page.isClosed()) {
        proof.notices = await page.evaluate(() => window.__networkAudit.changes)
        for (const row of proof.notices) {
          assert.equal(row.role, 'status')
          assert.equal(row.atomic, 'true')
          assert.equal(row.message, row.state === 'online' ? undefined : copy[proof.locale][row.state])
        }
      }
      await channel?.close()
    } catch (error) {
      proof.status = 'failed'
      proof.cleanupError = error.stack ?? String(error)
    }
    proof.completedAt = new Date().toISOString()
  }
}

export async function verifyNetworkEntry(id, page, origin, wire, evidence, receipt) {
  const [test, variants] = requests[id]
  const browser = page.context().browser()
  if (!receipt.network) {
    receipt.network = { scenarios: [], planned: plannedNetwork() }
    receipt.limitations.push(
      'An unmodified local load has no Playwright routes, offline overrides, page initialization scripts or test asset headers.',
      'Other cases simulate asset failures in isolated pages. The Vite shell is reachable. CDP overrides only page network hints; no system connection is changed.',
      '404s, blocked requests, corrupt bytes and early EOF are controlled fixtures. Mid-transfer closes only the local HTTP response after a verified partial read.',
      'Content destinations and keyboard order are checked locally; external links are not followed. No device, provider or production availability claim.')
  }
  const results = []
  for (const [index, options] of variants.entries()) {
    const viewport = { width: options.width, height: options.height }
    const surface = index === 0 ? page : await browser.newPage({ viewport, locale: 'en-US' })
    const proof = {
      id, locale: options.locale, viewport, status: 'incomplete', timestamp: new Date().toISOString(),
      simulated: !options.unmodified, options, frames: {}, content: {},
    }
    receipt.network.scenarios.push(proof)
    try {
      if (index === 0 && !options.unmodified) await surface.setViewportSize(viewport)
      await runOne(surface, origin, wire, evidence, proof, options, test)
    } finally { await surface.close() }
    results.push(proof.status)
    for (const event of proof.errors ?? []) receipt.errors.push({ id, locale: options.locale, ...event })
  }
  return results.every(status => status === 'pass') ? 'pass' : 'failed'
}
