import fs from 'node:fs/promises'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

export const assetRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public')
const manifestPath = path.resolve(assetRoot, '../src/foundation/config/lab-assets.json')
export function readGlb(bytes) {
  assert.equal(bytes.readUInt32LE(0), 0x46546c67, 'Invalid GLB magic')
  assert.equal(bytes.readUInt32LE(4), 2, 'Unsupported GLB version')
  assert.equal(bytes.readUInt32LE(8), bytes.length, 'Truncated GLB')
  assert.equal(bytes.readUInt32LE(16), 0x4e4f534a, 'JSON chunk required')
  return JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString())
}
export async function describeAsset(relative, root = assetRoot) {
  const bytes = await fs.readFile(path.join(root, relative))
  const gltf = relative.endsWith('.glb') ? readGlb(bytes) : null
  return { path: '/' + relative.replaceAll('\\', '/'), bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), ...(gltf ? { objectIds: gltf.nodes.map(n => n.name).sort(), meshes: gltf.meshes.length, skins: gltf.skins?.length ?? 0, textureBytes: gltf.images.reduce((sum, image) => sum + gltf.bufferViews[image.bufferView].byteLength, 0), extensions: gltf.extensionsRequired ?? [], materialSlots: gltf.materials.map(m => m.name), alphaModes: gltf.materials.map(m => m.alphaMode ?? 'OPAQUE') } : {}) }
}
export async function verifyAssets(manifest, root = assetRoot) {
  assert.equal(manifest.version, 1)
  assert.deepEqual(Object.keys(manifest.variants).sort(), ['draco', 'full', 'low'], 'Unsupported variant')
  for (const record of [...Object.values(manifest.variants), ...manifest.decoders]) {
    assert.ok(record.path.startsWith('/foundation/') && !record.path.includes('..'), 'Invalid local asset path')
    assert.deepEqual(await describeAsset(record.path.slice(1), root), record, `Asset changed: ${record.path}`)
  }
  assert.deepEqual(manifest.variants.full.objectIds, manifest.variants.low.objectIds)
  assert.deepEqual(manifest.variants.full.objectIds, manifest.variants.draco.objectIds)
  assert.deepEqual(manifest.variants.full.materialSlots, manifest.variants.low.materialSlots)
  return { status: 'complete', variants: Object.keys(manifest.variants), exitCode: 0 }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--write')) {
    const variants = Object.fromEntries(await Promise.all(['full', 'low', 'draco'].map(async id => [id, await describeAsset(`foundation/lab/lab-${id}.glb`)])))
    const decoders = await Promise.all(['draco_wasm_wrapper.js', 'draco_decoder.wasm', 'LICENSE'].map(name => describeAsset('foundation/decoders/draco/' + name)))
    await fs.writeFile(manifestPath, JSON.stringify({ version: 1, status: 'study', variants, decoders }, null, 2))
  }
  console.log(JSON.stringify(await verifyAssets(JSON.parse(await fs.readFile(manifestPath, 'utf8')))))
}
