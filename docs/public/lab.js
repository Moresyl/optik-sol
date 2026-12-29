// This example is intended only for the docs' opaque-origin sandbox.
if (window === window.top || window.origin !== 'null') {
  location.replace('./');
} else {
  const params = new URLSearchParams(location.search);
  const dark = params.get('theme') === 'dark';
  const english = params.get('lang') === 'en';
  const tr = (zh, en) => english ? en : zh;
  document.documentElement.lang = english ? 'en' : 'zh-CN';
  document.body.classList.toggle('dark', dark);
  const tab = location.hash.slice(1);
  const app = Optik.mount({
    theme: dark ? 'dark' : 'light',
    log: { maxEntries: 5000 },
    capture: { resourceTiming: false },
    passthrough: false,
  });
  const example = (id, method, name, status, duration, payload) => {
    const text = JSON.stringify(payload);
    const origin = 'https://demo.example';
    app.kernel.network.onStart({
      id, method, origin, name, status, url: origin + '/api/' + name,
      initiator: 'fetch', query: [], phase: 'complete', requestHeaders: [],
      responseHeaders: [['Content-Type', 'application/json']],
      responseBody: { text, mimeType: 'application/json', size: new Blob([text]).size },
      timing: { startTime: performance.now(), duration, ttfb: duration - 12, download: 12 },
    });
  };
  const network = () => {
    app.kernel.network.clear();
    example('list', 'GET', 'products', 200, 87, { items: [{ id: 1, name: 'Lens' }], total: 1 });
    example('auth', 'POST', 'session', 401, 216, { error: 'Sign in required' });
    example('cart', 'GET', 'cart', 200, 1230, { items: [], total: 0 });
  };
  const log = () => console.log('cart', { currency: 'CNY', items: [{ id: 'lens', quantity: 2 }], total: 198 });
  function action(label, callback, tab) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.onclick = () => { callback(); app.show(tab); };
    document.querySelector('main div').append(button);
  }
  document.querySelector('h1').textContent = tr('试试真实的调试面板', 'Try the live debugger');
  document.querySelector('p').textContent = tr(
    '这里使用模拟请求。沙盒不能读取站点存储，关闭后示例数据随即丢弃。',
    'Requests are simulated. The sandbox has no site storage. Closing it discards the session.',
  );
  action(tr('记录对象', 'Log object'), log, 'console');
  action(tr('模拟错误', 'Log error'), () => console.error('POST /api/session → 401'), 'console');
  action(tr('模拟请求', 'Requests'), network, 'network');
  action(tr('写入 5,000 条', '5,000 logs'), () => {
    for (let i = 0; i < 5000; i++) console.log('request-' + i);
  }, 'console');
  network();
  console.info(tr('欢迎使用 Optik Sol', 'Welcome to Optik Sol'));
  log();
  console.warn(tr('示例慢请求', 'Slow example request'), 'GET /api/cart · 1.23 s');
  app.show(['console', 'network', 'element', 'system'].includes(tab) ? tab : 'console');
}
