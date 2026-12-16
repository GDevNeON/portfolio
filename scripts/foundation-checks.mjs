import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import path from 'node:path'
import { appRoot, evidenceBatch, evidenceRoot } from './foundation-paths.mjs'
import { gitIdentity, sourceIdentity } from './foundation-evidence.mjs'

const commands = {
  manifest: ['scripts/foundation-manifest.mjs', '--check'],
  assets: ['scripts/foundation-assets.mjs', '--check'],
  types: ['node_modules/typescript/bin/tsc', '-b'],
  contracts: ['node_modules/vitest/vitest.mjs', 'run', 'tests/foundation/manifest.test.mjs', 'tests/foundation/public.test.ts', 'tests/foundation/art-registry.test.ts', '--config', 'vite.foundation.config.ts', '--environment=node', '--pool=threads', '--maxWorkers=1', '--no-cache'],
  unit: ['node_modules/vitest/vitest.mjs', 'run', 'tests/foundation', '--pool=threads', '--maxWorkers=1'],
  review: ['node_modules/vitest/vitest.mjs', 'run', 'tests/foundation/review', '--pool=threads', '--maxWorkers=1'],
  motion: ['node_modules/vitest/vitest.mjs', 'run', 'tests/a02/motion.test.ts', '--pool=threads', '--maxWorkers=1', '--environment=node'],
  lint: ['node_modules/eslint/bin/eslint.js', 'src/foundation', 'tests/foundation', 'scripts/foundation-public.ts', 'vite.config.ts', 'vite.a02.config.ts'],
  main: ['run', 'build'],
  a02: ['node_modules/vite/bin/vite.js', 'build', '--config', 'vite.a02.config.ts'],
  foundation: ['run', 'build:foundation'],
}

const emit = (file, data) => writeFile(file, JSON.stringify(data, null, 2) + '\n', { flag: 'wx' })

async function fileIndex(root, { rejectLinks = false } = {}) {
  const result = new Map()
  async function walk(folder) {
    for (const item of await readdir(folder, { withFileTypes: true })) {
      const entry = path.join(folder, item.name)
      if (rejectLinks) assert.ok(!item.isSymbolicLink(), 'Link in output: ' + entry)
      if (item.isDirectory()) await walk(entry)
      if (item.isFile()) result.set(path.relative(root, entry).replaceAll('\\', '/'), entry)
    }
  }
  await walk(root)
  return result
}

async function verifyDistribution(mode) {
  const folder = { main: 'dist', a02: 'dist-a02', foundation: 'dist-foundation' }[mode]
  const sources = JSON.parse(await readFile(path.join(appRoot, 'src/foundation/config/source-manifest.json'), 'utf8')).sources
  const forbidden = new Set(sources.map(row => row.sha256))
  const output = await fileIndex(path.join(appRoot, folder), { rejectLinks: true })
  const assets = await fileIndex(path.join(appRoot, 'public'))
  const digest = async filename => createHash('sha256').update(await readFile(filename)).digest('hex')
  const privateMedia = name => name.toLowerCase().startsWith('foundation/review/')
  const release = mode !== 'foundation'
  const wanted = [...assets].filter(([key]) => !release || !privateMedia(key))
  assert.ok(output.has(mode === 'main' ? 'index.html' : `${mode}.html`))
  assert.ok(output.has('neon-icon.png'))
  for (const [key, original] of wanted) {
    assert.ok(output.has(key), `Missing public file: ${key}`)
    assert.equal(await digest(output.get(key)), await digest(original), `Changed public file: ${key}`)
  }
  const auditedBundles = []
  for (const [name, filename] of output) {
    if (!/\.(?:m?js|html)$/.test(name) || assets.has(name)) continue
    const contents = await readFile(filename, 'utf8')
    assert.doesNotMatch(contents, /__foundation(?:Remount)?\b|__(?:lifeAudit|contextAudit|storageCase|progressAudit|boundaryAudit|networkAudit|motionAudit|readingAudit)\b/,
      'Development bridge in production output: ' + name)
    auditedBundles.push(name)
  }
  assert.ok(auditedBundles.some(name => /\.m?js$/.test(name)), 'No compiled application bundle found')
  const baseline = []
  let privateFingerprints = 0
  if (release) {
    const blocked = new Set(forbidden)
    for (const [name, file] of assets) if (privateMedia(name)) blocked.add(await digest(file))
    privateFingerprints = blocked.size
    // The parked A02 entry has two explicit JPG imports predating foundation.
    // Only that local control build may contain each original once, under its
    // existing Vite asset name. Never permit a new private asset or directory.
    const parked = new Map()
    if (mode === 'a02') {
      for (const id of ['A01', 'A02']) {
        const original = sources.find(row => row.sourceId === id)
        const reference = `src/a02/references/${id.toLowerCase()}.jpg`
        assert.equal(await digest(path.join(appRoot, reference)), original.sha256)
        parked.set(original.sha256, { id, reference })
      }
    }
    for (const [key, file] of output) {
      assert.ok(!privateMedia(key), `Private review asset in build: ${key}`)
      const sha256 = await digest(file)
      if (!blocked.has(sha256)) continue
      const entry = parked.get(sha256)
      assert.ok(entry, `Unexpected or duplicate private asset in ${folder}: ${key}`)
      assert.match(key, /^assets\/a0[12]-[a-zA-Z0-9_-]+\.jpg$/)
      assert.ok(key.startsWith(`assets/${entry.id.toLowerCase()}-`))
      baseline.push({ ...entry, sha256, output: key })
      parked.delete(sha256)
    }
    assert.equal(parked.size, 0, 'Parked reference unexpectedly absent')
  }
  return {
    folder, release: mode === 'main', localOnly: mode !== 'main',
    totalFiles: output.size, preservedPublicFiles: wanted.length, auditedBundles,
    privateFilesInBuild: [...output.keys()].filter(privateMedia).length,
    privateFingerprintsChecked: privateFingerprints, preexistingParkedImports: baseline,
    sourceHashesExcluded: release ? forbidden.size - baseline.length : null,
  }
}

