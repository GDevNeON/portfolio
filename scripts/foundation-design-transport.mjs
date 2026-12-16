// Observer only. Use per-page serials so identical retries are not collapsed.
// Keep local paths, never headers, URL queries, data/blob payloads or remote URLs.
const scopes = new WeakMap()
const designReports = {
  'semantic-controls': 'semanticControls',
  'motion-policy': 'motionPolicy',
  'reading-anchor': 'reading',
}
const networkCode = value => String(value).match(/net::ERR_[A-Z0-9_]+/)?.[0] ?? null

function address(raw) {
  if (!raw) return null
  try {
    const u = new URL(raw)
    if (['http:', 'https:', 'ws:', 'wss:'].includes(u.protocol) &&
        ['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname)) {
      return { port:u.port, path:u.pathname }
    }
    return { local:false }
  } catch { return null }
}

export function observeDesign(page, owner, receipt) {
  const pages = receipt.designTransport ??= []
  const pageId = pages.length + 1
  const epoch = Date.now()
  const now = () => Date.now() - epoch
  const data = { pageId, owner, scenario:null, startedAt:new Date(epoch).toISOString(),
    marks:[], requests:[], console:[], errors:[], sockets:[] }
  pages.push(data)
  const requests = new Map(), locations = new Map(), waiting = new Set()
  let nav = 0, route = null, closing = false, disposed = false
  const mark = (event, extra) => {
    if (event === 'closing-page') closing = true
    data.marks.push({ event, atMs:now(), route, nav, ...extra })
  }
  const phase = row => closing || disposed ? 'teardown' : row.nav !== nav ? 'navigation' : 'active'
  const localPending = () => [...requests.values()].filter(row => row.port &&
    row.endedMs === undefined && !['websocket','eventsource'].includes(row.kind))
  function notify() {
    for (const done of waiting) done()
  }
  // Event-driven drain of known local responses, including eager image loads.
  // There is one timeout, no port probing, fixed sleep or network-idle guess.
  async function drain() {
    const pending = localPending()
    mark('resources-settling',{ pending:pending.map(row => row.id) })
    if (pending.length) await new Promise((resolve,reject) => {
      function done() {
        if (!disposed && localPending().length) return
        waiting.delete(done)
        clearTimeout(timer)
        if (disposed) reject(Error('Legacy page closed before local resources settled'))
        else resolve()
      }
      const timer = setTimeout(() => {
        waiting.delete(done)
        reject(Error('Legacy resources not settled: ' + localPending().map(row => row.id).join(',')))
      },45000)
      waiting.add(done)
      done()
    })
    mark('resources-settled')
  }
  scopes.set(page,{ mark,drain })
  page.on('request', request => {
    data.scenario ??= receipt[designReports[owner]]?.scenarios.at(-1)?.id ?? null
    const url = request.url(), local = address(url)
    if (request.isNavigationRequest() && request.resourceType() === 'document') {
      nav++
      route = local?.path ?? null
      mark('navigation', { port:local?.port })
    }
    const id = pageId + '-' + (data.requests.length + 1)
    const row = { id,nav,route,...local,kind:request.resourceType(),method:request.method(),atMs:now() }
    data.requests.push(row)
    requests.set(request,row)
    const matches = locations.get(url) ?? []
    matches.push(row)
    locations.set(url,matches)
  })
  page.on('response', response => {
    const row = requests.get(response.request())
    const code = response.status()
    if (row) { row.status = code; row.responseMs = now() }
    if (code >= 400) receipt.failedResponses.push({ owner,pageId,requestId:row?.id,
      ...address(response.url()),status:code,atMs:now() })
  })
  function end(request,failed) {
    const row = requests.get(request)
    if (row) {
      row.endedMs = now()
      row.phase = phase(row)
      row.result = failed ? 'failed' : 'finished'
      if (failed) row.error = networkCode(request.failure()?.errorText) ?? 'requestfailed'
    }
    notify()
  }
  page.on('requestfinished', request => end(request,false))
  page.on('requestfailed', request => end(request,true))
  page.on('domcontentloaded', () => mark('domcontentloaded'))
  page.on('load', () => mark('load'))
  page.on('websocket', socket => {
    const row = { ...address(socket.url()),atMs:now(),nav,route }
    data.sockets.push(row)
    socket.on('socketerror', () => { row.errorMs = now() })
    socket.on('close', () => { row.closedMs = now() })
  })
  // Every error still reaches the original suite-wide zero-error assertion.
  // Do not discard an error just because it arrived during navigation/close.
  page.on('console', message => {
    if (message.type() !== 'error') return
    const loc = message.location()
    const rows = locations.get(loc.url) ?? []
    const code = networkCode(message.text())
    const sameError = rows.filter(row => row.error && row.error === code)
    const unique = sameError.length === 1 ? sameError[0] : rows.length === 1 ? rows[0] : null
    const entry = { atMs:now(),nav,route,source:address(loc.url),line:loc.lineNumber,column:loc.columnNumber,
      requestId:unique?.id ?? null, candidates:rows.map(row => row.id),
      phase:phase(unique ?? {nav}),code:code ?? 'console-error' }
    data.console.push(entry)
    receipt.errors.push(owner + '/page-' + pageId + ': ' + entry.code)
  })
  page.on('pageerror', error => {
    const entry = { atMs:now(),route,nav,phase:phase({nav}),code:networkCode(error.message) ?? 'page-error' }
    data.errors.push(entry)
    receipt.errors.push(owner + '/page-' + pageId + ': ' + entry.code)
  })
  page.once('close', () => {
    disposed = true
    mark('page-closed',{ unfinished:localPending().map(row=>row.id) })
    notify()
    requests.clear()
    locations.clear()
  })
}

export function markLegacy(page,event) {
  scopes.get(page)?.mark(event)
}

export async function finishLegacyResources(page) {
  const record = scopes.get(page)
  if (!record) throw Error('Legacy page lacks design transport observation')
  await record.drain()
}
