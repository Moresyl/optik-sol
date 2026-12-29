import type { HarEntry, HarNameValue } from '../../../packages/core/src/har'

export interface RequestRow {
  id: number
  name: string
  url: string
  method: string
  status: number
  reason: string
  kind: 'api' | 'doc' | 'js' | 'css' | 'image' | 'font' | 'other'
  start: number
  duration: number
  bytes: number
  wait: number
  receive: number
  requestHeaders: HarNameValue[]
  responseHeaders: HarNameValue[]
  body?: string
  post?: string
}

export const failed = (row: RequestRow) => row.status === 0 || row.status >= 400
export function requestFilter(query: string) {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean)
  return (row: RequestRow) => {
    if (!terms.length) return true
    const text = [row.method, row.status, row.url, row.reason].join(' ').toLowerCase()
    return terms.every(term => text.includes(term))
  }
}
export function size(bytes: number) {
  if (bytes < 0) return '—'
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB'
  return (bytes / 1048576).toFixed(2) + ' MB'
}
export const ms = (n: number) => n < 1000 ? Math.round(n) + ' ms' : +(n / 1000).toFixed(2) + ' s'

type Source = HarEntry & { _resourceType?: string }

function kindOf(entry: Source): RequestRow['kind'] {
  const type = entry._resourceType || entry._optik?.initiator
  const mime = entry.response.content?.mimeType || ''
  if (type === 'fetch' || type === 'xhr' || /json/i.test(mime)) return 'api'
  if (type === 'image' || /^image\//.test(mime)) return 'image'
  if (type === 'script' || /javascript/.test(mime)) return 'js'
  if (type === 'stylesheet' || /css/.test(mime)) return 'css'
  if (type === 'font' || /font|woff/.test(mime)) return 'font'
  if (type === 'document' || /html/.test(mime)) return 'doc'
  return 'other'
}
function headers(list: HarNameValue[]) {
  return Array.isArray(list) ? list.filter(h =>
    typeof h?.name === 'string' && typeof h?.value === 'string') : []
}
const time = (n: number) => Number.isFinite(n) && n > 0 ? n : 0
const bodyText = (value: unknown) => typeof value === 'string' ? value : undefined

// Imported data stays in the inspector. Never fetch a listed URL or pass it to the console sandbox.
export function parseHar(text: string): RequestRow[] {
  const entries: Source[] = JSON.parse(text)?.log?.entries
  if (!Array.isArray(entries) || !entries.length) throw new Error('invalid')
  if (entries.length > 5000) throw new Error('limit')
  const dates = entries.map(entry => Date.parse(entry.startedDateTime))
  const first = Math.min(...dates.filter(Number.isFinite))
  return entries.map((entry, id) => {
    const { request, response, timings } = entry
    if (!request?.url || typeof request.url !== 'string' || typeof request.method !== 'string' ||
        !Number.isInteger(response?.status) || !Number.isFinite(entry.time)) throw new Error('invalid')
    const url = request.url
    let name = url.split(/[?#]/)[0].split('/').pop() || '/'
    try {
      const parsed = new URL(url)
      name = parsed.pathname.split('/').pop() || parsed.hostname || '/'
    } catch { /* Relative paths are valid in some exports. */ }
    const duration = time(entry.time)
    const receive = Math.min(duration, time(timings?.receive))
    const wait = Math.min(duration - receive, time(timings?.wait))
    const content = response.content
    const bytes = [response.bodySize, content?.size].find(n => Number.isFinite(n) && n >= 0) ?? -1
    return {
      id, name, url, method: request.method, status: response.status,
      reason: bodyText(response.statusText) ?? '', kind: kindOf(entry),
      start: Number.isFinite(dates[id]) ? dates[id] - first : 0,
      duration, wait, receive, bytes, requestHeaders: headers(request.headers),
      responseHeaders: headers(response.headers), post: bodyText(request.postData?.text),
      body: bodyText(content?.text),
    }
  })
}

const mime = {
  api: 'application/json', doc: 'text/html', js: 'text/javascript', css: 'text/css',
  image: 'image/webp', font: 'font/woff2', other: 'text/plain',
}
function example(kind: RequestRow['kind'], path: string, start: number, duration: number, bytes: number,
  body?: unknown, post?: unknown, status = 200): Omit<RequestRow, 'id'> {
  const wait = Math.round(duration * (kind === 'api' ? 0.68 : 0.39))
  const receive = Math.round(duration * (kind === 'api' ? 0.2 : 0.5))
  return {
    name: path.split('/').pop()!, url: 'https://shop.example' + path, kind, start, duration,
    method: post ? 'POST' : 'GET', status, bytes, wait, receive,
    reason: status === 401 ? 'Unauthorized' : status === 204 ? 'No Content' : 'OK',
    requestHeaders: [{ name: 'Accept', value: mime[kind] }, { name: 'Accept-Language', value: 'zh-CN,en;q=0.9' }],
    responseHeaders: [{ name: 'Content-Type', value: mime[kind] }, { name: 'Cache-Control', value: 'no-cache' }],
    body: JSON.stringify(body), post: JSON.stringify(post),
  }
}

// A deterministic, offline recording for the first visit. No requests are sent to these URLs.
export const sample: RequestRow[] = [
  example('doc', '/index.html', 0, 184, 4729),
  example('css', '/assets/main.css', 110, 125, 17140),
  example('js', '/assets/runtime.js', 120, 92, 7859),
  example('js', '/assets/vendor.js', 128, 397, 146539),
  example('js', '/assets/app.js', 142, 288, 64158),
  example('font', '/fonts/inter.woff2', 216, 192, 31840),
  example('api', '/api/products', 535, 346, 2468, {
    items: [
      { id: 101, name: 'Studio Lens', price: 99 },
      { id: 102, name: 'Camera Strap', price: 29 },
    ], total: 2, currency: 'USD',
  }),
  example('api', '/api/categories', 548, 122, 856, { categories: ['Lenses', 'Accessories'] }),
  example('api', '/api/session', 566, 216, 128, { error: 'Sign in required', code: 'AUTH_REQUIRED' }, { mode: 'refresh' }, 401),
  example('api', '/api/cart', 583, 1230, 592, { items: [{ id: 101, quantity: 2 }], total: 198 }),
  example('image', '/assets/banner.webp', 706, 518, 192458),
  example('image', '/assets/lens.webp', 901, 246, 68400),
  example('image', '/assets/strap.webp', 912, 354, 91243),
  example('js', '/assets/gallery.js', 930, 168, 9455),
  example('api', '/api/reviews', 1110, 422, 1568, { rating: 4.8, count: 34 }),
  example('api', '/api/stock', 1150, 251, 228, { id: 101, available: true }),
  example('api', '/api/events', 1520, 175, 0, undefined, { event: 'view' }, 204),
].map((row, id) => ({ ...row, id }))

// Tokenize plain text for Vue interpolation only. Large payloads are displayed as a bounded excerpt.
export function preview(body: string) {
  const source = body.slice(0, 8192)
  let text = source
  if (/^\s*[\[{]/.test(source) && (source.match(/[\[{]/g)?.length ?? 0) <= 200) {
    try { text = JSON.stringify(JSON.parse(source), null, 2) } catch { /* Keep original text. */ }
  }
  const lines = text.split('\n', 201)
  if (lines.length > 200 || source.length < body.length) lines.splice(200, 1, '…')
  return lines.map(line => line.split(/("(?:[^"\\]|\\.)*"|\b(?:true|false|null)\b|-?\b\d+(?:\.\d+)?\b)/g)
    .map((value, index, tokens) => ({
      value,
      color: index % 2 === 0 ? '' : value.startsWith('"')
        ? (tokens[index + 1]?.trimStart().startsWith(':') ? 'key' : 'string') : 'number',
    })))
}
