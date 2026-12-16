import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { appRoot, expectedSources, jpegDimensions, sourceRoot } from './foundation-manifest.mjs'
import { evidenceRoot } from './foundation-paths.mjs'
import { gitIdentity, sourceIdentity } from './foundation-evidence.mjs'

function verifySourceBytes(source, bytes) {
  const sha256 = createHash('sha256').update(bytes).digest('hex')
  assert.equal(sha256, source.sha256, `Source hash mismatch: ${source.filename}`)
  assert.equal(bytes.length, source.bytes, `Source size mismatch: ${source.filename}`)
  assert.deepEqual(jpegDimensions(bytes), { width: source.width, height: source.height })
}

// Check every ancestor. Do not follow directory links or Windows junctions.
async function directoryExists(directory, create = false) {
  const full = path.resolve(directory)
  let part = path.parse(full).root
  for (const name of full.slice(part.length).split(path.sep)) {
    part = path.join(part, name)
    let stat
    try { stat = await fs.lstat(part) } catch (error) {
      if (error.code !== 'ENOENT') throw error
      if (!create) return false
      await fs.mkdir(part)
      stat = await fs.lstat(part)
    }
    assert.ok(stat.isDirectory() && !stat.isSymbolicLink(), `Expected a plain directory: ${part}`)
  }
  assert.equal(path.relative(full, await fs.realpath(full)), '', `Redirected directory: ${full}`)
  return true
}

async function readSource(directory, source) {
  const filename = path.join(directory, source.filename)
  const info = await fs.lstat(filename)
  assert.ok(info.isFile() && info.nlink === 1, `Expected an unlinked regular file: ${source.filename}`)
  const handle = await fs.open(filename, 'r')
  try {
    const opened = await handle.stat()
    assert.ok(info.ino === opened.ino && info.dev === opened.dev && opened.nlink === 1, `File changed: ${source.filename}`)
    const bytes = await handle.readFile()
    verifySourceBytes(source, bytes)
    return bytes
  } finally { await handle.close() }
}

export async function reviewSources(manifest, { write = false, originals = sourceRoot, publicRoot = path.join(appRoot, 'public') } = {}) {
  const target = path.join(publicRoot, 'foundation/review/sources')
  const entries = manifest.sources
  // Validate names, order, all inputs and any existing copies before the first write.
  assert.deepEqual(entries.map(s => [s.sourceId, s.filename]), expectedSources, 'Source identity/order mismatch')
  assert.ok(await directoryExists(originals), 'Missing originals in the planning checkout')
  const ready = await directoryExists(target)
  const existing = ready ? new Set(await fs.readdir(target)) : new Set()
  for (const name of existing) assert.ok(entries.some(item => item.filename === name), `Unexpected review file: ${name}`)
  const missing = new Map()
  for (const source of entries) {
    const original = await readSource(originals, source)
    if (existing.has(source.filename)) await readSource(target, source)
    else missing.set(source.filename, original)
  }
  if (missing.size) {
    assert.ok(write, 'Missing comparison JPGs. Run npm run prepare:foundation:sources locally.')
    await directoryExists(target, true)
    for (const [name, bytes] of missing) {
      await fs.writeFile(path.join(target, name), bytes, { flag: 'wx' })
    }
    for (const source of entries) await readSource(target, source)
  }
  return entries.map(source => ({
    sceneId: source.sourceId, url: `/foundation/review/sources/${encodeURIComponent(source.filename)}`,
    sha256: source.sha256, bytes: source.bytes, width: source.width, height: source.height,
    copied: missing.has(source.filename),
    credit: { title: source.title, creditedArtist: source.creditedArtist, sourceUrl: source.sourceUrl, permission: source.permission },
  }))
}

async function run() {
  const timestamp = new Date().toISOString()
  const dir = path.join(evidenceRoot(), '01-03', timestamp.replaceAll(':', '-') + '-review-sources')
  const receipt = {
    timestamp, command: process.argv.join(' '), status: 'incomplete', exitCode: 1, cases: [],
    device: `${process.platform} ${process.arch}`, browser: null, source: null, buildIdentity: null,
    limitations: ['Local review only. No attribution, publication permission or art approval.'],
  }
  await fs.mkdir(dir, { recursive: true })
  try {
    assert.ok(process.argv.length === 2 || (process.argv.length === 3 && process.argv[2] === '--check'), 'Only --check is supported')
    receipt.source = gitIdentity()
    const manifest = JSON.parse(await fs.readFile(path.join(appRoot, 'src/foundation/config/source-manifest.json'), 'utf8'))
    const rows = await reviewSources(manifest, { write: !process.argv.includes('--check') })
    receipt.cases = rows.map(item => ({ ...item, status: 'pass' }))
    receipt.buildIdentity = await sourceIdentity()
    receipt.status = 'complete'
    receipt.exitCode = 0
  } catch (error) {
    receipt.status = 'failed'; receipt.failure = error.stack || String(error)
    console.error(receipt.failure)
  } finally {
    receipt.completedAt = new Date().toISOString()
    const file = path.join(dir, 'receipt.json')
    await fs.writeFile(file, JSON.stringify(receipt, null, 2) + '\n', { flag: 'wx' })
    console.log(`${receipt.status}: ${receipt.cases.length} verified, ${receipt.cases.filter(item => item.copied).length} created. ${file}`)
    process.exitCode = receipt.exitCode
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await run()
