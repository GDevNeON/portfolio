import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import path from 'node:path'
import { lstat, readFile, readdir, realpath, writeFile } from 'node:fs/promises'
import { evidenceBatch, evidenceRoot } from './foundation-paths.mjs'
import { sourceIdentity } from './foundation-evidence.mjs'
import { networkCases, plannedNetwork } from './foundation-network-proof.mjs'

const expected = ['real-progress', 'boundary-hold', ...networkCases]
const hash = buffer => createHash('sha256').update(buffer).digest('hex')
const emit = (where, object) => writeFile(where, JSON.stringify(object, null, 2) + '\n', { flag: 'wx' })

async function picture(dir, file) {
  assert.ok(/^[a-z0-9-]+\.png$/i.test(file))
  const source = path.join(dir, file)
  assert.ok((await lstat(source)).isFile())
  const bytes = await readFile(source)
  assert.equal(bytes.readUInt32BE(0), 0x89504e47)
  return {
    file, bytes: bytes.length, width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), sha256: hash(bytes),
  }
}

// Always preserve a per-run index. A smoke, subset or incomplete process
// cannot overwrite or silently stand in for the requested release of evidence.
export async function indexLoading(dir, receipt, requested) {
  const attempted = receipt.network?.scenarios ?? []
  const screenshots = []
  for (const file of (await readdir(dir)).filter(f => f.endsWith('.png')).sort()) screenshots.push(await picture(dir, file))
  const result = {
    timestamp: receipt.timestamp, completedAt: receipt.completedAt, receipt: 'receipt.json', command: receipt.command,
    revision: receipt.source?.head, dirty: receipt.source?.dirty !== '',
    buildIdentity: receipt.buildIdentity, completedBuildIdentity: receipt.completedBuildIdentity,
    browser: receipt.browser, device: receipt.device, status: receipt.status, exitCode: receipt.exitCode,
    cases: expected.map(id => ({
      id, requested: requested.includes(id), status: receipt.cases.find(row => row.id === id)?.status ?? 'skipped',
    })),
    network: plannedNetwork().map(({ id, locale }) => {
      const proof = attempted.find(row => row.id === id && row.locale === locale)
      if (!proof) return { id, locale, status: 'skipped' }
      return {
        id, locale, status: proof.status, viewport: proof.viewport, simulated: proof.simulated,
        failure: proof.failure ?? proof.cleanupError, failureImage: proof.failureImage,
        frames: Object.fromEntries(Object.entries(proof.frames).map(([key, value]) => [key, {
          screen: value.screen, lifecycle: value.lifecycle, network: value.ui.network,
          status: value.ui.card ?? value.journey?.status, generation: value.generation,
          progress: value.p, target: value.target, focus: value.ui.focus,
          owners: value.owners, resources: value.resources, resumes: value.automaticResumes,
        }])),
        requests: proof.requests, faults: proof.faults, hints: proof.hints, notices: proof.notices,
      }
    }),
    scenarios: {
      progress: receipt.realProgress?.scenarios?.map(({ id, status, audit }) => ({ id, status, audit })),
      boundary: receipt.boundary?.scenarios?.map(({ id, status, audit }) => ({ id, status, audit })),
    },
    executed: receipt.cases.map(c => c.id).filter(id => expected.includes(id)),
    skipped: expected.filter(id => !receipt.cases.some(item => item.id === id)),
    unexpected: [...receipt.errors, ...receipt.failedResponses], failure: receipt.failure,
    screenshots, limitations: receipt.limitations,
  }
  await emit(path.join(dir, 'loading-matrix.json'), result)
}

// Run only after inspecting the complete ten-case suite and its screenshots.
// Never select a latest result by timestamp or touch an existing handoff.
export async function publishLoadingMatrix(name) {
  assert.ok(/^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}\.\d{3}Z-loading$/.test(name))
  const root = evidenceRoot()
  const dir = path.join(root, evidenceBatch, name)
  assert.equal(path.relative(dir, await realpath(dir)), '')
  const [contents, raw] = await Promise.all(['loading-matrix.json', 'receipt.json'].map(file => readFile(path.join(dir, file))))
  const matrix = JSON.parse(contents), receipt = JSON.parse(raw)
  assert.equal(matrix.command, receipt.command)
  assert.ok(/--suite loading$/.test(matrix.command))
  for (const result of [matrix, receipt]) {
    assert.equal(result.status, 'complete')
    assert.equal(result.exitCode, 0)
    assert.equal(result.buildIdentity, matrix.buildIdentity)
    assert.equal(result.completedBuildIdentity, matrix.buildIdentity)
  }
  assert.equal(await sourceIdentity(), matrix.buildIdentity, 'Source changed after the final run')
  assert.deepEqual(matrix.executed, expected)
  assert.deepEqual(matrix.skipped, [])
  assert.deepEqual(matrix.unexpected, [])
  assert.ok(matrix.cases.every(row => row.status === 'pass'))
  assert.equal(matrix.network.length, plannedNetwork().length)
  assert.ok(matrix.network.every(row => row.status === 'pass' && Object.values(row.frames).some(frame => frame.screen)))
  assert.ok(matrix.screenshots.length)
  for (const shot of matrix.screenshots) assert.deepEqual(await picture(dir, shot.file), shot)
  const indexed = new Set(matrix.screenshots.map(row => row.file))
  for (const scenario of matrix.network) for (const frame of Object.values(scenario.frames)) {
    if (frame.screen) assert.ok(indexed.has(frame.screen))
  }
  const base = path.posix.join(evidenceBatch, name)
  const overview = {
    ...matrix, evidenceDirectory: base, indexSha256: hash(contents), receiptSha256: hash(raw),
    receipt: base + '/receipt.json', index: base + '/loading-matrix.json',
    pathNote: 'Resolve screenshot and frame names relative to evidenceDirectory, not the project root.',
    verifiedAt: new Date().toISOString(),
  }
  await emit(path.join(root, 'loading-matrix.json'), overview)
  return { base, buildIdentity: matrix.buildIdentity, cases: matrix.executed.length, screenshots: indexed.size }
}
