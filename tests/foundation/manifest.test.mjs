// @vitest-environment node
import { it, expect } from 'vitest'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { findPlanningRoot } from '../../scripts/foundation-paths.mjs'
import { verifyManifest, sourceRoot } from '../../scripts/foundation-manifest.mjs'

it('rejects duplicates and changed source bytes without replacing fingerprints', async () => {
  const manifest = JSON.parse(await fs.readFile('src/foundation/config/source-manifest.json', 'utf8'))
  await verifyManifest(manifest)
  const duplicate = structuredClone(manifest)
  duplicate.sources[1] = duplicate.sources[0]
  await expect(verifyManifest(duplicate)).rejects.toThrow('unique')
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'foundation-manifest-'))
  try {
    for (const source of manifest.sources) await fs.copyFile(path.join(sourceRoot, source.filename), path.join(temp, source.filename))
    await fs.appendFile(path.join(temp, manifest.sources[0].filename), 'mutation')
    await expect(verifyManifest(manifest, temp)).rejects.toThrow('Source mismatch')
  } finally {
    for (const source of manifest.sources) await fs.unlink(path.join(temp, source.filename))
    await fs.rmdir(temp)
  }
})

it('resolves the active sibling without creating a second planning tree', async () => {
  const parent = await fs.mkdtemp(path.join(os.tmpdir(), 'foundation-roots-'))
  const app = path.join(parent, 'portfolio')
  try {
    expect(() => findPlanningRoot(app)).toThrow('Missing sibling')
    for (const name of ['.planning', 'portfolio-planning']) {
      const folder = path.join(parent, name)
      await fs.mkdir(folder)
      expect(() => findPlanningRoot(app)).toThrow('Missing sketches/resources')
      await fs.mkdir(path.join(folder, 'sketches', 'resources'), { recursive: true })
      expect(findPlanningRoot(app)).toBe(folder)
    }
    expect((await fs.readdir(parent)).sort()).toEqual(['.planning', 'portfolio-planning'])
  } finally {
    const resolved = await fs.realpath(parent)
    expect(path.dirname(resolved)).toBe(await fs.realpath(os.tmpdir()))
    expect(path.basename(resolved)).toBe(path.basename(parent))
    await fs.rm(resolved, { recursive: true, force: true })
  }
})
