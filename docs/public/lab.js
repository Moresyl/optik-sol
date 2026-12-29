// Run the real debugger only inside the docs' opaque-origin sandbox.
if (window === window.top || window.origin !== 'null') {
  location.replace('./');
} else {
  const params = new URLSearchParams(location.search);
  const dark = params.get('theme') === 'dark';
  const english = params.get('lang') === 'en';
  const tr = (zh, en) => english ? en : zh;
  document.documentElement.lang = english ? 'en' : 'zh-CN';
  document.body.classList.toggle('dark', dark);

  const app = Optik.mount({
    theme: dark ? 'dark' : 'light',
    log: { maxEntries: 5000 },
    capture: { resourceTiming: false },
    passthrough: false,
  });

  // The outer workspace provides navigation. Leave a live page above the element picker.
  const style = document.createElement('style');
  style.textContent = `
    .optik-shell {
      height: 100% !important; max-height: 100%; border: 0; box-shadow: none;
      border-radius: 0; display: block;
    }
    :host([data-view=element]) .optik-shell {
      height: 66% !important; min-height: 0; border-top: 1px solid var(--optik-border);
    }
    .optik-sidebar, .optik-header, .optik-handle { display: none; }
    #optik-active-panel { height: 100%; }
    .optik-shell .optik-composer {
      width: 100%; border: 0; border-top: 1px solid var(--optik-border);
      box-shadow: none; border-radius: 0; margin: 0; padding: 6px 12px;
    }
  `;
  const host = document.querySelector('[data-optik-root]');
  host.shadowRoot.append(style);
  const log = () => console.log('cart', { currency: 'USD', items: [{ id: 101, quantity: 2 }], total: 198 });
  const error = () => console.error('POST /api/session → 401 Unauthorized');
  document.querySelector('h1').textContent = tr('商品详情', 'Product details');
  document.querySelector('p').textContent = tr('使用元素选择器检查标题、价格或按钮。', 'Use the element picker to inspect the title, price, or button.');
  const button = document.querySelector('main button');
  button.textContent = tr('加入购物车', 'Add to cart');
  let quantity = 0;
  button.onclick = () => {
    quantity++;
    button.textContent = tr('已加入购物车', 'Added to cart') + ' × ' + quantity;
    console.log('cart', { id: 101, quantity });
  };
  console.info(tr('示例会话已启动', 'Demo session started'));
  console.log('GET /api/products', { total: 2, currency: 'USD' });
  log();
  error();
  console.warn(tr('示例慢请求', 'Slow example request'), 'GET /api/cart · 1.23 s');
  window.addEventListener('message', event => {
    if (event.source !== window.parent) return;
    const { tab, action } = event.data ?? {};
    if (!['console', 'element', 'system'].includes(tab)) return;
    document.querySelector('main').hidden = tab !== 'element';
    host.dataset.view = tab;
    app.show(tab);
    if (tab !== 'console') return;
    if (action === 'object') log();
    if (action === 'error') error();
    if (action === 'bulk') {
      for (let i = 0; i < 5000; i++) console.log('request-' + i);
    }
  });
}
