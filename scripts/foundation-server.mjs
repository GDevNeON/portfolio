import { createServer, preview } from 'vite'

// Vite's listen promise is an event-backed finite readiness wait, not a port-poll loop.
export async function startFoundationServer({ legacy = false, production = false, proofPlugin } = {}) {
  const configFile = legacy ? 'vite.config.ts' : 'vite.foundation.config.ts'
  const port = legacy ? 4176 : 4175
  if (production) {
    const server = await preview({ configFile, preview: { host: '127.0.0.1', port, strictPort: true } })
    return { url: `http://127.0.0.1:${port}`, close: () => new Promise((resolve, reject) => server.httpServer.close(error => error ? reject(error) : resolve())) }
  }
  // Verification compares input hashes before and after each suite. A file
  // watcher is unnecessary and can contend with independent DCC writes on
  // Windows. The controlled progress wire supplies the same local setting.
  const plugin = proofPlugin ?? {
    name: 'foundation-read-only-check',
    configResolved(config) { config.server.watch = null },
  }
  // Both apps can be live during a proof. A shared optimizer directory lets
  // the second config invalidate dependencies still in use by the first.
  const cacheDir = legacy ? 'node_modules/.vite-legacy' : 'node_modules/.vite-foundation'
  const server = await createServer({ configFile, cacheDir, plugins: [plugin], server: { host: '127.0.0.1', port, strictPort: true } })
  let timer
  try {
    await Promise.race([server.listen(), new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Vite readiness timeout')), 12000) })])
  } catch (error) {
    // Vite can still be initializing inside listen(). Its cached close promise
    // may finish before the native socket binds. Cover both orders without
    // delaying the original timeout, polling a port or closing another server.
    const http = server.httpServer
    let cleaned = false
    const closeLate = () => {
      if (!cleaned || !http?.listening) return
      http.close()
      http.closeAllConnections?.()
    }
    http?.once('listening', closeLate)
    try {
      await server.close()
    } finally {
      // If the event arrived during cleanup, check once now. If it arrives
      // afterwards, the one-shot handler above still owns the late socket.
      cleaned = true
      closeLate()
    }
    throw error
  } finally { clearTimeout(timer) }
  return { url: `http://127.0.0.1:${port}`, close: () => server.close() }
}
