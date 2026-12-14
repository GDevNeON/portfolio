// @vitest-environment node
import { afterEach, describe, expect, it } from 'vitest'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { assetRoot, readGlb, verifyAssets } from '../../scripts/foundation-assets.mjs'

const temporary: string[] = []
afterEach(async () => { await Promise.all(temporary.splice(0).map(dir => fs.rm(dir, { recursive: true, force: true }))) })
const manifest = () => fs.readFile(path.resolve(assetRoot, '../src/foundation/config/lab-assets.json'), 'utf8').then(JSON.parse)
describe('registered laboratory assets', () => {
  it('validates hashes, texture bytes, codec dependencies and equal identities', async () => {
    expect((await verifyAssets(await manifest())).exitCode).toBe(0)
  })
  it('rejects missing files without touching source assets', async () => {
    const empty = await fs.mkdtemp(path.join(os.tmpdir(), 'foundation-assets-')); temporary.push(empty)
    await expect(verifyAssets(await manifest(), empty)).rejects.toThrow()
  })
  it('rejects corrupt binary and unsupported variants', async () => {
    expect(() => readGlb(Buffer.alloc(32))).toThrow('Invalid GLB magic')
    const data = await manifest(); data.variants.imaginary = data.variants.full
    await expect(verifyAssets(data)).rejects.toThrow('Unsupported variant')
  })
  it('rejects dishonest byte metadata', async () => {
    const data = await manifest(); data.variants.full.bytes++
    await expect(verifyAssets(data)).rejects.toThrow('Asset changed')
  })
})
