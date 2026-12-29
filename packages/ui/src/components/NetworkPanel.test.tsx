import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import { OptikKernel, type CaptureOptions, type NetworkRecord } from 'optik-core';
import { createStore, type Store } from '../store';
import type { CopyController } from './Copy';
import { NetworkPanel } from './NetworkPanel';

const NO_CAPTURE: CaptureOptions = {
  console: false,
  exceptions: false,
  rejections: false,
  resourceErrors: false,
  cspViolations: false,
  xhr: false,
  fetch: false,
  beacon: false,
  websocket: false,
  eventSource: false,
  resourceTiming: false,
  longTasks: false,
};

const cleanups: Array<() => void> = [];

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

function record(patch: Partial<NetworkRecord> = {}): NetworkRecord {
  return {
    id: patch.id ?? 'net:1',
    initiator: patch.initiator ?? 'fetch',
    method: patch.method ?? 'GET',
    url: patch.url ?? 'https://example.test/api',
    name: patch.name ?? 'api',
    origin: patch.origin ?? 'https://example.test',
    query: patch.query ?? [],
    requestHeaders: patch.requestHeaders ?? [],
    responseHeaders: patch.responseHeaders ?? [],
    phase: patch.phase ?? 'complete',
    status: patch.status ?? 200,
    timing: patch.timing ?? { startTime: 0, duration: 12 },
    ...patch,
  };
}

function mount(records: NetworkRecord[]): {
  host: HTMLDivElement;
  kernel: OptikKernel;
  store: Store;
  copy: ReturnType<typeof vi.fn>;
  reveal: ReturnType<typeof vi.fn>;
} {
  const kernel = new OptikKernel({ capture: NO_CAPTURE });
  for (const item of records) kernel.network.onStart(item);
  const store = createStore(kernel);
  const copy = vi.fn(() => true);
  const reveal = vi.fn();
  const copier: CopyController = {
    copy,
    reveal,
    toast: () => null,
    sheet: () => null,
    closeSheet: vi.fn(),
  };
  const host = document.createElement('div');
  document.body.appendChild(host);
  cleanups.push(
    render(() => <NetworkPanel store={store} kernel={kernel} copier={copier} />, host),
    () => store.dispose(),
    () => kernel.dispose(),
    () => host.remove(),
  );
  return { host, kernel, store, copy, reveal };
}

function button(host: HTMLElement, label: string): HTMLButtonElement {
  const found = [...host.querySelectorAll('button')].find(
    (candidate) => candidate.textContent?.trim() === label,
  );
  if (!found) throw new Error(`Button not found: ${label}`);
  return found;
}

