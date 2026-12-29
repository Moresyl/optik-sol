import { describe, expect, it } from 'vitest'
import { serializeHar } from '../../../packages/core/src/har'
import { failed, parseHar, preview, requestFilter, sample, size } from './traffic'

const archive = (...entries: unknown[]) => JSON.stringify({ log: { version: '1.2', entries } })
const entry = {
  startedDateTime: '2026-07-12T12:00:01.000Z',
  request: { url: 'https://shop.example/path/item?id=3', method: 'GET' },
  response: { status: 200, bodySize: -1, content: { size: 450, mimeType: 'image/webp' } },
  time: 85, timings: { wait: 36, receive: 11 },
}

describe('workspace HAR inspector', () => {
  it('matches method, status and URL terms together regardless of order', () => {
    expect(sample.filter(requestFilter('  SESSION  401 post ')).map(row => row.name)).toEqual(['session'])
    expect(sample.filter(requestFilter('session 200 post'))).toEqual([])
    expect(sample.filter(requestFilter('  '))).toHaveLength(sample.length)
  })

  it('reads Optik exports without restoring omitted bodies or redacted headers', () => {
    const [row] = parseHar(serializeHar([{
      id: 'a', method: 'GET', url: 'https://shop.example/api/cart', origin: 'https://shop.example',
      name: 'cart', initiator: 'fetch', status: 200, phase: 'complete',
      query: [], requestHeaders: [['Authorization', 'Bearer example-secret']], responseHeaders: [],
      responseBody: { text: '{"total":1}', mimeType: 'application/json' },
      timing: { startTime: 4, duration: 100, ttfb: 75, download: 20 },
    }]))
    expect(row).toMatchObject({ name: 'cart', kind: 'api', start: 0, wait: 75, receive: 20 })
    expect(row.body).toBeUndefined()
    expect(JSON.stringify(row)).not.toContain('example-secret')
  })

  it('aligns out-of-order requests to the earliest timestamp and preserves response sizes', () => {
    const [later, earlier] = parseHar(archive(entry, { ...entry, startedDateTime: '2026-07-12T12:00:00.600Z' }))
    expect(later).toMatchObject({ name: 'item', kind: 'image', bytes: 450, start: 400 })
    expect(earlier.start).toBe(0)
    expect(size(earlier.bytes)).toBe('450 B')
  })

  it('bounds unsupported and inconsistent timings and detects failed requests', () => {
    const [row] = parseHar(archive({
      ...entry, timings: { wait: 300, receive: -1 }, response: { status: 0 },
    }))
    expect(row).toMatchObject({ bytes: -1, wait: 85, receive: 0 })
    expect(failed(row)).toBe(true)
    expect(sample.filter(failed).map(row => row.status)).toEqual([401])
  })

  it('rejects malformed, empty and oversized recordings', () => {
    for (const input of ['bad json', '{}', archive(), archive({}), archive({ ...entry, time: '85' })]) {
      expect(() => parseHar(input)).toThrow()
    }
    expect(() => parseHar(archive(...Array(5001).fill({})))).toThrow('limit')
  })

  it('keeps markup as text and limits the preview without mutating the payload', () => {
    const html = '<b>sample</b>'
    expect(preview(html)[0].map(t => t.value).join('')).toBe(html)
    expect(preview(JSON.stringify({ id: 1, text: 'ok' })).flat().map(t => t.color))
      .toEqual(expect.arrayContaining(['key', 'string', 'number']))
    const lines = preview('x'.repeat(9000))
    expect(lines.at(-1)?.[0].value).toBe('…')
    expect(lines[0][0].value).toHaveLength(8192)
  })
})
