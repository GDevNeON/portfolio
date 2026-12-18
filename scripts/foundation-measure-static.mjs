import assert from 'node:assert/strict'
import { randomBytes, createHash } from 'node:crypto'
import { lstat, readFile, readdir, realpath } from 'node:fs/promises'
import { createServer } from 'node:http'
import path from 'node:path'
import { appRoot } from './foundation-paths.mjs'

export const base = 'http://127.0.0.1:4175'
export const alternate = 'http://localhost:4175'
const entry = '/foundation.html'
const study = entry + '?measure=lab-active'
export const sampleURL = material => base + study + '&material=' + material
const pages = new Set([entry, study, study + '&material=authored-pbr', study + '&material=authored-transmission'])
const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.glb': 'model/gltf-binary',
  '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2',
}
export const cachePolicy = {
  document: 'no-store', subresource: 'private, max-age=1800',
  validator: 'strong ETag (SHA-256)', encoding: 'identity', sameContext: true,
  cold: 'fresh browser + isolated context; no claim about OS, driver, or disk caches',
  warm: 'same URL, same browser context, normal page reload; record hits, misses and revalidations',
}

function isAsset(url) {
  return /^\/assets\/foundation-[A-Za-z0-9_-]+\.(js|css)$/.test(url) ||
    /^\/foundation\/fonts\/(spectral|crimson-text)\/\1-v\d+-(400|600)-(latin|vietnamese)\.woff2$/.test(url) ||
    /^\/foundation\/lab\/lab-(full|low)\.glb$/.test(url) ||
    // Only the default A02 review pair if native image lazy-loading brings it into range.
    url === '/foundation/review/sources/crystal-salt-cave.jpg' ||
    url === '/foundation/review/proposals/A02/wide.png'
}

// Raw, exact-match request targets. No normalisation of encoded dot segments,
// hosts, drive letters, backslashes, user-provided ports or file arguments.
export function requestKey(method, host, rawTarget) {
  if (method !== 'GET' || !['127.0.0.1:4175','localhost:4175'].includes(host)) return null
  if (pages.has(rawTarget)) return entry
  return isAsset(rawTarget) ? rawTarget : null
}

export const sha = data => createHash('sha256').update(data).digest('hex')

export async function buildInventory() {
  const root = path.join(appRoot, 'dist-foundation')
  const records = new Map()
  assert.equal(await realpath(root), path.resolve(await realpath(appRoot), 'dist-foundation'), 'Unexpected output directory')
  async function visit(dir, prefix = '') {
    assert.ok(!(await lstat(dir)).isSymbolicLink(), 'Build links are not accepted')
    for (const item of await readdir(dir, { withFileTypes: true })) {
      const key = prefix + '/' + item.name, file = path.join(dir, item.name)
      assert.ok(!item.isSymbolicLink(), 'Build links are not accepted')
      if (item.isDirectory()) { await visit(file, key); continue }
      if (!item.isFile() || (key !== entry && !isAsset(key))) continue
      // Capture approved request bodies once, outside any measured interval.
      // The target is explicitly HTTP loopback; never label this a Wi-Fi test.
      const body = await readFile(file)
      if (key.endsWith('.js') || key === entry) {
        assert.doesNotMatch(body.toString('utf8'), /\b__foundation(?:Remount)?\b|\/@vite\/client|\/src\/foundation\/main\.tsx/,
          'Development build or control bridge')
      }
      records.set(key, { body, hash: sha(body), type: mime[path.extname(file)] })
    }
  }
  await visit(root)
  const source = records.get(entry)?.body.toString('utf8')
  assert.ok(source, 'Run npm run build:foundation first')
  const script = source.match(/<script[^>]+src="(\/assets\/foundation-[\w-]+\.js)"/)?.[1]
  const style = source.match(/<link[^>]+href="(\/assets\/foundation-[\w-]+\.css)"/)?.[1]
  assert.ok(records.has(script) && records.has(style), 'Expected production script and stylesheet')
  const manifest = JSON.parse(await readFile(path.join(appRoot, 'src/foundation/config/lab-assets.json'), 'utf8'))
  for (const variant of ['full','low']) {
    const asset = manifest.variants[variant]
    assert.equal(records.get(asset.path)?.hash, asset.sha256, 'Production GLB differs from manifest')
    assert.equal(records.get(asset.path).body.length, asset.bytes)
  }
  const artifacts = [entry, script, style].map(url => ({ url, bytes: records.get(url).body.length, sha256: records.get(url).hash }))
  return { records, artifacts, variants: manifest.variants }
}

export async function serveMeasurement(inventory) {
  const secret = randomBytes(24).toString('hex')
  const cookieName = 'foundation_lab_session'
  const http = []
  const server = createServer((request, response) => {
    const key = requestKey(request.method, request.headers.host, request.url)
    const record = inventory.records.get(key)
    const cookie = request.headers.cookie?.split(/;\s*/).includes(cookieName + '=' + secret)
    if (!cookie || !record || !['same-origin', 'none'].includes(request.headers['sec-fetch-site'])) {
      response.writeHead(404, { 'Cache-Control': 'no-store' })
      response.end()
      return
    }
    const etag = '"' + record.hash + '"'
    const validated = key !== entry && request.headers['if-none-match'] === etag
    const event = { path: key, status: validated ? 304 : 200, bytes: validated ? 0 : record.body.length,
      sha256: record.hash, complete: false }
    http.push(event)
    response.once('finish', () => { event.complete = true })
    response.setHeader('Cache-Control', key === entry ? cachePolicy.document : cachePolicy.subresource)
    response.setHeader('X-Content-Type-Options', 'nosniff')
    response.setHeader('Referrer-Policy', 'no-referrer')
    response.setHeader('Content-Security-Policy', [
      "default-src 'self'", "connect-src 'self' blob: data:", "img-src 'self' blob: data:",
      "style-src 'self' 'unsafe-inline'", "worker-src 'self' blob:",
      "object-src 'none'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
    ].join('; '))
    if (key !== entry) response.setHeader('ETag', etag)
    if (validated) { response.writeHead(304); response.end(); return }
    response.writeHead(200, { 'Content-Type': record.type, 'Content-Length': record.body.length })
    response.end(record.body)
  })
  let timer
  try {
    await new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error('Production listener readiness timeout')), 12000)
      server.once('error', reject)
      server.listen({ host: '127.0.0.1', port: 4175, exclusive: true }, resolve)
    })
  } catch (error) {
    if (server.listening) server.close()
    else server.once('listening', () => server.close())
    throw error
  } finally { clearTimeout(timer) }
  return {
    http,
    async allow(context) {
      await context.addCookies([base, alternate].map(url => ({
        name: cookieName, value: secret, url: url + '/', httpOnly: true, sameSite: 'Lax',
      })))
    },
    close() {
      return new Promise((resolve, reject) => {
        server.close(error => error ? reject(error) : resolve())
        server.closeAllConnections()
      })
    },
  }
}