describe('NetworkPanel', () => {
  it('classifies traffic and combines kind, failure, and address filters', () => {
    const { host } = mount([
      record({ id: 'api', name: 'users', url: 'https://example.test/api/users' }),
      record({
        id: 'script',
        initiator: 'resource',
        name: 'app.js',
        url: 'https://cdn.test/app.js',
        origin: 'https://cdn.test',
        responseType: 'script',
      }),
      record({
        id: 'image',
        initiator: 'resource',
        name: 'hero.webp',
        url: 'https://cdn.test/hero.webp',
        origin: 'https://cdn.test',
        phase: 'failed',
        status: undefined,
        error: 'offline',
      }),
    ]);

    expect(host.textContent).toContain('接口1');
    expect(host.textContent).toContain('JS1');
    expect(host.textContent).toContain('图片1');

    button(host, '仅失败').click();
    expect(host.textContent).toContain('hero.webp');
    expect(host.textContent).not.toContain('app.js https://cdn.test');

    const input = host.querySelector<HTMLInputElement>('input[type="search"]')!;
    input.value = 'missing';
    input.dispatchEvent(new InputEvent('input', { bubbles: true }));
    expect(host.textContent).toContain('没有匹配的请求');

    input.value = '';
    input.dispatchEvent(new InputEvent('input', { bubbles: true }));
    button(host, '图片1').click();
    expect(host.textContent).toContain('hero.webp');
  });

  it('renders a replayable detail, safe zero timings, body actions, and copy output', () => {
    const { host, copy, reveal } = mount([
      record({
        method: 'POST',
        url: "https://example.test/api?name=o'hara",
        name: 'submit',
        query: [['name', "o'hara"]],
        requestHeaders: [['X-Name', "o'hara"]],
        requestBody: { text: '{"hello":"world"}', mimeType: 'application/json', size: 17 },
        responseHeaders: [['Content-Type', 'application/json']],
        responseBody: { text: '{"ok":true}', mimeType: 'application/json', size: 11 },
        status: 201,
        statusText: 'Created',
        timing: { startTime: 0, duration: 1250, dns: 0, tcp: 0, tls: 0, ttfb: 0, download: 0 },
        fromCache: true,
      }),
    ]);

    host.querySelector<HTMLButtonElement>('.optik-row > button')!.click();
    expect(host.textContent).toContain('cURL 命令');
    expect(host.textContent).toContain('1.25 s');
    expect(host.textContent).toContain('来自缓存');
    expect(host.textContent).toContain('树形结构');
    expect(host.textContent).toContain('"hello"');
    expect(host.querySelector<HTMLElement>('[title="DNS 解析"]')!.style.width).toBe('0%');

    button(host, '代码').click();
    expect(host.querySelector('[data-code-token="key"]')?.textContent).toContain('"hello"');
    host.querySelector<HTMLButtonElement>('[title="复制请求体"]')!.click();
    expect(copy).toHaveBeenCalledWith(expect.stringContaining('\n  "hello": "world"'), '请求体');

    host.querySelector<HTMLButtonElement>('[title="复制请求头"]')!.click();
    expect(copy).toHaveBeenCalledWith("X-Name: o'hara", '请求头');

    host.querySelector<HTMLButtonElement>('[title="复制cURL 命令"]')!.click();
    expect(copy).toHaveBeenCalledWith(
      expect.stringContaining("'https://example.test/api?name=o%27hara'"),
      'cURL 命令',
    );
    expect(String(copy.mock.calls[copy.mock.calls.length - 1]?.[0])).toContain(
      "-H 'X-Name: o'\\''hara'",
    );

    button(host, '查看原文').click();
    expect(reveal).toHaveBeenCalledWith('{"hello":"world"}', '请求体');
    button(host, '‹ 返回').click();
    expect(host.textContent).toContain('submit');
  });

  it('shows websocket frames without offering an invalid cURL command', () => {
    const { host } = mount([
      record({
        initiator: 'websocket',
        method: 'GET',
        url: 'wss://example.test/socket',
        name: 'socket',
        frames: [
          {
            direction: 'send',
            timestamp: 1,
            opcode: 'text',
            payload: '{"event":"ping"}',
            size: 16,
          },
          { direction: 'receive', timestamp: 2, opcode: 'text', payload: 'pong', size: 4 },
        ],
      }),
    ]);

    host.querySelector<HTMLButtonElement>('.optik-row > button')!.click();
    expect(host.textContent).toContain('帧记录（2）');
    expect(host.textContent).toContain('↑ 发送');
    expect(host.textContent).toContain('↓ 接收');
    expect(host.textContent).toContain('树形结构');
    expect(host.textContent).toContain('"event"');
    expect(host.textContent).not.toContain('cURL 命令');
  });

  it('redacts URL and header credentials in copied cURL by default', () => {
    const { host, copy } = mount([
      record({
        url: 'https://alice:secret@example.test/api?access_token=top-secret&safe=1',
        requestHeaders: [['Authorization', 'Bearer secret'], ['X-Trace', 'ok']],
      }),
    ]);
    host.querySelector<HTMLButtonElement>('.optik-row > button')!.click();
    host.querySelector<HTMLButtonElement>('[title="复制cURL 命令"]')!.click();
    const curl = String(copy.mock.calls[copy.mock.calls.length - 1]?.[0]);
    expect(curl).toContain("'https://example.test/api?access_token=%5BREDACTED%5D&safe=1'");
    expect(curl).toContain("-H 'Authorization: [REDACTED]'");
    expect(curl).not.toContain('secret');
  });

  it('redacts sensitive JSON request fields in copied cURL by default', () => {
    const { host, copy } = mount([record({
      method: 'POST',
      requestBody: { text: '{"username":"alice","password":"secret","profile":{"apiToken":"hidden"}}', mimeType: 'application/json' },
    })]);
    host.querySelector<HTMLButtonElement>('.optik-row > button')!.click();
    host.querySelector<HTMLButtonElement>('[title="复制cURL 命令"]')!.click();
    const curl = String(copy.mock.calls[copy.mock.calls.length - 1]?.[0]);
    expect(curl).toContain('"password":"[REDACTED]"');
    expect(curl).toContain('"apiToken":"[REDACTED]"');
    expect(curl).not.toContain('secret');
    expect(curl).not.toContain('hidden');
  });

  it('keeps full request copy within the same privacy boundary', () => {
    const { host, copy } = mount([record({
      url: 'https://alice:secret@example.test/api?token=top-secret',
      requestHeaders: [['Cookie', 'sid=secret'], ['X-Trace', 'ok']],
      requestBody: { text: '{"password":"secret"}', mimeType: 'application/json' },
    })]);
    host.querySelector<HTMLButtonElement>('.optik-row > button')!.click();
    host.querySelector<HTMLButtonElement>('[title="复制请求详情"]')!.click();
    const text = String(copy.mock.calls[copy.mock.calls.length - 1]?.[0]);
    expect(text).toContain('https://example.test/api?token=%5BREDACTED%5D');
    expect(text).toContain('Cookie: [REDACTED]');
    expect(text).toContain('"password": "[REDACTED]"');
    expect(text).not.toContain('secret');
  });

  it('degrades invalid timing and size measurements without emitting invalid UI values', () => {
    const { host } = mount([
      record({
        responseBody: { text: 'body', size: Number.NaN },
        timing: {
          startTime: 0,
          duration: -1,
          dns: Number.NaN,
          tcp: -5,
        },
      }),
    ]);

    host.querySelector<HTMLButtonElement>('.optik-row > button')!.click();
    expect(host.textContent).toContain('无分段数据');
    expect(host.textContent).not.toContain('NaN');
    expect(host.textContent).not.toContain('-5 ms');
    expect(host.textContent).not.toContain('-1 ms');
  });

  it('exports privacy-safe HAR and clears the live list', async () => {
    const { host, copy } = mount([
      record({ requestHeaders: [['Authorization', 'Bearer secret']] }),
    ]);

    host.querySelector<HTMLButtonElement>('[title^="复制全部请求 HAR"]')!.click();
    const har = String(copy.mock.calls[copy.mock.calls.length - 1]?.[0]);
    expect(har).toContain('Optik');
    expect(har).not.toContain('Bearer secret');

    button(host, '清空').click();
    await vi.waitFor(() => expect(host.textContent).toContain('暂无请求'));
  });
});

