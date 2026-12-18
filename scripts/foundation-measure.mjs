import assert from 'node:assert/strict'
import path from 'node:path'
import { lstat, mkdir, writeFile } from 'node:fs/promises'
import { evidenceRoot } from './foundation-paths.mjs'
import { gitIdentity, previewIdentity, sourceIdentity } from './foundation-evidence.mjs'
import { buildInventory, sha } from './foundation-measure-static.mjs'
import { parseMeasurement, protocol } from './foundation-measure-statistics.mjs'
import { readDevice } from './foundation-measure-profile.mjs'
import { captureProduction } from './foundation-measure-browser.mjs'
import { aggregateRuns, candidateId } from './foundation-measure-aggregate.mjs'

const stamp = () => new Date().toISOString()
const emit = (file, data) => writeFile(file, JSON.stringify(data, null, 2) + '\n', { encoding: 'utf8', flag: 'wx' })

function revision() {
  const { head, dirty } = gitIdentity()
  return {
    head, dirty: Boolean(dirty), dirtyCount: dirty ? dirty.split(/\r?\n/).length : 0,
    dirtyStateSHA256: sha(dirty), // Never retain an inventory of unrelated untracked paths.
  }
}

function explain(error) {
  // Avoid child-process command lines, paths under a home folder and URLs
  // outside the recorded loopback origin. The relevant stage is separate.
  return String(error?.message ?? 'Unknown failure').split(/\r?\n/)[0]
    .replace(/[a-z]:[\\/]\S+/gi, '[local file]').replace(/https?:\/\/\S+/gi, '[URL]').slice(0, 350)
}

async function createFolder(root, name) {
  const folder = path.join(root, name)
  const base = await lstat(root)
  assert.ok(base.isDirectory() && !base.isSymbolicLink(), 'Expected a local evidence directory')
  try { await mkdir(folder) } catch (error) {
    if (error.code !== 'EEXIST' || name !== 'benchmarks') throw error
    const entry = await lstat(folder)
    assert.ok(entry.isDirectory() && !entry.isSymbolicLink(), 'Refusing a linked benchmark folder')
  }
  return folder
}

async function execute() {
  const timestamp = stamp()
  const root = evidenceRoot()
  const benchmarks = await createFolder(root, 'benchmarks')
  const args = process.argv.slice(2)
  let options, parseError
  try { options = parseMeasurement(args) } catch (error) { parseError = error }
  const label = !options ? 'invalid' : options.mode === 'sample' ?
    options.scenario + '-' + candidateId(options) : options.mode
  const folder = await createFolder(benchmarks, timestamp.replaceAll(':', '-') + '-' + label)
  const filename = path.join(folder, 'receipt.json')
  const receipt = {
    version: 1, timestamp, command: ['npm.cmd','run','measure:foundation','--',...(options ? args : ['[invalid arguments]'])],
    options, protocol, node: process.version, source: null, sourceIdentity: null, buildIdentity: null,
    status: 'incomplete', stage: 'options', exitCode: 1, errors: [],
    limitations: [
      'Supplementary local production build, not G500s, Wi-Fi, release or artwork acceptance.',
      'Clocks measure visible renderer submissions, not display scan-out. GPU values require valid timer queries.',
      'Resource sizes are estimates with listed assumptions. Heap is not VRAM. No target budget or automatic quality choice.',
      'Hints and diagnostic disclosures are inactive while measuring. Screenshots and heap probes are outside the timed windows.',
    ],
  }
  try {
    if (parseError) throw parseError
    receipt.stage = 'production-input'
    receipt.source = revision()
    receipt.sourceIdentity = await sourceIdentity()
    receipt.buildIdentity = await previewIdentity()
    const inventory = await buildInventory()
    receipt.productionFiles = inventory.artifacts
    if (options.mode === 'aggregate') {
      receipt.stage = 'aggregate'
      await aggregateRuns(benchmarks, receipt, inventory)
    } else {
      if (options.mode !== 'guard') {
        receipt.stage = 'device'
        receipt.device = await readDevice()
      }
      receipt.stage = options.mode
      await captureProduction(inventory, receipt, folder)
    }
    receipt.stage = 'revision'
    receipt.completedSourceIdentity = await sourceIdentity()
    receipt.completedBuildIdentity = await previewIdentity()
    receipt.completedHead = revision().head
    assert.equal(receipt.completedSourceIdentity, receipt.sourceIdentity, 'Foundation source changed')
    assert.equal(receipt.completedBuildIdentity, receipt.buildIdentity, 'Production files changed')
    assert.equal(receipt.completedHead, receipt.source.head, 'Revision changed')
    receipt.status = 'complete'
    receipt.stage = 'complete'
    receipt.exitCode = 0
  } catch (error) {
    receipt.status = 'failed'
    receipt.failure = explain(error)
    if (receipt.sourceIdentity && !receipt.completedSourceIdentity) {
      try { receipt.completedSourceIdentity = await sourceIdentity() } catch { receipt.completedSourceIdentity = null }
    }
    if (receipt.buildIdentity && !receipt.completedBuildIdentity) {
      try { receipt.completedBuildIdentity = await previewIdentity() } catch { receipt.completedBuildIdentity = null }
    }
  } finally {
    receipt.completedAt = stamp()
    if (options?.mode === 'profile' && receipt.exitCode === 0) {
      // The individual profile receipt is authoritative. Never replace a
      // historical profile when a second physical machine becomes available.
      try { await emit(path.join(root, 'device-profile.json'), receipt) }
      catch (error) {
        if (error.code === 'EEXIST') receipt.priorProfilePreserved = true
        else {
          receipt.status = 'failed'; receipt.exitCode = 1; receipt.stage = 'device-profile'
          receipt.failure = explain(error)
        }
      }
    }
    await emit(filename, receipt)
    console.log('Receipt:', filename)
    console.log(JSON.stringify({
      status: receipt.status, exitCode: receipt.exitCode, stage: receipt.stage, failure: receipt.failure,
      source: receipt.sourceIdentity, build: receipt.buildIdentity, samples: receipt.candidates?.length,
      active: receipt.summary?.active, ambient: receipt.summary?.ambient,
    }))
    process.exitCode = receipt.exitCode
  }
}

await execute()