async function exec(command, timeout) {
  return new Promise((resolve, reject) => {
    const options = { cwd: appRoot, windowsHide: true, timeout, stdio: ['ignore', 'pipe', 'pipe'] }
    // Only the two fixed build commands above use npm's Windows launcher.
    const [tool, ...args] = command
    const child = tool === 'npm.cmd'
      ? spawn(process.env.ComSpec, ['/d', '/s', '/c', command.join(' ')], options)
      : spawn(tool === 'node' ? process.execPath : tool, args, options)
    let log = ''
    const record = chunk => { log = (log + chunk).slice(-24000) }
    child.stdout.setEncoding('utf8').on('data', record)
    child.stderr.setEncoding('utf8').on('data', record)
    child.once('error', reject)
    child.once('close', (exitCode, signal) => resolve({ exitCode, signal, log }))
  })
}

async function check(id) {
  assert.ok(Object.hasOwn(commands, id), `Unknown check: ${id}`)
  const timestamp = new Date().toISOString()
  const root = path.join(evidenceRoot(), evidenceBatch + '-regression')
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'
  const command = [['main', 'foundation'].includes(id) ? npm : 'node', ...commands[id]]
  const receipt = {
    id, command, timestamp, node: process.version,
    host: `${process.platform} ${process.arch}`, source: null, buildIdentity: null,
    cases: [id], status: 'incomplete', exitCode: 1,
    limitations: ['Local checks only. Not a browser, art, publication or target-device acceptance.'],
  }
  await mkdir(root, { recursive: true })
  const filename = path.join(root, `${timestamp.replaceAll(':', '-')}-${id}.json`)
  try {
    receipt.source = gitIdentity()
    const scope = { release: ['main', 'a02'].includes(id) }
    receipt.buildIdentity = await sourceIdentity(scope)
    receipt.process = await exec(command, 300000)
    if (receipt.process.exitCode !== 0) {
      throw new Error(receipt.process.signal || `Process exited ${receipt.process.exitCode}`)
    }
    if (['main', 'a02', 'foundation'].includes(id)) receipt.distribution = await verifyDistribution(id)
    receipt.completedBuildIdentity = await sourceIdentity(scope)
    if (receipt.buildIdentity !== receipt.completedBuildIdentity) {
      receipt.failure = 'Source changed during check; rerun on a stable revision'
      return
    }
    receipt.status = 'complete'
    receipt.exitCode = 0
  } catch (error) {
    receipt.status = typeof receipt.process?.exitCode === 'number' ? 'failed' : 'incomplete'
    receipt.failure = String(error)
  } finally {
    receipt.completedAt = new Date().toISOString()
    await emit(filename, receipt)
    console.log(`${id}: ${receipt.status}; ${filename}`)
    if (receipt.exitCode) {
      console.error(receipt.failure, receipt.process?.log?.slice(-3000))
      process.exitCode = 1
    }
  }
}

const ids = process.argv.slice(2)
assert.ok(ids.length, 'Supply one or more check names: ' + Object.keys(commands).join(', '))
for (const id of ids) await check(id)