it('sorts by latency or response size, and exports only matching requests to HAR', () => {
  const { host, copy } = mount([
    record({ id: 'a', name: 'large', url: 'https://example.test/large', responseBody: { size: 300, text: 'data' } }),
    record({ id: 'b', name: 'slow', method: 'POST', url: 'https://example.test/accounts',
      timing: { startTime: 1, duration: 300 }, status: 401 }),
  ]);
  const first = () => host.querySelector('.optik-row')!.textContent;
  const sort = host.querySelector<HTMLSelectElement>('[aria-label="请求排序"]')!;
  sort.value = 'slowest';
  sort.dispatchEvent(new Event('change', { bubbles: true }));
  expect(first()).toContain('slow');
  sort.value = 'largest';
  sort.dispatchEvent(new Event('change', { bubbles: true }));
  expect(first()).toContain('large');
  const input = host.querySelector<HTMLInputElement>('input[type="search"]')!;
  input.value = 'POST 401 accounts';
  input.dispatchEvent(new InputEvent('input', { bubbles: true }));
  expect(host.querySelectorAll('.optik-row')).toHaveLength(1);
  expect(first()).toContain('slow');
  host.querySelector<HTMLButtonElement>('[aria-label^="复制筛选结果 HAR"]')!.click();
  const entries = JSON.parse(copy.mock.calls[0]![0]).log.entries;
  expect(entries).toHaveLength(1);
  expect(entries[0].request.url).toContain('accounts');
  expect(entries[0].response.status).toBe(401);
});

it('updates failures and the active filter when a pending request completes', async () => {
  const { host, kernel } = mount([record({ phase: 'pending', id: 'test', name: 'pending-call', status: undefined })]);
  button(host, '仅失败').click();
  expect(host.querySelectorAll('.optik-row')).toHaveLength(0);
  kernel.network.onUpdate('test', { phase: 'complete', status: 503 });
  await vi.waitFor(() => expect(host.querySelector('.optik-row')?.textContent).toContain('503'));
  expect(host.textContent).toContain('1 条 · 1 失败');
});
