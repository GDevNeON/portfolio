import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import { appRoot, verifyManifest } from './foundation-manifest.mjs'
import { validateArtDossiers } from '../src/foundation/art/validation.ts'

export async function dossierRecords() {
  const manifest = JSON.parse(await fs.readFile(path.join(appRoot, 'src/foundation/config/source-manifest.json'), 'utf8'))
  await verifyManifest(manifest)
  const route = manifest.sources.map(source => source.sourceId)
  const directory = path.join(appRoot, 'src/foundation/art/dossiers')
  const names = (await fs.readdir(directory)).filter(file => file.endsWith('.json'))
  assert.deepEqual(names.sort(), route.map(id => `${id}.json`).sort(), 'Only nine expected dossiers')
  const records = Object.fromEntries(await Promise.all(route.map(async id => [
    id, JSON.parse(await fs.readFile(path.join(directory, `${id}.json`), 'utf8')),
  ])))
  return { manifest, dossiers: validateArtDossiers(records, manifest.sources, route) }
}

export async function checkRegistry(page, url, evidence, receipt) {
  const { dossiers } = await dossierRecords()
  await page.goto(new URL('/foundation.html#art-registry', url).href, { waitUntil: 'domcontentloaded' })
  const registry = page.getByTestId('art-registry')
  await registry.waitFor()
  await page.locator('[data-phase=ready]').waitFor()
  const rows = registry.locator('details[data-scene-id]')
  assert.deepEqual(await rows.evaluateAll(items => items.map(item => item.dataset.sceneId)), dossiers.map(d => d.sceneId), 'Nine dossiers in route order')
  receipt.registry = []
  for (const dossier of dossiers) {
    const row = registry.locator(`details[data-scene-id="${dossier.sceneId}"]`)
    const summary = row.locator('summary.sceneTitle')
    assert.match(await summary.innerText(), new RegExp(dossier.sceneId))
    if (!await row.evaluate(element => element.open)) await summary.click()
    await row.locator('[data-view-kind]').first().waitFor()
    const visible = await row.innerText()
    assert.ok(visible.includes(dossier.summary), `${dossier.sceneId}: source observations available`)
    assert.ok(visible.includes(dossier.filename), `${dossier.sceneId}: exact source filename`)
    assert.equal(await row.getAttribute('data-source-hash'), dossier.sourceHash)
    assert.equal(await row.getAttribute('data-approval'), 'pending')
    assert.equal(await row.locator('[data-proposal-kind][data-approval=pending]').count(), 3)
    assert.ok(visible.includes(dossier.reviewIssues[0].comment))
    assert.equal(await row.locator('.artChecks [role=listitem]').count(), dossier.checklist.length)
    await row.locator('.artCamera summary').click()
    for (const view of dossier.views) assert.ok((await row.innerText()).includes('FOV: ' + view.camera.fov))
    const views = await row.locator('[data-view-kind]').evaluateAll(items => items.map(item => item.dataset.viewKind))
    const additions = await row.locator('[data-proposal-kind]').evaluateAll(items => items.map(item => item.dataset.proposalKind))
    assert.deepEqual(views, dossier.views.map(v => v.kind))
    assert.deepEqual(additions, dossier.extensionProposals.map(p => p.kind))
    const links = await row.locator('a[href]').evaluateAll(items => items.map(item => item.getAttribute('href')))
    const expected = dossier.extensionProposals.flatMap(p => [p.media, p.before]).filter(Boolean)
    for (const href of expected) assert.ok(links.includes(href), `Registry links to ${href}`)
    const screenshot = `${dossier.sceneId}-registry.png`
    await row.screenshot({ path: path.join(evidence, screenshot), animations: 'disabled' })
    receipt.registry.push({ sceneId: dossier.sceneId, sourceHash: dossier.sourceHash, views, additions, media: expected, approval: 'pending', screenshot })
    await summary.click()
  }
  assert.equal(await page.locator('canvas').count(), 1)
}
