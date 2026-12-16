// @vitest-environment node
import { it, expect } from 'vitest'
import { createHash } from 'node:crypto'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { expectedSources } from '../../scripts/foundation-manifest.mjs'
import { reviewSources } from '../../scripts/foundation-review-sources.mjs'

async function fixture(exercise) {
  const prefix = path.join(os.tmpdir(), 'foundation-preview-')
  const root = await fs.mkdtemp(prefix)
  const originals = path.join(root, 'originals')
  const publicRoot = path.join(root, 'public')
  const target = path.join(publicRoot, 'foundation/review/sources')
  try {
    await fs.mkdir(originals)
    const sources = []
    for (const [sourceId, filename] of expectedSources) {
      // SOF header fixtures, not real artwork. Actual JPG decoding is tested in the browser.
      const width = sources.length + 1
      const bytes = Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0, 11, 8, 0, 2, 0, width, 1, 1, 17, 0, 0xff, 0xd9])
      await fs.writeFile(path.join(originals, filename), bytes)
      sources.push({ sourceId, filename, sha256: createHash('sha256').update(bytes).digest('hex'), bytes: bytes.length, width, height: 2 })
    }
    const prepare = (write = true, overrides = {}) => reviewSources({ sources }, { originals, publicRoot, write, ...overrides })
    await exercise({ root, prepare, originals, publicRoot, target, sources })
  } finally {
    const resolved = await fs.realpath(root)
    expect(path.dirname(resolved)).toBe(await fs.realpath(os.tmpdir()))
    expect(path.basename(resolved)).toBe(path.basename(root))
    await fs.rm(resolved, { recursive: true, force: true })
  }
}

it('creates only missing JPGs and makes the second run read-only', () => fixture(async ({ prepare, target, sources }) => {
  await expect(prepare(false)).rejects.toThrow('prepare:foundation:sources')
  const rows = await prepare()
  expect(rows.map(row => row.copied)).toEqual(Array(9).fill(true))
  expect(rows[1].url).toContain('by%20Anton%20Fadeev.jpg')
  expect((await prepare()).some(row => row.copied)).toBe(false)
  await fs.unlink(path.join(target, sources[0].filename))
  expect((await prepare()).filter(row => row.copied).map(row => row.sceneId)).toEqual(['A02'])
  expect(await prepare(false)).toHaveLength(9)
}))

it('validates the last input before creating the first copy', () => fixture(async ({ prepare, originals, publicRoot, sources }) => {
  await fs.appendFile(path.join(originals, sources.at(-1).filename), 'tamper')
  await expect(prepare()).rejects.toThrow('hash mismatch')
  await expect(fs.access(publicRoot)).rejects.toMatchObject({ code: 'ENOENT' })
}))

it('stops on a changed destination without overwriting it or filling earlier gaps', () => fixture(async ({ prepare, target, sources }) => {
  await fs.mkdir(target, { recursive: true })
  const existing = path.join(target, sources.at(-1).filename)
  await fs.writeFile(existing, 'local change')
  await expect(prepare()).rejects.toThrow('hash mismatch')
  expect(await fs.readdir(target)).toEqual([sources.at(-1).filename])
  expect(await fs.readFile(existing, 'utf8')).toBe('local change')
}))

it('rejects an ancestor junction and a linked source file', () => fixture(async ({ root, originals, prepare, publicRoot, sources }) => {
  const redirected = path.join(root, 'redirected')
  await fs.mkdir(redirected)
  await fs.symlink(redirected, publicRoot, 'junction')
  await expect(prepare()).rejects.toThrow('plain directory')
  await expect(prepare(true, { originals: publicRoot, publicRoot: redirected })).rejects.toThrow('plain directory')
  expect(await fs.readdir(redirected)).toEqual([])
  await fs.link(path.join(originals, sources[0].filename), path.join(root, 'alias.jpg'))
  await expect(prepare(true, { publicRoot: redirected })).rejects.toThrow('regular file')
  expect(await fs.readdir(redirected)).toEqual([])
}))
